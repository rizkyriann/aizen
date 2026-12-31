import { once } from "node:events";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import type { Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAizen } from "../src/index.js";
import { expressAdapter } from "../src/express.js";

const servers: ReturnType<express.Express["listen"]>[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
    server.close(() => resolve());
    server.closeAllConnections();
  })));
});

async function fixture(mode: "baseline" | "disabled" | "static" | "linked", secure = false) {
  const app = express();
  if (secure) app.set("trust proxy", "loopback"); // Test-only TLS termination fixture.
  const instance = createAizen({
    enabled: mode !== "disabled",
    behavior: mode === "static" ? "static" : "linked",
    routing: { mode: "namespace", namespace: "/internal", ownershipReviewed: true },
    ...(mode === "static" ? {} : { session: { cookieName: "aizen_test" } })
  });
  app.use((req, res, next) => {
    res.setHeader("Content-Security-Policy", "default-src 'none'");
    if (req.headers["x-test-host-cookie"]) res.cookie("aizen_test", "host");
    next();
  });
  app.get("/api/v1", (_req, res) => res.json({ owner: "host" }));
  app.get("/api/v1/:id", (_req, res) => res.status(404).send("domain error"));
  app.get("/status/:code", (req, res) => res.status(Number(req.params.code)).end("application"));
  app.get("/internal/project", (req, res, next) => {
    if (req.headers["x-test-denial"]) return res.status(403).send("denied");
    next();
  });
  app.use((req, res, next) => {
    if (req.headers["x-test-status"]) res.status(403);
    next();
  });
  if (mode !== "baseline") app.use(expressAdapter(instance));
  app.use(express.text());
  app.use((req, res) => res.status(res.statusCode === 200 ? 404 : res.statusCode).send(req.body || "host fallback"));
  const server = app.listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  function send(path: string, method = "GET", headers: Record<string, string> = {}, body = "") {
    return new Promise<{ status: number; body: string; headers: Record<string, unknown> }>((resolve, reject) => {
      const req = request({ host: "127.0.0.1", port, path, method, headers }, res => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", chunk => { text += chunk; });
        res.on("end", () => {
          const { date, connection, ...stable } = res.headers;
          resolve({ status: res.statusCode!, body: text, headers: stable });
        });
      });
      req.on("error", reject);
      req.end(body);
    });
  }
  return { send, instance };
}

describe("Express routing", () => {
  it("matches the baseline for host routes, errors, streams, methods, bodies and ambiguous paths", async () => {
    const baseline = await fixture("baseline");
    const cases: [string, string?, Record<string, string>?, string?][] = [
      ["/api/v1"], ["/api/v1/unknown"], ["/missing"], ["/internal-other"], ["/internal/unknown"],
      ["/Internal"], ["/internal/"], ["/internal//catalog"], ["/internal/%63atalog"],
      ["/internal/../internal"], ["/internal", "HEAD"], ["/internal", "OPTIONS"],
      ["/internal", "POST"], ["/internal", "GET", { "x-http-method-override": "POST" }],
      ["/internal", "GET", { accept: "text/event-stream" }],
      ["/internal", "GET", { "content-type": "text/plain", "content-length": "4" }, "test"],
      ["/internal/project", "GET", { "x-test-denial": "true" }], ["/internal/project"],
      ["/internal", "GET", { "x-test-status": "true" }]
    ];
    for (const code of [401, 403, 404, 405, 429, 500]) cases.push([`/status/${code}`]);
    for (const mode of ["disabled", "static", "linked"] as const) {
      const { send } = await fixture(mode);
      for (const args of cases) expect(await send(...args), args[0]).toEqual(await baseline.send(...args));
    }
  });

  it("serves private JSON, preserves security headers and never reflects request text", async () => {
    const { send, instance } = await fixture("linked");
    const result = await send("/internal?marker=PRIVATE", "GET", { cookie: "app=PRIVATE" });
    expect(result.status).toBe(200);
    expect(result.headers).toMatchObject({
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
      "content-security-policy": "default-src 'none'",
      "content-type": "application/json; charset=utf-8"
    });
    expect(result.headers["set-cookie"]).toBeUndefined();
    expect(result.body + JSON.stringify(instance.status())).not.toContain("PRIVATE");
    instance.disable();
    expect((await send("/internal")).status).toBe(404);
  });

  it("maintains optional TLS-scoped continuity and respects a host cookie collision", async () => {
    const { send } = await fixture("linked", true);
    const tls = { "x-forwarded-proto": "https" };
    const first = await send("/internal", "GET", tls);
    const cookie = (first.headers["set-cookie"] as string[])[0]!.split(";")[0]!;
    const second = await send("/internal", "GET", { ...tls, cookie });
    expect(JSON.parse(second.body).revisited).toBe(true);
    const collision = await send("/internal", "GET", { ...tls, "x-test-host-cookie": "1" });
    expect(collision.headers["set-cookie"]).toEqual(["aizen_test=host; Path=/"]);
  });

  it("never continues a started response or consumes a rewritten mount", () => {
    const middleware = expressAdapter(createAizen({ enabled: true,
      routing: { mode: "namespace", namespace: "/internal", ownershipReviewed: true } }));
    const next = vi.fn();
    middleware({} as Request, { headersSent: true } as Response, next);
    expect(next).not.toHaveBeenCalled();
    const req = { method: "GET", originalUrl: "/internal", baseUrl: "", url: "/other", headers: {} };
    middleware(req as Request, { statusCode: 200, hasHeader: () => false } as unknown as Response, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it("does not dispatch twice on errors before and after admission", () => {
    const next = vi.fn();
    const req = { method: "GET", originalUrl: "/internal", url: "/internal", baseUrl: "", headers: {} } as Request;
    const instance = createAizen();
    const middleware = expressAdapter(instance);
    instance.dispatch = () => { throw Error("internal"); };
    middleware(req, { statusCode: 200, hasHeader: () => false } as unknown as Response, next);
    const end = vi.fn();
    instance.dispatch = () => ({ body: "{}" });
    const res = { statusCode: 200, hasHeader: () => false, setHeader: vi.fn().mockImplementationOnce(() => { throw Error("render"); }), end };
    middleware(req, res as unknown as Response, next);
    expect(next).toHaveBeenCalledOnce();
    expect(end).toHaveBeenCalledOnce();
    expect(res).toMatchObject({ statusCode: 500 });
  });
});
