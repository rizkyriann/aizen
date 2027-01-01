import { Socket } from "node:net";
import { performance } from "node:perf_hooks";
import { Writable } from "node:stream";
import { setImmediate as turn } from "node:timers/promises";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAizen, type AizenOptions } from "../src/index.js";
import { jsonLogger, type SecurityEvent, type Sink } from "../src/telemetry.js";
import { EventQueue } from "../src/telemetry/queue.js";

const root = "/internal";
const options = {
  enabled: true, scenario: "orchid-services-v1", behavior: "adaptive",
  routing: { mode: "namespace", namespace: root, ownershipReviewed: true },
  session: { cookieName: "aizen_local", idleMs: 1000, absoluteMs: 3000 }
} as const;
const start = (sink: Sink) => createAizen({ ...options, telemetry: { sink } });
let now = 0;
beforeEach(() => {
  now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.spyOn(Socket.prototype, "connect").mockImplementation(() => { throw Error("offline"); });
});
afterEach(() => {
  const connections = vi.mocked(Socket.prototype.connect).mock.calls.length;
  vi.restoreAllMocks();
  expect(connections).toBe(0);
});

it("requires an explicit adaptive sink and rejects unknown settings", () => {
  const sink = vi.fn();
  for (const overrides of [
    { behavior: "linked", telemetry: { sink } }, { scenario: "orchid-v1", behavior: "linked", telemetry: { sink } },
    { telemetry: null }, { telemetry: {} }, { telemetry: { sink: true } }, { telemetry: { sink, extra: true } }
  ]) {
    expect(createAizen({ ...options, ...overrides } as AizenOptions).status().state).toBe("disabled");
  }
  expect(createAizen(options).status().state).toBe("active");
});

it("defers only allowlisted JSON lines and never exposes cookies or raw paths", async () => {
  let lines = "";
  const sink = vi.fn(jsonLogger(new Writable({
    write(chunk, _, done) { lines += chunk; done(); }
  })));
  vi.spyOn(Date, "now").mockReturnValue(1234567);
  const app = start(sink);
  const cookie = app.dispatch(root, () => "secret=private")!.cookie!.split(";")[0]!;
  app.dispatch(root, () => cookie);
  app.dispatch(root, () => cookie);
  app.dispatch(root);
  app.dispatch("/missing");
  expect(sink).not.toHaveBeenCalled();
  await turn();
  await turn();
  expect(lines.endsWith("\n")).toBe(true);
  const events = lines.trimEnd().split("\n").map(line => {
    expect(Buffer.byteLength(line)).toBeLessThanOrEqual(1024);
    return JSON.parse(line);
  });
  expect(events).toHaveLength(4);
  expect(events[2]).toEqual({
    name: "service_visit", timestamp: 1234, correlationId: expect.stringMatching(/^[a-f0-9]{32}$/),
    resourceId: "svc_directory", mechanism: "adaptive", level: 0,
    visits: 3, distinct: 1, edges: 0, repeats: 2, maxLevel: 0, labels: ["repetition"]
  });
  expect(events[3]).not.toHaveProperty("correlationId");
  expect(events[3].visits).toBe(1);
  expect(lines).not.toContain(cookie.split("=")[1]!);
  expect(lines).not.toMatch(/secret|private|aizen_local|internal/);
});

it("rotates correlation at idle expiry with no eviction or absolute expiry", async () => {
  const events: SecurityEvent[] = [];
  const app = start(event => { events.push(event); });
  const cookie = app.dispatch(root, () => "")!.cookie!.split(";")[0]!;
  now = 999;
  app.dispatch(root, () => cookie);
  now = 1999;
  expect(app.dispatch(root, () => cookie)?.cookie).toBeDefined();
  expect(app.status().sessions).toEqual({ current: 1, expired: 1, evicted: 0 });
  await turn();
  const ids = events.map(e => e.correlationId);
  expect(ids).toEqual([expect.any(String), ids[0], expect.any(String)]);
  expect(ids[2]).not.toBe(ids[0]);
});

it("serializes callbacks, drops newest beyond 128 pending and skips denied visits", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let inFlight = 0, maxInFlight = 0;
  const ids: string[] = [];
  const app = start(async event => {
    ids.push(event.resourceId);
    maxInFlight = Math.max(maxInFlight, ++inFlight);
    await gate;
    inFlight--;
  });
  const child = JSON.parse(app.dispatch(root)!.body).links[0].href;
  await turn();
  for (let i = 0; i < 99; i++) app.dispatch(root);
  expect(app.dispatch(root)?.status).toBe(429);
  now = 1000;
  for (let i = 0; i < 29; i++) app.dispatch(root);
  expect(app.dispatch(child)?.status).toBeUndefined();
  expect(app.status().telemetry.dropped).toBe(1);
  await turn();
  expect(ids).toHaveLength(1);
  release();
  await turn();
  expect(maxInFlight).toBe(1);
  expect(ids).toEqual(Array(129).fill("svc_directory"));
});

