import { createHash } from "node:crypto";
import { requireValid } from "../config.js";
import type { Resource } from "./orchid.js";

export interface GraphOptions {
  seed: string;
  maxNodes: number;
  depth: number;
  branching: number;
}

export interface DecoyDependency {
  resourceId: string;
  dependencies: readonly string[];
  metadata: { reasons: Readonly<Record<string, string>> };
  version: string;
}

export interface ServiceData {
  level: number;
  manifest: DecoyDependency;
  api: { method: "GET"; path: string; description: string };
  schema: { resourceId: string; version: string; fields: readonly string[] };
  migrations: readonly { resourceId: string; version: string; description: string }[];
}

// Orchid services v1. Each group refers only to roles in the next group.
const roles = {
  directory: { backup: "Snapshot management", catalog: "Collection lookup", publishing: "Edition releases" },

  backup: { storage: "Snapshot storage", metadata: "Snapshot indexes" },
  catalog: { metadata: "Collection indexes", search: "Title lookup", images: "Cover previews" },
  publishing: { images: "Edition artwork", storage: "Edition files", search: "Release lookup" },

  storage: { archive: "Long-term retention", audit: "File history" },
  metadata: { audit: "Index history", records: "Collection records" },
  search: { records: "Search documents", cache: "Recent queries" },
  images: { cache: "Thumbnails", archive: "Original illustrations" },

  archive: { volumes: "Archive volumes", policy: "Retention rules" },
  audit: { ledger: "Change records", policy: "History retention" },
  records: { ledger: "Revision history", volumes: "Record files" },
  cache: { policy: "Expiry rules" },

  volumes: { inventory: "Volume locations" },
  ledger: { inventory: "Record locations", clock: "Revision dates" },
  policy: { clock: "Expiry dates" },

  inventory: { region: "Storage region" },
  clock: { region: "Regional time zone" },
  region: {}
} as const;
type Role = keyof typeof roles;
const idFor = (role: Role) => `svc_${role}`;

export function services(options: Pick<GraphOptions, "seed"> & Partial<GraphOptions>): readonly Resource[] {
  const { seed, maxNodes = 12, depth = 3, branching = 3 } = options;
  requireValid(typeof seed === "string" && seed.length > 0);
  for (const [value, ceiling] of [[maxNodes, 32], [depth, 6], [branching, 4]] as const) {
    requireValid(Number.isInteger(value) && value > 0 && value <= ceiling);
  }

  // Map insertion order gives breadth-first expansion and deduplicates shared children.
  const levels = new Map<Role, number>([["directory", 0]]);
  const resources: Resource[] = [];
  for (const [role, level] of levels) {
    const candidates = (Object.keys(roles[role]) as Role[]).map(target => ({
      target, rank: createHash("sha256").update(`${seed}:${role}:${target}`).digest("hex")
    })).sort((a, b) => a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0);
    const reasons: Record<string, string> = {};
    const links: string[] = [];
    const allowed: Partial<Record<Role, string>> = roles[role];
    for (const { target } of candidates) {
      if (level >= depth || links.length >= branching) break;
      if (!levels.has(target) && levels.size >= maxNodes) continue;
      levels.set(target, level + 1);
      links.push(idFor(target));
      reasons[idFor(target)] = allowed[target]!;
    }
    const id = idFor(role);
    const path = level === 0 ? "/internal" : `/internal/${role}-service`;
    const title = level === 0 ? "Orchid service directory" : `Orchid ${role} service`;
    const summary = `Read the ${role} manifest and dependency records.`;
    const identity = { resourceId: id, version: "1.0.0" };
    // The finite catalog can end at backup. Storage is a prerequisite only
    // when the generated graph includes the snapshot storage edge.
    const requires = role === "backup" && links.includes(idFor("storage")) ? [idFor("storage")] : [];
    resources.push({
      id, path, title, summary, action: `open_${role}`, response: `${role}_manifest`, links, requires,
      service: {
        level,
        manifest: { ...identity, dependencies: links, metadata: { reasons } },
        api: { method: "GET", path, description: summary },
        schema: { ...identity, fields: ["resourceId", "dependencies", "metadata", "version"] },
        migrations: [{ ...identity, description: `Created ${role} manifest schema.` }]
      }
    });
  }
  return resources;
}
