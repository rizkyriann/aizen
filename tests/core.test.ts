import { describe, expect, it } from "vitest";
import { createAizen } from "../src/index.js";
import type { AizenOptions } from "../src/index.js";
import { validate } from "../src/config.js";
import { compileRegistry } from "../src/routing/registry.js";
import { orchid } from "../src/scenarios/orchid.js";

const routing = { mode: "namespace", namespace: "/internal", ownershipReviewed: true } as const;
const enabled = { enabled: true, routing };

describe("approvals and isolation", () => {
  it("requires enablement, ownership review and a reservation independently", () => {
    expect(createAizen().status().state).toBe("disabled");
    for (const config of [
      { enabled: true },
      { enabled: true, routing: { ...routing, ownershipReviewed: false } },
      { enabled: true, routing: { ownershipReviewed: true } }
    ]) {
      const app = createAizen(config);
      expect(app.status()).toMatchObject({ state: "validation_only", active: 0 });
      expect(app.dispatch("/internal")).toBeUndefined();
    }
  });

  it.each([
    { enabled: "yes" }, { behavior: "adaptive" }, { scenario: "external" },
    { routing: null }, { routing: { ...routing, namespace: "/" } },
    { routing: { ...routing, routes: [] } }, { routing: { mode: "other" } },
    { routing: { protectedPaths: ["/internal/*"] } },
    { routing: { routes: [{ path: "/internal", method: "POST" }] } },
    { routing: { routes: [{ path: "/internal", method: "GET" }, { path: "/internal", method: "GET" }] } },
    { routing: { routes: [{ path: "/outside", method: "GET" }] } },
    { session: { maxSessions: 1001 } }, { session: { idleMs: 0 } },
    { session: { absoluteMs: 100 } }, { session: { cookieName: "app_session" } },
    { server: "private-marker" }
  ])("contains invalid configuration #%#", options => {
    const instance = createAizen({ ...enabled, ...options } as AizenOptions);
    expect(instance.status()).toMatchObject({ state: "disabled", issues: [{ reason: "invalid_config" }] });
    expect(JSON.stringify(instance.status())).not.toContain("private-marker");
    expect(instance.dispatch("/internal")).toBeUndefined();
  });

  it("serves fixed JSON without cookies or links in static mode", () => {
    const instance = createAizen({ ...enabled, behavior: "static" });
    expect(instance.status()).toMatchObject({ state: "active", active: 5, registered: 5 });
    for (const { path } of orchid) {
      const result = instance.dispatch(path)!;
      expect(instance.dispatch(path)).toEqual(result);
      expect(result.cookie).toBeUndefined();
      expect(JSON.parse(result.body)).not.toHaveProperty("links");
    }
  });

  it("compiles only approved entries and omits links to other resources", () => {
    const instance = createAizen({ enabled: true, routing: {
      ownershipReviewed: true,
      routes: [{ method: "GET", path: "/internal" }, { method: "GET", path: "/internal/catalog" }]
    } });
    expect(instance.status()).toMatchObject({ state: "active", active: 2, withheld: 3, conflicts: 0 });
    expect(JSON.parse(instance.dispatch("/internal")!.body).links[0].href).toBe("/internal/catalog");
    expect(JSON.parse(instance.dispatch("/internal/catalog")!.body).links).toEqual([]);
    expect(instance.dispatch("/internal/project")).toBeUndefined();
  });

  it("withdraws a protected resource and resolves links without mutating other instances", () => {
    const paths = ["/internal/PROJECT"];
    const app = createAizen({ enabled: true, routing: { ...routing, protectedPaths: paths } });
    paths.length = 0;
    expect(app.status()).toMatchObject({ state: "degraded", active: 4, conflicts: 1, withheld: 1 });
    expect(app.dispatch("/internal/project")).toBeUndefined();
    expect(app.dispatch("/internal/catalog")!.body).not.toContain("/internal/project");
    const other = createAizen(enabled);
    app.disable();
    app.disable();
    expect(app.status().active).toBe(0);
    expect(app.dispatch("/internal")).toBeUndefined();
    expect(other.dispatch("/internal/project")).toBeDefined();
  });

  it("preserves fictional identity and never links outside the approved registry", () => {
    const app = createAizen(enabled);
    const views = orchid.map(r => JSON.parse(app.dispatch(r.path)!.body));
    for (const view of views.slice(1)) expect(view.project).toEqual(views[1].project);
    for (const view of views) {
      for (const link of view.links) expect(app.dispatch(link.href)).toBeDefined();
    }
    expect(createAizen({ ...enabled, routing: { ...routing, namespace: "/int" } }).status().active).toBe(0);
  });
});

describe("internal fixture checks", () => {
  const config = validate(enabled);
  const first = orchid[0]!;
  it("rejects conflicts, dangling links and oversized fixtures", () => {
    for (const item of [
      { ...first, path: "/other" }, { ...first, id: "other" },
      { ...first, id: "other", path: "/other", response: "other", links: ["missing"] }
    ]) expect(() => compileRegistry(config, [...orchid, item])).toThrow();
    expect(() => compileRegistry(config, [{ ...first, links: [], summary: "é".repeat(33000) }])).toThrow();
    expect(() => compileRegistry(config, Array(129).fill(first))).toThrow();
  });
  it("withdraws transitive dependencies independently of declaration order", () => {
    const resources = orchid.map((r, i) => ({ ...r, requires: i < 2 ? [orchid[i + 1]!.id] : [] }));
    const registry = compileRegistry({ ...config, protectedPaths: ["/internal/project"] }, resources);
    expect([...registry.views.keys()]).toEqual(["/internal/activity", "/internal/review"]);
    expect(registry.issues.filter(i => i.reason === "dependency_withheld")).toHaveLength(2);
  });
});