it("drops oversized UTF-8 projections before delivery", async () => {
  const sink = vi.fn();
  const queue = new EventQueue(sink);
  queue.observe({
    level: 0, visits: 1, distinct: 1, edges: 0, repeats: 0, maxLevel: 0, labels: []
  }, "é".repeat(512));
  await turn();
  expect(queue.dropped).toBe(1);
  expect(sink).not.toHaveBeenCalled();
});

it("cancels only the active callback and discards queued work", async () => {
  const signals: AbortSignal[] = [];
  const app = start(async (_, signal) => {
    signals.push(signal);
    if (signals.length === 2) await new Promise<void>(resolve => {
      signal.addEventListener("abort", () => resolve(), { once: true });
    });
  });
  for (let i = 0; i < 3; i++) app.dispatch(root);
  await turn();
  app.disable();
  await turn();
  expect(signals.map(signal => signal.aborted)).toEqual([false, true]);
});

it("resumes queued local writes in order after drain", async () => {
  let finish!: () => void;
  const ids: string[] = [];
  const stream = new Writable({
    highWaterMark: 1,
    write(chunk, _, done) {
      ids.push(JSON.parse(chunk.toString()).resourceId);
      finish = done;
    }
  });
  const app = start(jsonLogger(stream));
  app.dispatch(root);
  app.dispatch("/internal/catalog-service");
  await turn();
  expect(ids).toEqual(["svc_directory"]);
  expect(stream.listenerCount("drain")).toBe(1);
  finish();
  await turn();
  expect(ids).toEqual(["svc_directory", "svc_catalog"]);
  finish();
  await turn();
  expect(stream.listenerCount("drain")).toBe(0);
  expect(app.status().telemetry.dropped).toBe(0);
});

it("aborts a stalled stream and clears pending work without closing it", async () => {
  let finish!: () => void;
  const stream = new Writable({ highWaterMark: 1, write(_, __, done) { finish = done; } });
  const sink = vi.fn(jsonLogger(stream));
  const app = start(sink);
  app.dispatch(root);
  await turn();
  expect(stream.listenerCount("drain")).toBe(1);
  expect(app.dispatch(root)?.body).toContain("links");
  await turn();
  expect(sink).toHaveBeenCalledTimes(1);
  app.disable();
  expect(sink.mock.calls[0]![1].aborted).toBe(true);
  expect(stream.listenerCount("drain")).toBe(0);
  expect(stream.listenerCount("error")).toBeGreaterThan(0);
  expect(stream.writable).toBe(true);
  finish();
  await turn();
  expect(stream.listenerCount("error")).toBe(0);
  expect(stream.listenerCount("close")).toBe(0);
  expect(sink).toHaveBeenCalledTimes(1);
});

it("contains destruction after disable even before the pending write callback", async () => {
  let finish!: (error: Error) => void;
  const stream = new Writable({ write(_, __, done) { finish = done; } });
  const app = start(jsonLogger(stream));
  app.dispatch(root);
  await turn();
  app.disable();
  stream.destroy(Error("host destroyed stream"));
  await turn();
  expect(stream.closed).toBe(true);
  expect(stream.listenerCount("error")).toBe(0);
  expect(stream.listenerCount("close")).toBe(0);
  finish(Error("late write failure"));
  await turn();
  expect(stream.listenerCount("error")).toBe(0);
  expect(stream.listenerCount("close")).toBe(0);
  expect(app.status().telemetry.dropped).toBe(0);
});

it.each([false, true])("handles errors after delayed destruction (cancel pending write: %s)", async cancel => {
  let failWrite!: () => void;
  let finishDestroy!: () => void;
  const stream = new Writable({
    highWaterMark: 1,
    write(_, __, done) { failWrite = () => done(Error("late write failure")); },
    destroy(error, done) { finishDestroy = () => done(error); }
  });
  const app = start(jsonLogger(stream));
  app.dispatch(root);
  await turn();
  if (cancel) app.disable();
  failWrite();
  await turn();
  await turn();
  // Releasing _destroy without an error listener would crash the process.
  expect(stream.listenerCount("error")).toBeGreaterThan(0);
  finishDestroy();
  await turn();
  expect(stream.closed).toBe(true);
  expect(stream.listenerCount("error")).toBe(0);
  expect(stream.listenerCount("close")).toBe(0);
  expect(stream.listenerCount("drain")).toBe(0);
  expect(app.status().telemetry.dropped).toBe(cancel ? 0 : 1);
});

it("contains write errors and callback failures without retries", async () => {
  const stream = new Writable({ write(_, __, done) { done(Error("write failed")); } });
  const sink = vi.fn<Sink>().mockImplementationOnce(jsonLogger(stream))
    .mockImplementationOnce(() => { throw Error("sync"); }).mockRejectedValueOnce(Error("async"));
  const app = start(sink);
  for (let i = 0; i < 4; i++) app.dispatch(root);
  await turn();
  await turn();
  expect(sink).toHaveBeenCalledTimes(4);
  expect(stream.listenerCount("error")).toBe(0);
  expect(app.status().telemetry.dropped).toBe(3);
});
