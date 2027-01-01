import { expect, it } from "vitest";
import { validate } from "../src/config.js";
import { compileRegistry } from "../src/routing/registry.js";
import { services } from "../src/scenarios/services.js";

const opts = { seed: "spring", maxNodes: 32, depth: 6, branching: 4 };
const config = validate({ routing: { mode: "namespace", namespace: "/internal", ownershipReviewed: true } });

it("selects reproducible forward edges with shared targets and documented reasons", () => {
  const g = services(opts);
  expect(services(opts)).toEqual(g);
  expect(g.length).toBeLessThanOrEqual(32);
  expect(g[0]?.path).toBe("/internal");
  expect(services({ ...opts, seed: "winter" }).map(r => r.links)).not.toEqual(g.map(r => r.links));
  const edges = g.flatMap(r => r.links);
  expect(new Set(edges).size).toBeLessThan(edges.length);
  for (const r of g) {
    const source = r.service!;
    const { manifest, schema, migrations, api } = source;
    expect(source.level).toBeLessThanOrEqual(6);
    expect(r.links.length).toBeLessThanOrEqual(4);
    expect(manifest.resourceId).toBe(r.id);
    expect(manifest.dependencies).toEqual(r.links);
    expect(api).toMatchObject({ method: "GET", path: r.path });
    expect(schema).toMatchObject({ resourceId: r.id, version: manifest.version });
    expect(migrations).toContainEqual(expect.objectContaining({ resourceId: r.id, version: manifest.version }));
    for (const id of r.links) {
      const target = g.find(item => item.id === id)!.service!;
      expect(target.level).toBeGreaterThan(source.level);
      expect(manifest.metadata.reasons[id]).toMatch(/\S/);
    }
  }
});

it("respects smaller budgets and terminates at leaves", () => {
  expect(services({ seed: "spring" })).toEqual(services({ ...opts, maxNodes: 12, depth: 3, branching: 3 }));
  const chain = services({ ...opts, branching: 1, depth: 2 });
  expect(chain.map(r => r.links.length)).toEqual([1, 1, 0]);
  expect(services({ ...opts, maxNodes: 1 })[0]?.links).toEqual([]);
  for (const over of [{ maxNodes: 33 }, { depth: 7 }, { branching: 5 }]) {
    expect(() => services({ ...opts, ...over })).toThrow();
  }
});

it("removes optional references from nested metadata and every rotation", () => {
  const g = services(opts);
  const blocked = g.find(r => r.path === "/internal/metadata-service")!;
  const blockedId = blocked.id;
  const backup = g.find(r => r.path === "/internal/backup-service")!;
  expect(backup.links).toContain(blockedId);
  const { views } = compileRegistry({ ...config, protectedPaths: [blocked.path] }, g);
  expect(views.has(backup.path)).toBe(true);
  expect(JSON.stringify([...views.values()])).not.toContain(blockedId);
  expect(JSON.stringify([...views.values()])).not.toContain(blocked.path);
});

it("keeps backup as a leaf when the depth limit omits its storage edge", () => {
  const graph = services({ ...opts, depth: 1 });
  const { views } = compileRegistry({ ...config, protectedPaths: ["/internal/storage-service"] }, graph);
  expect(views.get("/internal/backup-service")?.service?.targets).toEqual([]);
});

it("withholds backup when required snapshot storage is protected", () => {
  const { views, issues } = compileRegistry({ ...config, protectedPaths: ["/internal/storage-service"] }, services(opts));
  expect(views.has("/internal/backup-service")).toBe(false);
  expect(issues).toContainEqual(expect.objectContaining({ reason: "dependency_withheld" }));
  expect(views.has("/internal")).toBe(true);
});

it("pairs first and returning rotations with the corresponding target indices", () => {
  const { views } = compileRegistry(config, services(opts));
  for (const view of views.values()) {
    const { variants, targets } = view.service!;
    expect(variants.slice(0, 2)).toEqual([view.first, view.returning]);
    expect(variants.length).toBe(2 * Math.max(1, targets.length));
    variants.forEach((body, i) => {
      const { links, revisited } = JSON.parse(body);
      expect(revisited).toBe(i % 2 === 1);
      const offset = Math.floor(i / 2);
      expect(links.map((link: { href: string }) => views.get(link.href)?.service?.index))
        .toEqual([...targets.slice(offset), ...targets.slice(0, offset)]);
    });
  }
});

it("charges all rotations against the aggregate fixture budget", () => {
  const large = services({ ...opts, maxNodes: 12 }).map(r => ({ ...r, summary: "x".repeat(40000) }));
  expect(() => compileRegistry(config, large)).toThrow("invalid_config");
});
