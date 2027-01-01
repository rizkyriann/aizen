import { expect, it } from "vitest";
import { createAizen, type AizenOptions } from "../src/index.js";

const routing = { mode: "namespace", ownershipReviewed: true, basePath: "/qa/tools" } as const;

it("relocates the handbook, its links and cookie scope per instance", () => {
  const app = createAizen({ enabled: true, session: { cookieName: "aizen_qa" },
    routing: { ...routing, routeMap: { "/internal/catalog": "/qa/tools/list" } } });
  expect(app.status().active).toBe(5);
  const first = app.dispatch("/qa/tools", () => "");
  expect(first?.cookie).toContain("Path=/qa/tools;");
  expect(first?.body).toContain('"/qa/tools/list"');
  expect(app.dispatch("/qa/tools/list")?.body).toContain('"/qa/tools/project"');
  for (const path of ["/internal", "/qa/tools/catalog", "/qa/tools/list/extra"]) {
    expect(app.dispatch(path)).toBeUndefined();
  }
  const original = createAizen({ enabled: true, routing: {
    mode: "namespace", namespace: "/internal", ownershipReviewed: true
  } });
  expect(original.dispatch("/internal")?.body).toContain("/internal/catalog");
});

it("uses final service URLs for every link and API descriptor", () => {
  const app = createAizen({ enabled: true, scenario: "orchid-services-v1", behavior: "adaptive",
    routing: { ...routing, routeMap: { "/internal/backup-service": "/qa/tools/snapshots" } } });
  expect(app.dispatch("/qa/tools")?.body).toContain("/qa/tools/snapshots");
  for (const { path } of app.status().routes) {
    const body = app.dispatch(path)!.body;
    expect(body).not.toContain("/internal");
    expect(JSON.parse(body).service.api.path).toBe(path);
  }
});

it("skips declared exact host routes and protected subtrees after mapping", () => {
  const app = createAizen({ enabled: true, session: { cookieName: "aizen_qa" }, routing: {
    ...routing, hostRoutes: ["/QA/tools/list"], protectedPaths: ["/qa/tools/private"],
    routeMap: { "/internal/catalog": "/qa/tools/list", "/internal/project": "/qa/tools/private/project" },
    onConflict: "skip"
  } });
  expect(app.status()).toMatchObject({ state: "degraded", active: 3, conflicts: 2 });
  expect(app.status().routes).toContainEqual({ path: "/qa/tools/list", state: "host_owned" });
  const first = app.dispatch("/qa/tools", () => "");
  expect(first?.body).not.toContain("/qa/tools/list");
  expect(first?.cookie).toBeUndefined();
  expect(app.dispatch("/qa/tools/list")).toBeUndefined();
  expect(app.dispatch("/qa/tools/private/project")).toBeUndefined();
});

it("can disable the entire instance on conflict", () => {
  const app = createAizen({ enabled: true, routing: {
    ...routing, hostRoutes: ["/qa/tools/catalog"], onConflict: "disable"
  } });
  expect(app.status()).toMatchObject({ state: "disabled", active: 0, conflicts: 1 });
  expect(app.dispatch("/qa/tools")).toBeUndefined();
});

it("keeps remapped routes inactive until reviewed", () => {
  const app = createAizen({ enabled: true, routing: { ...routing, ownershipReviewed: false } });
  expect(app.status().state).toBe("validation_only");
  expect(app.dispatch("/qa/tools")).toBeUndefined();
});

it.each([
  { basePath: "/" }, { basePath: undefined }, { namespace: "/internal" },
  { basePath: "/qa/../tools" }, { basePath: "/" + "a".repeat(252) },
  { routeMap: { "/internal/catalog": "/qa/tools2/list" } },
  { routeMap: { "/internal/catalog": "/qa/tools/PROJECT" } },
  { routeMap: { "/internal/typo": "/qa/tools/list" } },
  { routeMap: { "/internal/catalog": "/qa/tools/%2e" } },
  { hostRoutes: ["/api/:id"] }, { onConflict: "override" }
])("rejects ambiguous routing %j", override => {
  const app = createAizen({ enabled: true, routing: { ...routing, ...override } } as AizenOptions);
  expect(app.status().issues).toEqual([{ reason: "invalid_config" }]);
  expect(app.dispatch("/internal")).toBeUndefined();
});
