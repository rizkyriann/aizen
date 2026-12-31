import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import type { Config } from "../config.js";
import type { View } from "../routing/registry.js";

interface Session {
  created: number;
  last: number;
  recent: { id: string; action: string; at: number }[];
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

  constructor(
    private readonly limits: Config["session"],
    private readonly now: () => number = () => performance.now()
  ) {}

  private remove(key: string) {
    this.created.delete(key);
    this.active.delete(key);
  }

  private prune(time: number) {
    for (const [key, state] of this.created) {
      if (time - state.created < this.limits.absoluteMs) break;
      this.remove(key);
      this.expired++;
    }
    for (const [key, state] of this.active) {
      if (time - state.last < this.limits.idleMs) break;
      this.remove(key);
      this.expired++;
    }
  }

  visit(view: View, header: string, path: string): { body: string; cookie?: string } {
    const { cookieName, absoluteMs, maxSessions } = this.limits;
    if (!cookieName || absoluteMs < 1000) return { body: view.first };
    const handle = readHandle(header, cookieName);
    if (handle === null) return { body: view.first };
    const time = this.now();
    this.prune(time);
    const state = handle && this.active.get(handle);
    const key = state ? handle : randomBytes(24).toString("base64url");
    const session: Session = state || { created: time, last: time, recent: [] };
    const revisited = session.recent.some(entry => entry.id === view.id);
    // Two bounded 64-byte ASCII codes and a timestamp per entry keep 16 entries below 8 KiB.
    if (session.recent.length === 16) session.recent.shift();
    session.recent.push({ id: view.id, action: view.action, at: time });
    session.last = time;
    if (!state) {
      const oldest = this.active.keys().next().value;
      if (this.active.size >= maxSessions && oldest !== undefined) {
        this.remove(oldest);
        this.evicted++;
      }
      this.created.set(key, session);
    }
    this.active.delete(key);
    this.active.set(key, session);
    const body = revisited ? view.returning : view.first;
    if (state) return { body };
    const cookie = `${cookieName}=${key}; Path=${path}; Max-Age=${Math.floor(absoluteMs / 1000)}; Secure; HttpOnly; SameSite=Lax`;
    return { body, cookie };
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
