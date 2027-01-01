import { once } from "node:events";
import { performance } from "node:perf_hooks";
import express from "express";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAizen, type AizenOptions } from "../src/index.js";
import { expressAdapter } from "../src/express.js";
import { validate } from "../src/config.js";
import { compileRegistry } from "../src/routing/registry.js";
import { services } from "../src/scenarios/services.js";
import { SessionStore } from "../src/sessions/store.js";
import type { Observation } from "../src/detection/behavior.js";

const root = "/internal";
const routing = { mode: "namespace", namespace: root, ownershipReviewed: true } as const;
const session = { cookieName: "aizen_service", maxSessions: 2, idleMs: 1000, absoluteMs: 3000 };
const options = { enabled: true, scenario: "orchid-services-v1", behavior: "adaptive", routing, session } as const;
const handle = (cookie: string) => cookie.split(";")[0]!;
let now = 0;
beforeEach(() => {
  now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => { vi.restoreAllMocks(); });

it("selects the service manifest and validates graph and profile combinations", () => {
  const app = createAizen(options);
  expect(app.status()).toMatchObject({ state: "active", manifest: options.scenario, registered: 12 });
  expect(app.dispatch(root)).toEqual(createAizen({ ...options, graph: { seed: "orchid" } }).dispatch(root));
  expect(createAizen({ ...options, graph: { seed: "Z".repeat(64), maxNodes: 1 } }).status().active).toBe(1);
  for (const graph of [null, [], new Date(), { extra: true }, { [Symbol()]: true }, { seed: "" }, { seed: "é" },
    { seed: "a".repeat(65) }, { seed: "a b" }, { depth: 0 }, { maxNodes: 33 }, { branching: 1.5 }]) {
    expect(createAizen({ ...options, graph } as AizenOptions).status().state).toBe("disabled");
  }
  for (const config of [{ scenario: "orchid-v1", graph: {} }, { behavior: "static", scenario: options.scenario },
    { behavior: "adaptive" }]) {
    expect(createAizen({ enabled: true, routing, ...config } as AizenOptions).status().state).toBe("disabled");
  }
});

for (const behavior of ["adaptive", "linked"] as const) {
  it(`${behavior}: charges only matched visits across discarded cookies in a rolling second`, () => {
    const app = createAizen({ ...options, behavior });
    expect(app.dispatch("/missing")).toBeUndefined();
    expect(app.dispatch(root)?.body).toContain("links");
    now = 500;
    for (let i = 1; i < 100; i++) expect(app.dispatch(root, () => "")?.cookie).toBeDefined();
    now = 999;
    expect(app.dispatch(root, () => "")).toEqual({ status: 429, body: '{"error":"rate_limit"}' });
    expect(createAizen({ ...options, behavior }).dispatch(root)?.status).toBeUndefined();
    now = 1000;
    expect(app.dispatch(root)?.body).toContain("links");
    expect(app.dispatch(root)?.status).toBe(429);
    now = 1500;
    expect(app.dispatch(root)?.body).toContain("links");
  });

  it(`${behavior}: isolates lifetime limits, ambiguous cookies, LRU and expiry`, () => {
    const app = createAizen({ ...options, behavior });
    const open = () => handle(app.dispatch(root, () => "")!.cookie!);
    const a = open(), b = open();
    const visit = (cookie: string) => app.dispatch(root, () => cookie)!;
    expect(visit(`${a}; ${b}`)).toEqual(app.dispatch(root));
    for (let i = 1; i < 64; i++) expect(JSON.parse(visit(a).body).revisited).toBe(true);
    open();
    expect(app.status().sessions.evicted).toBe(1);
    now = 999;
    expect(visit(a)).toEqual({ status: 429, body: '{"error":"rate_limit"}' });
    expect(visit(b).cookie).toBeDefined();
    now = 1000;
    expect(visit(a).cookie).toBeDefined();
    app.disable();
    expect(app.status().sessions.current).toBe(0);
    expect(app.dispatch(root)).toBeUndefined();
  });
}

it("rotates only adaptive dependencies while preserving targets and independent clients", () => {
  const linked = createAizen({ ...options, behavior: "linked" });
  const adaptive = createAizen(options);
  const first = adaptive.dispatch(root, () => "")!;
  const links = JSON.parse(first.body).links;
  for (const app of [linked, adaptive]) {
    const start = app === linked ? app.dispatch(root, () => "")! : first;
    expect(start.body).toBe(first.body);
    const read = () => handle(start.cookie!);
    app.dispatch(links[0].href, read);
    const next = JSON.parse(app.dispatch(root, read)!.body);
    expect(next.revisited).toBe(true);
    expect(next.links).toEqual(app === linked ? links : [links[1], links[2], links[0]]);
    expect(app.dispatch(root, () => "")!.body).toBe(first.body);
  }
});

it("rotates filtered indices after storage protection also prunes backup", () => {
  const config = validate({ ...options, routing: { ...routing, protectedPaths: ["/internal/storage-service"] } });
  const { views } = compileRegistry(config, services({ seed: "orchid" }));
  const store = new SessionStore(config.session, () => now, "adaptive");
  const view = views.get(root)!;
  const first = store.visit(view, "", root);
  const links = JSON.parse(first.body).links;
  expect(links).toHaveLength(2);
  const cookie = handle(first.cookie!);
  store.visit(views.get(links[0].href)!, cookie, root);
  const rotated = store.visit(view, cookie, root);
  expect(JSON.parse(rotated.body).links).toEqual([links[1], links[0]]);
  expect(rotated.body).not.toMatch(/storage|backup/);
});

it("observes actual edges, repetition, intervals and lifetime totals beyond the bounded history", () => {
  const config = validate(options);
  const { views } = compileRegistry(config, services({ seed: "orchid" }));
  const events: Observation[] = [];
  const store = new SessionStore(config.session, () => now, "adaptive", observation => events.push(observation));
  const visit = (path: string, header = "") => store.visit(views.get(path)!, header, root);
  const cookie = handle(visit(root).cookie!);
  for (const role of ["backup", "storage", "archive"]) {
    now += 4;
    visit(`${root}/${role}-service`, cookie);
  }
  expect(events[2]?.labels).toEqual([]);
  expect(events[3]).toMatchObject({ labels: ["chain_exploration"], intervals: [4, 4, 4],
    visits: 4, distinct: 4, edges: 3, maxLevel: 3, duration: 12 });
  for (const path of [root, root, `${root}/archive-service`, root]) visit(path, cookie);
  expect(events[7]).toMatchObject({ labels: ["repetition"], repeats: 4 });
  for (let i = 8; i < 63; i++) visit(root, cookie);
  expect(JSON.parse(visit(`${root}/archive-service`, cookie).body).revisited).toBe(true);
  expect(events.at(-1)).toMatchObject({ visits: 64, distinct: 4, maxLevel: 3, repeats: 60 });
  expect(events.at(-1)?.intervals).toHaveLength(15);
  const state = [...store["active"].values()][0]!;
  expect(Buffer.byteLength(JSON.stringify(state))).toBeLessThanOrEqual(8192);
  visit(root, cookie);
  expect(events).toHaveLength(64);
  visit(root, `${cookie}; ${cookie}`);
  expect(events.at(-1)).toMatchObject({ visits: 1, labels: [], intervals: [] });
});

it("directly expires a requested handle beyond a bounded prune batch at absolute TTL", () => {
  const config = validate({ ...options, session: { ...session, idleMs: 3000, maxSessions: 100 } });
  const view = compileRegistry(config, services({ seed: "orchid" })).views.get(root)!;
  const store = new SessionStore(config.session, () => now, "adaptive");
  let cookie = "";
  for (let i = 0; i < 90; i++) cookie = handle(store.visit(view, "", root).cookie!);
  now = 2999;
  expect(store.visit(view, cookie, root).cookie).toBeUndefined();
  now = 3000;
  expect(store.visit(view, cookie, root).cookie).toBeDefined();
  expect(store["active"].size).toBeGreaterThan(1);
  expect(store.status()).toEqual({ current: 1, expired: 90, evicted: 0 });
});

it("isolates internal observations from cookies, failed visits and callback errors", () => {
  const config = validate(options);
  const view = compileRegistry(config, services({ seed: "orchid" })).views.get(root)!;
  const ids: (string | undefined)[] = [];
  const store = new SessionStore(config.session, () => now, "adaptive", (_event, _resource, id) => {
    ids.push(id);
    throw new Error("observer failed");
  });
  const cookie = handle(store.visit(view, "", root).cookie!);
  expect(ids[0]).toBeTruthy();
  expect(cookie).not.toContain(ids[0]!);
  expect(store.visit(view, cookie, root).body).toBe(view.returning);
  store.visit(view, "", root);
  store.visit(view);
  now = 5;
  expect(store.visit(view, cookie, root, 0).status).toBe(503);
  expect(ids).toHaveLength(4);
  expect(ids[1]).toBe(ids[0]);
  expect(ids[2]).not.toBe(ids[0]);
  expect(ids[3]).toBeUndefined();
});

it("discards over-budget updates and allocations before LRU eviction", () => {
  const app = createAizen({ ...options, session: { ...session, maxSessions: 1 } });
  const start = app.dispatch(root, () => "")!;
  const cookie = handle(start.cookie!);
  const child = JSON.parse(start.body).links[0].href;
  for (const header of [cookie, ""]) {
    expect(app.dispatch(child, () => { now += 5; return header; }))
      .toEqual({ status: 503, body: '{"error":"unavailable"}' });
  }
  expect(app.status().sessions).toEqual({ current: 1, expired: 0, evicted: 0 });
  expect(JSON.parse(app.dispatch(root, () => cookie)!.body).links).toEqual(JSON.parse(start.body).links);
  expect(JSON.parse(app.dispatch(child, () => cookie)!.body).revisited).toBe(false);
});

it("forwards bounded errors through Express and preserves the host fallback", async () => {
  const instance = createAizen(options);
  const app = express();
  app.use(expressAdapter(instance));
  app.use((_req, res) => res.status(418).send("host"));
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("expected TCP");
    const get = (path: string) => fetch(`http://127.0.0.1:${address.port}${path}`);
    for (let i = 0; i < 100; i++) instance.dispatch(root);
    const capped = await get(root);
    expect(capped.status).toBe(429);
    expect(capped.headers.has("set-cookie")).toBe(false);
    expect(await capped.json()).toEqual({ error: "rate_limit" });
    expect(await (await get("/missing")).text()).toBe("host");
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
