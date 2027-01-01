import { once } from "node:events";
import { performance } from "node:perf_hooks";
import express from "express";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAizen, type AizenOptions } from "../src/index.js";
import { expressAdapter } from "../src/express.js";
import type { SecurityEvent } from "../src/telemetry.js";

const choose = vi.hoisted(() => vi.fn<(max: number) => number>());
vi.mock("node:crypto", async importOriginal => {
  const crypto = await importOriginal<typeof import("node:crypto")>();
  return { ...crypto, randomInt: (max: number) => choose(max) ?? crypto.randomInt(max) };
});

function solve({ payload, decode }: { payload: string; decode: string[] }) {
  return decode.reduce((text, op) => {
    switch (op) {
      case "base64": case "base64url": case "hex": return Buffer.from(text, op).toString();
      case "base32": {
        const bits = Array.from(text, c => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c)
          .toString(2).padStart(5, "0")).join("");
        return bits.match(/.{8}/g)!.map(byte => String.fromCharCode(parseInt(byte, 2))).join("");
      }
      case "reverse": return [...text].reverse().join("");
      case "rot13": return text.replace(/[a-z]/gi, c =>
        String.fromCharCode(c.charCodeAt(0) + (c.toLowerCase() <= "m" ? 13 : -13)));
      case "rot47": return text.replace(/[!-~]/g, c =>
        String.fromCharCode(c.charCodeAt(0) + (c <= "O" ? 47 : -47)));
      case "swapcase": return text.replace(/[a-z]/gi, c => String.fromCharCode(c.charCodeAt(0) ^ 32));
      default: throw Error(op);
    }
  }, payload);
}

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
afterEach(() => { choose.mockReset(); vi.restoreAllMocks(); });

it.each([1,2,3,4,5,6,7,8,9,10])("solves a %i-layer challenge", maxLayers => {
  const app = createAizen({ ...options, decoding: { ...decoding, maxLayers } });
  for (let i = 0; i < 4; i++) {
    choose.mockImplementation(max => i % max);
    const first = app.dispatch("/demo", () => "")!;
    const { challenge } = JSON.parse(first.body);
    expect(challenge.decode).toHaveLength(maxLayers);
    if (maxLayers <= 3) expect(challenge.decode).toEqual(["hex", "reverse", "base64"].slice(-maxLayers));
    expect(Buffer.byteLength(challenge.payload)).toBeLessThanOrEqual(1024);
    const answer = solve(challenge);
    expect(answer).toMatch(/^[0-9a-f]{16}$/);
    const result = app.dispatch("/demo", () => first.cookie!.split(";")[0]!, answer)!;
    expect(JSON.parse(result.body).challenge).toEqual({ status: "solved" });
  }
});

it("caches each recipe and skips the last committed recipe even with repeated draws", () => {
  choose.mockReturnValue(0);
  const app = createAizen({ ...options, decoding, session: { ...options.session, idleMs: 1000 } });
  const first = app.dispatch("/demo", () => "")!;
  const { challenge } = JSON.parse(first.body);
  const cookie = () => first.cookie!.split(";")[0]!;
  choose.mockClear();
  expect(JSON.parse(app.dispatch("/demo", cookie, "bad")!.body).challenge)
    .toEqual({ ...challenge, remaining: 2 });
  expect(choose).not.toHaveBeenCalled();
  expect(app.dispatch("/demo", () => { now += 5; return ""; })?.status).toBe(503);
  now += 1000;
  const next = JSON.parse(app.dispatch("/demo", cookie)!.body).challenge;
  expect(next.decode).not.toEqual(challenge.decode);
  expect(next.remaining).toBe(3);
});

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
      answerHeader: "X-Aizen-Answer" });
    expect(challenge.decode).toHaveLength(10);
    const answer = solve(challenge);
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

it.each([{ maxLayers: 0 }, { maxLayers: 11 }, { maxAttempts: 4 }, { maxAttempts: 0 }, { maxLayers: 1.5 }, { stages: 10 }])(
  "rejects unsupported decoding limits %j", limits => {
    const app = createAizen({ ...options, decoding: { ...decoding, ...limits } } as AizenOptions);
    expect(app.status().state).toBe("disabled");
  });
