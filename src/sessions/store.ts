import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import { MAX_RESPONSE, type Behavior, type Config } from "../config.js";
import { advance, present, type ChallengeState } from "./decoding.js";
import { observe, type Observation, type Visit } from "../detection/behavior.js";
import { limited, type DispatchResult } from "./budget.js";
import type { View } from "../routing/registry.js";

interface Session {
  created: number;
  last: number;
  recent: string[];
  history: Visit[];
  correlationId?: string;
  challenge?: ChallengeState;
}

// Return undefined for an absent cookie and null for an ambiguous cookie.
function readHandle(header: string, name: string) {
  if (header.length > 8192) return null;
  let handle: string | undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0 || part.slice(0, index).trim() !== name) continue;
    const value = part.slice(index + 1).trim();
    if (handle !== undefined || !/^[A-Za-z0-9_-]{32}$/.test(value)) return null;
    handle = value;
  }
  return handle;
}

export class SessionStore {
  // Keep creation order separate from LRU order so either expiry can be
  // checked at the head without scanning all live sessions.
  private readonly created = new Map<string, Session>();
  private readonly active = new Map<string, Session>();
  private expired = 0;
  private evicted = 0;
  private lastDecode?: readonly string[];

  constructor(
    private readonly limits: Config["session"],
    private readonly now: () => number = () => performance.now(),
    private readonly behavior: Behavior = "linked",
    private readonly onObservation?: (observation: Observation, resourceId: string, correlationId?: string) => void,
    private readonly decoding?: Config["decoding"]
  ) {}

  private remove(key: string) {
    this.created.delete(key);
    this.active.delete(key);
  }

  private prune(time: number, remaining = this.limits.maxSessions) {
    for (const [key, state] of this.created) {
      if (!remaining || time - state.created < this.limits.absoluteMs) break;
      this.remove(key);
      remaining--;
      this.expired++;
    }
    for (const [key, state] of this.active) {
      if (!remaining || time - state.last < this.limits.idleMs) break;
      this.remove(key);
      remaining--;
      this.expired++;
    }
  }

  visit(view: View, header?: string, path?: string, started = this.now(), answer?: string): DispatchResult {
    const { cookieName, idleMs, absoluteMs, maxSessions } = this.limits;
    const handle = cookieName && path && header !== undefined && absoluteMs >= 1000
      ? readHandle(header, cookieName) : null;
    const time = view.service ? this.now() : started;
    const found = handle ? this.active.get(handle) : undefined;
    const state = found && time - found.last < idleMs && time - found.created < absoluteMs
      ? found : undefined;
    const history = state?.history ?? [];
    if (view.service && (history.at(-1)?.visits ?? 0) >= 64) return limited();

    const session: Session = { created: state?.created ?? time, last: time, recent: [], history: [] };
    let observation: Observation | undefined;
    const result: DispatchResult = { body: view.first };
    if (view.service) {
      observation = observe(history, view, time);
      session.history = [...history.slice(-15), observation.visit];
      const visited = history.at(-1)?.visited ?? 0;
      const revisited = Boolean(visited & (1 << view.service.index));
      const rotation = this.behavior === "adaptive"
        ? view.service.targets.findIndex(target => !(visited & (1 << target))) : 0;
      result.body = view.service.variants[2 * Math.max(0, rotation) + Number(revisited)]!;
    } else {
      if (state?.recent.includes(view.id)) result.body = view.returning;
      session.recent = [...(state?.recent.slice(-15) ?? []), view.id];
    }
    const key = handle === null ? undefined : state ? handle : randomBytes(24).toString("base64url");
    if (state?.challenge) session.challenge = state.challenge;
    if (key && observation && this.decoding && view.service?.level === 0) {
      const step = advance(session.challenge, this.decoding, answer, this.lastDecode);
      session.challenge = step.state;
      if (step.event) observation.decoding = step.event;
      const directory = JSON.parse(result.body);
      directory.challenge = present(step.state);
      result.body = JSON.stringify(directory);
      if (Buffer.byteLength(result.body) > MAX_RESPONSE) {
        return { status: 503, body: '{"error":"unavailable"}' };
      }
    }
    if (key && observation && this.onObservation) {
      session.correlationId = state?.correlationId ?? randomBytes(16).toString("hex");
    }
    if (key && !state) {
      result.cookie = `${cookieName}=${key}; Path=${path}; Max-Age=${Math.floor(absoluteMs / 1000)}; Secure; HttpOnly; SameSite=Lax`;
    }
    if (view.service && this.now() - started >= 5) {
      return { status: 503, body: '{"error":"unavailable"}' };
    }
    if (key) {
      if (found && !state && handle) {
        this.remove(handle);
        this.expired++;
      }
      this.prune(time, view.service ? 8 : maxSessions);
      this.commit(key, session, state);
      if (observation?.decoding === "issued" && session.challenge?.status === "open") {
        this.lastDecode = session.challenge.encoded.decode;
      }
    }
    if (observation && this.onObservation) {
      try {
        const visit = { ...observation.visit, targets: [...observation.visit.targets] };
        this.onObservation({ ...observation, visit }, view.id, session.correlationId);
      } catch {
        // The internal observer cannot change the committed response.
      }
    }
    return result;
  }

  private commit(key: string, session: Session, state?: Session) {
    if (!state) {
      const oldest = this.active.keys().next().value;
      if (this.active.size >= this.limits.maxSessions && oldest !== undefined) {
        this.remove(oldest);
        this.evicted++;
      }
    }
    this.created.set(key, session);
    this.active.delete(key);
    this.active.set(key, session);
  }

  status() {
    this.prune(this.now());
    return { current: this.active.size, expired: this.expired, evicted: this.evicted };
  }

  clear() {
    this.active.clear();
    this.created.clear();
  }
}
