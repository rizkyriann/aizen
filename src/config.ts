import type { GraphOptions } from "./scenarios/services.js";
import type { Sink } from "./telemetry.js";

export type Behavior = "static" | "linked" | "adaptive";
type Reservation = { method: "GET"; path: string };
type Routing = {
  ownershipReviewed?: boolean;
  protectedPaths?: readonly string[];
  hostRoutes?: readonly string[];
  onConflict?: "skip" | "disable";
} & (
  | { mode?: "explicit"; routes?: readonly Reservation[] }
  | { mode: "namespace"; namespace: string }
  | { mode: "namespace"; basePath: string; routeMap?: Readonly<Record<string, string>> }
);

export interface AizenOptions {
  enabled?: boolean;
  routing?: Routing;
  scenario?: "orchid-v1" | "orchid-services-v1";
  graph?: Partial<GraphOptions>;
  behavior?: Behavior;
  decoding?: { enabled: boolean; maxLayers?: number; maxAttempts?: number };
  telemetry?: { sink: Sink };
  session?: {
    maxSessions?: number;
    idleMs?: number;
    absoluteMs?: number;
    cookieName?: string;
  };
}

export const MAX_RESOURCES = 128;
export const MAX_RESPONSE = 64 * 1024;
export const MAX_FIXTURES = 1024 * 1024;

export function requireValid(condition: unknown): asserts condition {
  if (!condition) throw new Error("invalid_config");
}

export function validPath(value: unknown): value is string {
  return typeof value === "string" && value.length <= 256 &&
    /^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(value);
}

export function within(path: string, root: string): boolean {
  return root === "/" || path === root || path.startsWith(root + "/");
}

function checkKeys(value: unknown, keys: string[]) {
  requireValid(value !== null && typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Reflect.ownKeys(value).every(key => typeof key === "string" && keys.includes(key)));
}

function limit(value: number | undefined, ceiling: number, fallback = ceiling): number {
  if (value === undefined) return fallback;
  requireValid(Number.isInteger(value) && value > 0 && value <= ceiling);
  return value;
}

export function validate(options: AizenOptions) {
  checkKeys(options, ["enabled", "routing", "scenario", "behavior", "session", "graph", "telemetry", "decoding"]);
  const { enabled = false, routing = {}, scenario = "orchid-v1",
    behavior = "linked", session = {} } = options;
  requireValid(typeof enabled === "boolean");
  let graph: GraphOptions | undefined;
  if (scenario === "orchid-services-v1") {
    requireValid(behavior === "adaptive" || behavior === "linked");
    const input = options.graph === undefined ? {} : options.graph;
    checkKeys(input, ["seed", "maxNodes", "depth", "branching"]);
    const { seed = "orchid" } = input;
    requireValid(typeof seed === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(seed));
    graph = {
      seed, maxNodes: limit(input.maxNodes, 32, 12),
      depth: limit(input.depth, 6, 3), branching: limit(input.branching, 4, 3)
    };
  } else {
    requireValid(scenario === "orchid-v1" && !("graph" in options));
    requireValid(behavior === "static" || behavior === "linked");
  }
  let sink: Sink | undefined;
  if ("telemetry" in options) {
    const { telemetry } = options;
    requireValid(behavior === "adaptive");
    checkKeys(telemetry, ["sink"]);
    sink = telemetry.sink;
    requireValid(typeof sink === "function");
  }
  checkKeys(routing, ["mode", "ownershipReviewed", "protectedPaths", "routes", "namespace",
    "basePath", "routeMap", "hostRoutes", "onConflict"]);
  const { mode = "explicit", ownershipReviewed = false, protectedPaths = [],
    hostRoutes = [], onConflict = "skip" } = routing;
  requireValid(onConflict === "skip" || onConflict === "disable");
  requireValid(Array.isArray(hostRoutes) && hostRoutes.length <= MAX_RESOURCES);
  const hostPaths = new Set<string>();
  for (const path of hostRoutes) {
    requireValid(path === "/" || validPath(path));
    hostPaths.add(path.toLowerCase());
  }
  requireValid(typeof ownershipReviewed === "boolean");
  requireValid(Array.isArray(protectedPaths) && protectedPaths.length <= MAX_RESOURCES);
  for (const path of protectedPaths) requireValid(path === "/" || validPath(path));
  const paths = new Set<string>();
  let namespace: string | undefined;
  let basePath: string | undefined;
  const routeMap = new Map<string, string>();
  if (routing.mode === "namespace") {
    requireValid(!("routes" in routing));
    if ("basePath" in routing) {
      requireValid(!("namespace" in routing) && validPath(routing.basePath));
      namespace = basePath = routing.basePath;
      const mapping = routing.routeMap === undefined ? {} : routing.routeMap;
      requireValid(mapping !== null && typeof mapping === "object" &&
        Object.getPrototypeOf(mapping) === Object.prototype);
      const keys = Reflect.ownKeys(mapping);
      requireValid(keys.length <= MAX_RESOURCES);
      for (const key of keys) {
        requireValid(validPath(key));
        const target = mapping[key];
        requireValid(validPath(target) && within(target, basePath));
        routeMap.set(key, target);
      }
    } else {
      requireValid(!("routeMap" in routing) && validPath(routing.namespace));
      namespace = routing.namespace;
    }
  } else {
    requireValid(mode === "explicit" && !("namespace" in routing) &&
      !("basePath" in routing) && !("routeMap" in routing));
    const { routes = [] } = routing;
    requireValid(Array.isArray(routes) && routes.length <= MAX_RESOURCES);
    for (const route of routes) {
      checkKeys(route, ["method", "path"]);
      requireValid(route.method === "GET" && validPath(route.path) && !paths.has(route.path));
      paths.add(route.path);
    }
  }

  checkKeys(session, ["maxSessions", "idleMs", "absoluteMs", "cookieName"]);
  const absoluteMs = limit(session.absoluteMs, 3_600_000);
  const idleMs = limit(session.idleMs, 900_000);
  requireValid(idleMs <= absoluteMs);
  const { cookieName } = session;
  if (cookieName !== undefined) {
    requireValid(typeof cookieName === "string" && /^aizen_[A-Za-z0-9_-]{1,48}$/.test(cookieName));
    requireValid(behavior !== "static" && namespace !== undefined);
  }
  let decoding: { maxLayers: number; maxAttempts: number } | undefined;
  if ("decoding" in options) {
    const input = options.decoding;
    checkKeys(input, ["enabled", "maxLayers", "maxAttempts"]);
    requireValid(typeof input.enabled === "boolean");
    const maxLayers = limit(input.maxLayers, 10);
    const maxAttempts = limit(input.maxAttempts, 3);
    if (input.enabled) {
      requireValid(behavior === "adaptive" && cookieName !== undefined && absoluteMs >= 1000);
      decoding = { maxLayers, maxAttempts };
    }
  }
  return {
    enabled, scenario, graph, behavior, sink, mode, namespace, paths, protectedPaths: [...protectedPaths],
    basePath, routeMap, hostPaths, onConflict, decoding,
    reviewed: ownershipReviewed && (namespace !== undefined || paths.size > 0),
    session: { cookieName, idleMs, absoluteMs, maxSessions: limit(session.maxSessions, 1000) }
  };
}

export type Config = ReturnType<typeof validate>;
