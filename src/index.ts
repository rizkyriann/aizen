import { performance } from "node:perf_hooks";
import { validate, within } from "./config.js";
import type { AizenOptions, Behavior, Config } from "./config.js";
import { compileRegistry } from "./routing/registry.js";
import type { Issue } from "./routing/registry.js";
import { orchid } from "./scenarios/orchid.js";
import { services, type GraphOptions } from "./scenarios/services.js";
import { Admission, limited, type DispatchResult } from "./sessions/budget.js";
import { SessionStore } from "./sessions/store.js";
import { EventQueue } from "./telemetry/queue.js";

export type { AizenOptions, Behavior, GraphOptions };

export interface AizenStatus {
  readonly state: "disabled" | "validation_only" | "active" | "degraded";
  readonly mode: "explicit" | "namespace";
  readonly manifest: Config["scenario"];
  readonly behavior: Behavior;
  readonly registered: number;
  readonly active: number;
  readonly withheld: number;
  readonly conflicts: number;
  readonly routes: readonly Readonly<{ path: string; state: Issue["reason"] | "active" | "withheld" | "disabled" }>[];
  readonly issues: readonly Readonly<Issue>[];
  readonly sessions: Readonly<{ current: number; expired: number; evicted: number }>;
  readonly telemetry: Readonly<{ dropped: number }>;
}

export interface Aizen {
  status(): AizenStatus;
  disable(): void;
  /** Adapter boundary, after method, framing and host ownership checks. */
  dispatch(path: string, readSecureCookie?: (name: string) => string | undefined, answer?: string):
    DispatchResult | undefined;
}

export function createAizen(options: AizenOptions = {}): Aizen {
  let config: Config;
  let registry: ReturnType<typeof compileRegistry>;
  try {
    config = validate(options);
    registry = compileRegistry(config, config.graph ? services(config.graph) : orchid);
  } catch {
    return {
      status: () => ({
        state: "disabled", mode: "explicit", manifest: "orchid-v1", behavior: "static",
        registered: 0, active: 0, withheld: 0, conflicts: 0, routes: [],
        issues: [{ reason: "invalid_config" }], sessions: { current: 0, expired: 0, evicted: 0 },
        telemetry: { dropped: 0 }
      }),
      disable() {},
      dispatch: () => undefined
    };
  }

  const { views, registered, conflicts, issues, routes } = registry;
  const { mode, behavior, namespace } = config;
  const queue = config.sink && new EventQueue(config.sink);
  const store = new SessionStore(config.session, undefined, behavior, queue?.observe, config.decoding);
  const admission = config.graph && new Admission();
  // Never broaden a cookie over a protected child or a disjoint set of paths.
  const { cookieName } = config.session;
  const cookiePath = namespace && cookieName &&
    ![...config.hostPaths].some(path => within(path, namespace.toLowerCase())) &&
    !config.protectedPaths.some(path => within(path.toLowerCase(), namespace.toLowerCase()))
    ? namespace : undefined;
  let state: AizenStatus["state"] = !config.enabled || (conflicts > 0 && config.onConflict === "disable") ? "disabled"
    : !config.reviewed ? "validation_only"
    : issues.length ? "degraded" : "active";

  return {
    status() {
      const active = state === "disabled" ? 0 : views.size;
      return {
        state, mode, manifest: config.scenario, behavior, registered, active,
        routes: routes.map(route => ({
          path: route.path, state: state === "disabled" && route.state === "active" ? "disabled" : route.state
        })),
        withheld: registered - active, conflicts, issues: issues.map(issue => ({ ...issue })),
        sessions: store.status(), telemetry: { dropped: queue?.dropped ?? 0 }
      };
    },
    disable() {
      state = "disabled";
      views.clear();
      store.clear();
      queue?.disable();
    },
    dispatch(path, readSecureCookie, answer) {
      if (state !== "active" && state !== "degraded") return;
      const view = views.get(path);
      if (!view) return;
      const started = admission ? performance.now() : 0;
      if (admission && !admission.admit(started)) return limited();
      let cookie: string | undefined;
      if (cookiePath && cookieName && readSecureCookie) {
        try {
          cookie = readSecureCookie(cookieName);
        } catch {
          // Continuity is optional; the approved response remains usable.
        }
        if (!views.has(path)) return;
      }
      try {
        if (admission) return store.visit(view, cookie, cookiePath, started, answer);
        if (cookie !== undefined) return store.visit(view, cookie, cookiePath);
      } catch {
        if (admission) return { status: 503, body: '{"error":"unavailable"}' };
      }
      return { body: view.first };
    }
  };
}
