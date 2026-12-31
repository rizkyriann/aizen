export type Behavior = "static" | "linked";
type Reservation = { method: "GET"; path: string };
type Routing = {
  ownershipReviewed?: boolean;
  protectedPaths?: readonly string[];
} & (
  | { mode?: "explicit"; routes?: readonly Reservation[] }
  | { mode: "namespace"; namespace: string }
);

export interface AizenOptions {
  enabled?: boolean;
  routing?: Routing;
  scenario?: "orchid-v1";
  behavior?: Behavior;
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
    Object.keys(value).every(key => keys.includes(key)));
}

function limit(value: number | undefined, ceiling: number): number {
  if (value === undefined) return ceiling;
  requireValid(Number.isInteger(value) && value > 0 && value <= ceiling);
  return value;
}

export function validate(options: AizenOptions) {
  checkKeys(options, ["enabled", "routing", "scenario", "behavior", "session"]);
  const { enabled = false, routing = {}, scenario = "orchid-v1",
    behavior = "linked", session = {} } = options;
  requireValid(typeof enabled === "boolean" && scenario === "orchid-v1");
  requireValid(behavior === "static" || behavior === "linked");
  checkKeys(routing, ["mode", "ownershipReviewed", "protectedPaths", "routes", "namespace"]);
  const { mode = "explicit", ownershipReviewed = false, protectedPaths = [] } = routing;
  requireValid(typeof ownershipReviewed === "boolean");
  requireValid(Array.isArray(protectedPaths) && protectedPaths.length <= MAX_RESOURCES);
  for (const path of protectedPaths) requireValid(path === "/" || validPath(path));
  const paths = new Set<string>();
  let namespace: string | undefined;
  if (routing.mode === "namespace") {
    requireValid(!("routes" in routing) && validPath(routing.namespace));
    namespace = routing.namespace;
  } else {
    requireValid(mode === "explicit" && !("namespace" in routing));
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
    requireValid(behavior === "linked" && namespace !== undefined);
  }
  return {
    enabled, behavior, mode, namespace, paths, protectedPaths: [...protectedPaths],
    reviewed: ownershipReviewed && (namespace !== undefined || paths.size > 0),
    session: { cookieName, idleMs, absoluteMs, maxSessions: limit(session.maxSessions, 1000) }
  };
}

export type Config = ReturnType<typeof validate>;
