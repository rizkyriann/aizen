import { performance } from "node:perf_hooks";
import { afterEach, expect, it, vi } from "vitest";
import { createAizen, type Aizen } from "../src/index.js";

// Exercise the checkout before dist exists.
vi.mock("@rizkyriann/aizen", () => import("../src/index.js"));
vi.mock("@rizkyriann/aizen/express", () => import("../src/express.js"));
// @ts-expect-error JS example
import { registerRoutes, routes } from "../examples/fastify/routes.mjs";
// @ts-expect-error JS example
import { GET } from "../examples/next/route.mjs";
// @ts-expect-error JS example
import { example } from "../examples/express/app.mjs";

afterEach(() => vi.restoreAllMocks());
it("accepts an environment-specific example prefix and respects host exclusions and shutdown", () => {
  const env = { AIZEN_BASE_PATH: "/staging", AIZEN_ENABLED: "true" };
  const { decoys } = example("adaptive", env);
  expect(decoys.dispatch("/staging")?.body).toContain("/staging/backup-service");
  expect(decoys.dispatch("/internal")).toBeUndefined();
  expect(example("linked", { ...env, AIZEN_BASE_PATH: "/account" }).decoys.status().active).toBe(0);
  expect(example("linked", { ...env, AIZEN_ENABLED: "false" }).decoys.status().active).toBe(0);
});
const path = "/internal";
const origin = "http://localhost";
const unsafe = [
  "/api/v1", "/internal/", "/Internal", "//internal", "/x/../internal",
  "/%69nternal", "/internal%2f", "/internal/unknown", "/internal#fragment"
];
const headers = {
  "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow", "x-content-type-options": "nosniff"
};
const rejected = [
  { method: "HEAD" }, { method: "POST" }, { method: "OPTIONS" },
  ...["upgrade", "transfer-encoding", "content-length", "x-http-method", "x-method-override",
    "x-http-method-override"].map(key => ({ headers: { [key]: "1" } })),
  { headers: { accept: "text/event-stream" } }
];

function fastify(instance: Pick<Aizen, "dispatch">, mounted = path) {
  const handlers = new Map();
  registerRoutes({
    get(url: string, options: object, fn: Function) {
      expect(options).toMatchObject({ exposeHeadRoute: false });
      handlers.set(url, fn);
    }
  }, instance);
  expect([...handlers.keys()]).toEqual([path, "/internal/catalog-service"]);
  return (url: string, overrides = {}) => {
    const raw = { method: "GET", url, headers: {}, ...overrides };
    const reply = {
      callNotFound: vi.fn(), code: vi.fn().mockReturnThis(),
      headers: vi.fn().mockReturnThis(), send: vi.fn()
    };
    handlers.get(mounted)({ raw, originalUrl: url }, reply);
    return reply;
  };
}

it.each([path, "/internal/catalog-service"])("checks the original Fastify target mounted at %s before dispatch", mounted => {
  const dispatch = vi.fn();
  const run = fastify({ dispatch }, mounted);
  const other = mounted === path ? "/internal/catalog-service" : path;
  for (const url of [...unsafe, other]) {
    expect(run(url).callNotFound).toHaveBeenCalledOnce();
    expect(run(url, { url: mounted }).callNotFound).toHaveBeenCalledOnce();
    expect(run(mounted, { url }).callNotFound).toHaveBeenCalledOnce();
  }
  for (const opts of rejected) expect(run(mounted, opts).callNotFound).toHaveBeenCalledOnce();
  expect(dispatch).not.toHaveBeenCalled();
  expect(run(mounted).callNotFound).toHaveBeenCalledOnce();
  expect(dispatch).toHaveBeenCalledWith(mounted);
});

it("serves approved Fastify JSON and preserves denials", () => {
  const instance = createAizen({
    enabled: true, scenario: "orchid-services-v1",
    routing: { mode: "explicit", routes, ownershipReviewed: true }
  });
  for (const url of unsafe) {
    const miss = instance.dispatch(url);
    expect(miss).toBeUndefined();
  }
  const reply = fastify(instance)(path + "?q=1");
  expect(reply.headers).toHaveBeenCalledWith(headers);
  expect(JSON.parse(reply.send.mock.calls[0]![0]).links).toMatchObject([{ href: "/internal/catalog-service" }]);
  for (const status of [429, 503] as const) {
    expect(fastify({ dispatch: () => ({ status, body: "{}" }) })(path).code).toHaveBeenCalledWith(status);
  }
});

it("limits Next to the owner-mounted GET, checking the literal URL it receives", async () => {
  const request = (url: string, opts: { method?: string; headers?: HeadersInit } = {}) => ({
    method: opts.method ?? "GET", url: origin + url, headers: new Headers(opts.headers), body: null
  });
  for (const url of unsafe) expect((await GET(request(url))).status).toBe(404);
  for (const opts of rejected) expect((await GET(request(path, opts))).status).toBe(404);
  expect((await GET({ ...request(path), body: {} })).status).toBe(404);
  const clock = vi.spyOn(performance, "now").mockReturnValue(0);
  const response = await GET(new Request(origin + path + "?x=1"));
  expect(Object.fromEntries(response.headers)).toMatchObject(headers);
  expect(await response.json()).toMatchObject({ links: [], service: { level: 0 } });
  clock.mockReturnValueOnce(0).mockReturnValue(10);
  expect((await GET(request(path))).status).toBe(503);
  for (let i = 2; i < 100; i++) expect((await GET(request(path))).status).toBe(200);
  expect((await GET(request(path))).status).toBe(429);
});

it("keeps Express defaults and provides matched service modes", () => {
  expect(example().decoys.status()).toMatchObject({ manifest: "orchid-v1", behavior: "linked" });
  for (const mode of ["service-linked", "adaptive"]) {
    expect(example(mode).decoys.status()).toMatchObject({
      state: "active", manifest: "orchid-services-v1", behavior: mode === "adaptive" ? mode : "linked"
    });
  }
});
