import { validate, within } from "./config.js";
import type { AizenOptions, Behavior, Config } from "./config.js";
import { compileRegistry } from "./routing/registry.js";
import type { Issue } from "./routing/registry.js";
import { orchid } from "./scenarios/orchid.js";
import { SessionStore } from "./sessions/store.js";

export type { AizenOptions, Behavior };

export interface AizenStatus {
  readonly state: "disabled" | "validation_only" | "active" | "degraded";
  readonly mode: "explicit" | "namespace";
  readonly manifest: "orchid-v1";
  readonly behavior: Behavior;
  readonly registered: number;
  readonly active: number;
  readonly withheld: number;
  readonly conflicts: number;
  readonly issues: readonly Readonly<Issue>[];
  readonly sessions: Readonly<{ current: number; expired: number; evicted: number }>;
}

export interface Aizen {
  status(): AizenStatus;
  disable(): void;
  /** Adapter boundary, after method, framing and host ownership checks. */
  dispatch(path: string, readSecureCookie?: (name: string) => string | undefined):
    { body: string; cookie?: string } | undefined;
}

export function createAizen(options: AizenOptions = {}): Aizen {
  let config: Config;
  let registry: ReturnType<typeof compileRegistry>;
  try {
    config = validate(options);
    registry = compileRegistry(config, orchid);
  } catch {
    return {
      status: () => ({
        state: "disabled", mode: "explicit", manifest: "orchid-v1", behavior: "static",
        registered: 0, active: 0, withheld: 0, conflicts: 0,
        issues: [{ reason: "invalid_config" }], sessions: { current: 0, expired: 0, evicted: 0 }
      }),
      disable() {},
      dispatch: () => undefined
    };
  }

  const { views, registered, conflicts, issues } = registry;
  const { mode, behavior, namespace } = config;
  const store = new SessionStore(config.session);
  // Never broaden a cookie over a protected child or a disjoint set of paths.
  const { cookieName } = config.session;
  const cookiePath = namespace && cookieName &&
    !config.protectedPaths.some(path => within(path.toLowerCase(), namespace.toLowerCase()))
    ? namespace : undefined;
  let state: AizenStatus["state"] = !config.enabled ? "disabled"
    : !config.reviewed ? "validation_only"
    : issues.length ? "degraded" : "active";

  return {
    status() {
      const active = state === "disabled" ? 0 : views.size;
      return {
        state, mode, manifest: "orchid-v1", behavior, registered, active,
        withheld: registered - active, conflicts, issues: issues.map(issue => ({ ...issue })),
        sessions: store.status()
      };
    },
    disable() {
      state = "disabled";
      views.clear();
      store.clear();
    },
    dispatch(path, readSecureCookie) {
      if (state !== "active" && state !== "degraded") return;
      const view = views.get(path);
      if (!view) return;
      if (cookiePath && cookieName && readSecureCookie) {
        try {
          const cookie = readSecureCookie(cookieName);
          if (!views.has(path)) return;
          if (cookie !== undefined) return store.visit(view, cookie, cookiePath);
        } catch {
          // Continuity is optional; the approved response remains usable.
          if (!views.has(path)) return;
        }
      }
      return { body: view.first };
    }
  };
}
