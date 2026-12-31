import { describe, expect, it } from "vitest";
import { createAizen } from "../src/index.js";
import { SessionStore } from "../src/sessions/store.js";

const limits = { cookieName: "aizen_orchid", idleMs: 1000, absoluteMs: 3000, maxSessions: 2 };
const view = { id: "res_docs", action: "open_docs", first: "new", returning: "seen" };
const config = {
  enabled: true,
  routing: { mode: "namespace", ownershipReviewed: true, namespace: "/internal" },
  session: limits
} as const;

describe("bounded local state", () => {
  it("expires at the exact idle and absolute deadlines", () => {
    let now = 0;
    const store = new SessionStore(limits, () => now);
    const cookie = store.visit(view, "", "/internal").cookie!.split(";")[0]!;
    for (now of [999, 1998, 2997]) {
      expect(store.visit(view, cookie, "/internal").body).toBe("seen");
    }
    now = 3000;
    expect(store.visit(view, cookie, "/internal").body).toBe("new");
    now = 4000;
    expect(store.status()).toEqual({ current: 0, expired: 2, evicted: 0 });
  });

  it("evicts the least recently active handle and caps history at 16", () => {
    const store = new SessionStore(limits, () => 1);
    const open = () => store.visit(view, "", "/internal").cookie!.split(";")[0]!;
    const first = open();
    const second = open();
    store.visit(view, first, "/internal");
    open();
    expect(store.status()).toEqual({ current: 2, expired: 0, evicted: 1 });
    expect(store.visit(view, first, "/internal").body).toBe("seen");
    for (let i = 0; i < 16; i++) store.visit({ ...view, id: "res_review" }, first, "/internal");
    expect(store.visit(view, first, "/internal").body).toBe("new");
    expect(store.visit(view, second, "/internal").body).toBe("new");
  });

  it("only reads a cookie after matching and resets continuity across scopes", () => {
    const a = createAizen(config);
    const b = createAizen(config);
    let reads = 0;
    expect(a.dispatch("/api", () => { reads++; return ""; })).toBeUndefined();
    expect(reads).toBe(0);
    const issued = a.dispatch("/internal", () => "")!.cookie!;
    expect(issued).toMatch(/^aizen_orchid=[\w-]{32}; Path=\/internal; Max-Age=3; Secure; HttpOnly; SameSite=Lax$/);
    const handle = issued.split(";")[0]!;
    const revisit = (app: typeof a) => JSON.parse(app.dispatch("/internal", () => handle)!.body).revisited;
    expect(revisit(a)).toBe(true);
    expect(revisit(b)).toBe(false);
    expect(JSON.stringify(a.status())).not.toContain(handle);
    a.disable();
    expect(a.status().sessions.current).toBe(0);
    expect(a.dispatch("/internal", () => handle)).toBeUndefined();
  });

  it("uses stateless defaults if scope or cookies are unsafe", () => {
    const app = createAizen(config);
    for (const header of [undefined, "aizen_orchid=invalid", `aizen_orchid=${"x".repeat(32)}; aizen_orchid=${"y".repeat(32)}`]) {
      expect(app.dispatch("/internal", () => header)?.cookie).toBeUndefined();
    }
    const partial = createAizen({ ...config, routing: { ...config.routing, protectedPaths: ["/internal/project"] } });
    expect(partial.dispatch("/internal", () => "")?.cookie).toBeUndefined();
    expect(app.status().sessions.current).toBe(0);
  });
});
