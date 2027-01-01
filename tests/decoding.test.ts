import { once } from "node:events";
import { performance } from "node:perf_hooks";
import express from "express";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAizen, type AizenOptions } from "../src/index.js";
import { expressAdapter } from "../src/express.js";
import type { SecurityEvent } from "../src/telemetry.js";

const options = {
  enabled: true, behavior: "adaptive", scenario: "orchid-services-v1",
  routing: { mode: "namespace", basePath: "/demo", ownershipReviewed: true },
  session: { cookieName: "aizen_demo" }
} as const;
const decoding = { enabled: true };
let now = 0;
beforeEach(() => {
  now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

it("rolls back timed-out attempts and replaces expired challenges", () => {
  const app = createAizen({ ...options, session: { ...options.session, idleMs: 1000 },
    decoding: { enabled: true, maxLayers: 2, maxAttempts: 1 } });
  const first = app.dispatch("/demo", () => "")!;
  const cookie = first.cookie!.split(";")[0]!;
  const original = JSON.parse(first.body).challenge;
  expect(original.decode).toEqual(["reverse", "base64"]);
  expect(app.dispatch("/demo", () => { now += 5; return cookie; }, "bad")?.status).toBe(503);
  expect(JSON.parse(app.dispatch("/demo", () => cookie)!.body).challenge).toEqual(original);
  now += 1000;
  const fresh = app.dispatch("/demo", () => cookie, "stale")!;
  expect(fresh.cookie).toBeDefined();
  expect(JSON.parse(fresh.body).challenge).toMatchObject({ remaining: 1, payload: expect.not.stringMatching(/^$/) });
  expect(JSON.parse(fresh.body).challenge.payload).not.toEqual(original.payload);
});

it("accepts one answer on the remapped HTTPS directory and redacts local events", async () => {
  const events: SecurityEvent[] = [];
  const instance = createAizen({ ...options, decoding, telemetry: { sink: e => { events.push(e); } } });
  const app = express();
  app.set("trust proxy", "loopback");
  app.use(expressAdapter(instance));
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw Error("missing port");
    const url = `http://127.0.0.1:${address.port}/demo`;
    const secure = { "x-forwarded-proto": "https" };
    const first = await fetch(url, { headers: secure });
    expect(first.status).toBe(200);
    const cookie = first.headers.get("set-cookie")!.split(";")[0]!;
    const { challenge } = await first.json();
    expect(challenge).toMatchObject({ status: "open", remaining: 3,
      decode: ["hex", "reverse", "base64"], answerHeader: "X-Aizen-Answer" });
    const encoded = Buffer.from(challenge.payload, "hex").toString().split("").reverse().join("");
    const answer = Buffer.from(encoded, "base64").toString();
    const submit = async (value: string) => (await (await fetch(url, {
      headers: { ...secure, cookie, "X-Aizen-Answer": value }
    })).json()).challenge;
    expect(await submit("private-input")).toMatchObject({ remaining: 2, payload: challenge.payload });
    expect(await submit(answer)).toEqual({ status: "solved" });
    expect(await submit(answer)).toEqual({ status: "solved" });
    await new Promise(resolve => setImmediate(resolve));
    expect(events.map(e => e.decoding)).toEqual(["issued", "incorrect", "solved", undefined]);
    for (const secret of [answer, challenge.payload, "private-input", cookie]) {
      expect(JSON.stringify(events)).not.toContain(secret);
    }
  } finally {
    server.close();
    server.closeAllConnections();
  }
});

it("isolates attempts, retains state across other resources and closes permanently on exhaustion", () => {
  const app = createAizen({ ...options, decoding: { enabled: true, maxLayers: 1, maxAttempts: 2 } });
  const first = app.dispatch("/demo", () => "")!;
  const second = app.dispatch("/demo", () => "")!;
  const a = () => first.cookie!.split(";")[0]!;
  const b = () => second.cookie!.split(";")[0]!;
  const { payload, decode } = JSON.parse(first.body).challenge;
  expect(decode).toEqual(["base64"]);
  const answer = Buffer.from(payload, "base64").toString();
  expect(JSON.parse(app.dispatch("/demo", b, answer)!.body).challenge.remaining).toBe(1);
  expect(app.dispatch("/demo/backup-service", b, "bad")!.body).not.toContain("challenge");
  expect(JSON.parse(app.dispatch("/demo", b)!.body).challenge.remaining).toBe(1);
  expect(JSON.parse(app.dispatch("/demo", b, "x".repeat(512))!.body).challenge).toEqual({ status: "exhausted" });
  expect(JSON.parse(app.dispatch("/demo", b)!.body).challenge).toEqual({ status: "exhausted" });
  expect(JSON.parse(app.dispatch("/demo", a, answer)!.body).challenge.status).toBe("solved");
});

it("keeps default and stateless responses challenge-free", () => {
  const ordinary = createAizen(options);
  expect(ordinary.dispatch("/demo", () => "")!.body).not.toContain("challenge");
  const enabled = createAizen({ ...options, decoding });
  expect(enabled.dispatch("/demo")!.body).not.toContain("challenge");
  expect(enabled.dispatch("/demo", () => "aizen_demo=invalid")!.body).not.toContain("challenge");
  expect(enabled.dispatch("/internal", () => "")).toBeUndefined();
  expect(createAizen({ ...options, decoding, session: {} }).status().state).toBe("disabled");
  expect(createAizen({ ...options, decoding, behavior: "linked" }).status().state).toBe("disabled");
  const protectedApp = createAizen({ ...options, decoding, routing: {
    ...options.routing, protectedPaths: ["/demo/real"]
  } });
  expect(protectedApp.dispatch("/demo", () => "")!.body).not.toContain("challenge");
});

it.each([{ maxLayers: 4 }, { maxAttempts: 4 }, { maxAttempts: 0 }, { maxLayers: 1.5 }, { stages: 10 }])(
  "rejects unsupported decoding limits %j", limits => {
    const app = createAizen({ ...options, decoding: { ...decoding, ...limits } } as AizenOptions);
    expect(app.status().state).toBe("disabled");
  });
