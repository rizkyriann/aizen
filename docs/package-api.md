# 06 · Standalone package API

[PRD](../PRD.md) · [Route ownership](compatibility-and-conflict-management.md) · [Synthetic fixtures](scenario-library.md)

**Status:** alpha. `@rizkyriann/aizen` provides three ESM exports. Express 5 is an optional peer, required by the host application using the adapter. See [installation](../README.md#installation).

## Express integration

Suppose an application uses `/api/v1` and its owner has verified that `/internal` is free of host handlers, fallback ownership, proxy rewrites and static assets. The example assumes `app`, `apiRouter` and `notFoundHandler` already exist. Existing global security controls stay in place.

```typescript
import { createAizen } from "@rizkyriann/aizen";
import { expressAdapter } from "@rizkyriann/aizen/express";

const decoys = createAizen({
  enabled: process.env.AIZEN_ENABLED === "true",
  routing: {
    mode: "namespace",
    namespace: "/internal",
    ownershipReviewed: true,
    protectedPaths: ["/api/v1"]
  },
  scenario: "orchid-v1",
  behavior: "linked"
});

app.use("/api/v1", apiRouter);
// Register all other legitimate handlers before the adapter.
app.use(expressAdapter(decoys));
app.use(notFoundHandler);
```

The application reads its optional environment switch. AIZEN requires no environment variables. Setting `ownershipReviewed` is an owner assertion after review, never an automatic scan. `protectedPaths` adds local exclusions. It cannot prove there are no dynamic routes. Before deployment, inspect `decoys.status()` during startup and run route parity tests against the actual host.

For individual reservations, replace the `routing` object with this example. Only these two installed resources may activate; optional links to other views disappear.

```json
{
  "mode": "explicit",
  "ownershipReviewed": true,
  "routes": [
    {"method": "GET", "path": "/internal"},
    {"method": "GET", "path": "/internal/catalog"}
  ]
}
```

## Custom paths

Choose a dedicated prefix per deployment. For example, set `AIZEN_BASE_PATH=/sandbox`
and `AIZEN_ENABLED=true` in the host environment. Check the final routes against
the host router, static assets, redirects and proxy rewrites before approving them.

```ts
const basePath = process.env.AIZEN_BASE_PATH;
if (!basePath) throw new Error("AIZEN_BASE_PATH is required");
const decoys = createAizen({
  enabled: process.env.AIZEN_ENABLED === "true",
  behavior: "adaptive",
  scenario: "orchid-services-v1",
  routing: {
    mode: "namespace", basePath,
    ownershipReviewed: true, // only after reviewing this deployment
    routeMap: { "/internal/backup-service": `${basePath}/snapshots` },
    hostRoutes: ["/health", "/login"],
    protectedPaths: ["/api", "/admin"],
    onConflict: "skip"
  }
});
console.table(decoys.status().routes); // local startup diagnostics only
app.use(expressAdapter(decoys));
```

`basePath` replaces `/internal` in the chosen catalog. `routeMap` overrides individual
original paths with absolute destinations inside that prefix. Links, API paths and
secure cookie scope use the new locations. No old aliases or wildcard handlers
are added. A typo, an absent source in the selected graph, an out-of-scope target,
an overlong path or duplicate destinations (including case variants) disables the
instance with `invalid_config`. Use `/internal` as `basePath` to rename only a child.

Host exclusions compare final paths case-insensitively. Register literal paths
in `hostRoutes`; for dynamic routes such as `/api/:id` protect the entire `/api`
subtree with `protectedPaths`. Either exclusion inside the prefix suppresses
session cookies. Detection only covers declarations. Keep host security and
application handlers first. Inspect `status().routes` locally after startup and
after changing a seed. Never expose it as a public diagnostics endpoint.

## Public surface

| Operation | Alpha contract |
|---|---|
| `createAizen(options?)` | Validate local options and installed fixtures, construct a scoped instance, and return an inactive instance with a bounded reason on invalid setup. No network or database work. |
| `expressAdapter(instance)` | Return middleware for a single trusted host scope. No listener, global patch, authentication hook or body parser. |
| `instance.status()` | Return a read-only copy of aggregate local status and bounded manifest issues. Never expose a public diagnostic route automatically. |
| `instance.disable()` | Idempotently stop admissions and invalidate state. New requests pass through. Drain admitted work before changing route ownership. |

For initial simplicity there is no in-place re-enable or configuration mutation. To re-enable, review the latest ownership inventory, construct a fresh instance and redeploy the adapter. Rollback may also remove the middleware and dependency entirely.

## Options

| Field | Default | Contract |
|---|---|---|
| `enabled` | `false` | Explicit boolean. When false, validate locally and serve no responses. |
| `routing.mode` | `explicit` | `explicit` or `namespace`; mutually exclusive forms. |
| `routing.ownershipReviewed` | `false` | Required true for activation. Review the host, scope and proxy behavior outside the package. |
| `routing.routes` | `[]` | Explicit mode only; exact GET/path pairs from the installed manifest. |
| `routing.namespace` | Unset | Namespace mode only; one dedicated non-root prefix matched on a full segment boundary. No automatic remapping of fixture paths. |
| `routing.basePath` | Unset | Namespace mode only, mutually exclusive with `namespace`. Relocate both the root and children. |
| `routing.routeMap` | `{}` | Requires `basePath`. Map original paths to final paths, up to 128 entries. |
| `routing.hostRoutes` | `[]` | Up to 128 exact host-owned paths, across all methods. |
| `routing.onConflict` | `skip` | `skip` withholds conflicting routes and required dependents. `disable` stops the whole instance on a declared host conflict. |
| `routing.protectedPaths` | `[]` | Exact static paths and their descendants excluded across all methods. No pattern syntax. Deny takes precedence. |
| `scenario` | `orchid-v1` | Original five views or `orchid-services-v1`. Unknown IDs leave the instance inactive. |
| `behavior` | `linked` | Original: `static` or `linked`. Services: `linked` or `adaptive`. |
| `graph` | Services only | `seed` defaults to `orchid` (1–64 ASCII letters, digits, `_` or `-`). Positive integer `maxNodes`, `depth`, `branching` default to 12, 3, 3 with ceilings 32, 6, 4. |
| `telemetry` | Off | Adaptive services only. Supply `{ sink }` for local delivery. |
| `decoding` | Off | Adaptive services with secure continuity only. One optional challenge per session. |
| `session.maxSessions` | `1000` | Positive integer, at most 1,000. |
| `session.idleMs` | `900000` | Positive integer up to 15 minutes, at most `absoluteMs`. |
| `session.absoluteMs` | `3600000` | Positive integer up to one hour. |
| `session.cookieName` | Unset | Opt into linked or adaptive session continuity only after reserving a unique cookie name matching `aizen_` plus 1–48 ASCII letters, digits, hyphens or underscores. Requires namespace mode. |

Without a cookie name, linked views retain their navigation and stay stateless. With a name, continuity requires a secure request, an exclusive namespace with no protected descendants, and an absolute lifetime of at least one second. Missing or unsafe context produces a stateless view. The adapter checks for an already staged host cookie with that name. The owner must still verify cookie ownership and configure trusted proxies correctly. Only `GET` is supported.

`instance.dispatch` is the internal adapter boundary. The Express adapter owns method, protocol, framing, response and mount checks. Applications should mount the adapter instead of wiring incoming URLs directly to this lower-level method.

Use case-sensitive absolute ASCII paths up to 256 bytes. Reject unsupported keys, malformed types, wildcard reservations, `/` as a namespace, duplicate entries and mutually incompatible options. A review with no eligible resources cannot enable a handler. Local limits may only be reduced. No server URL, API key, model provider, production data adapter or arbitrary executable policy option is accepted.

## Public decoding challenge

Enable `decoding: { enabled: true, maxLayers: 10, maxAttempts: 3 }` alongside
`scenario: "orchid-services-v1"`, `behavior: "adaptive"` and
`session: { cookieName: "aizen_orchid" }`. `maxLayers` sets the exact depth
(integer 1–10, default 10). `maxAttempts` accepts integers 1–3, default 3.
Missing cookie configuration or incompatible modes disable the
instance. Use HTTPS and an exclusive reviewed namespace. When cookie
continuity is unavailable the normal directory has no challenge.

1. GET the directory (including any route mapping). The optional `challenge`
   has `status: "open"`, `payload`, `decode`, `remaining` and `answerHeader`.
   Apply `decode` in order to obtain a synthetic 16-character lowercase hex
   label. Use the listed order directly; each step returns ASCII text.
2. Repeat that GET with the session cookie and `X-Aizen-Answer: <label>`.
   The Express adapter accepts the header on the existing body-free route.
   No query parameter or request body is used. Missing answers cost no attempt.
   Each supplied mismatch on an open challenge consumes one attempt.
3. A match yields `{"status":"solved"}`; the final mismatch yields
   `{"status":"exhausted"}` in `challenge`. Both states persist for the
   session. No additional resources, privileges or challenges are unlocked.
   An expired cookie starts a fresh session; the first request only issues
   the challenge. Existing visit limits apply to all requests.

Depths 4–10 randomize the operations once per session. The payload (at most
512 ASCII bytes) and steps stay fixed across retries. Consecutive challenges
issued by one store have different sequences; sequences can recur later or
in another instance. For legacy clients set `maxLayers: 3` explicitly. Depths
1–3 apply the last 1–3 steps of `["hex", "reverse", "base64"]`.

Decode `hex` and `base64` normally. `base64url` and RFC 4648 `base32`
(uppercase alphabet A–Z, 2–7) omit padding. `reverse` reverses the string,
`swapcase` switches ASCII letter case, `rot13` rotates letters by 13 within
each case, and `rot47` rotates characters `!` through `~` by 47.

Optional local `service_visit` events include `decoding` on transitions:
`issued`, `incorrect`, `solved` or `exhausted`. AIZEN never logs the label,
payload or submitted value. Configure upstream logging to redact the header
and session cookies. Results describe an interaction; they cannot establish
whether a human or software completed it. The separate multi-stage simulator
remains outside the npm package.

## Example status

For the enabled namespace example with all five installed resources available:

```json
{
  "state": "active",
  "mode": "namespace",
  "manifest": "orchid-v1",
  "behavior": "linked",
  "registered": 5,
  "active": 5,
  "withheld": 0,
  "conflicts": 0,
  "routes": [
    {"path":"/internal","state":"active"},
    {"path":"/internal/catalog","state":"active"},
    {"path":"/internal/project","state":"active"},
    {"path":"/internal/activity","state":"active"},
    {"path":"/internal/review","state":"active"}
  ],
  "issues": [],
  "sessions": {"current": 0, "expired": 0, "evicted": 0},
  "telemetry": {"dropped": 0}
}
```

`registered` counts distinct manifest keys examined. `active + withheld = registered`. `conflicts` counts directly conflicting keys among withheld entries; an intentionally unapproved resource is not a conflict. The explicit example has 2 active and 3 withheld resources. Count each shared resource once. For invalid manifests with no valid registry, all gauges are zero and `issues` explains the failure.

| State | Meaning |
|---|---|
| `disabled` | Explicitly off, shut down or invalid setup. |
| `validation_only` | Enabled but review or reservations are missing. |
| `active` | All eligible requested resources are active. |
| `degraded` | A conflict or unresolved dependency withdrew requested resources; the safe remainder may be empty. |

Each issue contains a controlled reason and, when known, a synthetic resource ID. Diagnostic counters are aggregate and process-local. The host may inspect them without collecting visitor activity. No network interface is exposed. See the [conflict reason catalog](compatibility-and-conflict-management.md).

## Framework examples

Build and install the checkout locally in your host and copy the relevant example. Frameworks belong to the host. These examples use stateless explicit reservations and leave telemetry off. Keep the original target intact, reserve each literal path exclusively, and reject bodies, upgrades, overrides and ambiguous targets at ingress before any framework can rewrite or strip them. Use HTTP/1.1 for the Fastify example. Neither example provides a wildcard fallback or public simulation.

**Fastify 5:** copy [routes.mjs](../examples/fastify/routes.mjs) alongside this module. Mount at the root without rewrites, prefixes or URL normalization. Keep host security hooks in place. Unmatched or disabled requests use Fastify's not-found handler; automatic HEAD exposure is disabled for these two GET routes.

```js
import Fastify from "fastify";
import { createAizen } from "@rizkyriann/aizen";
import { registerRoutes, routes } from "./routes.mjs";

const app = Fastify();
const instance = createAizen({
  enabled: true, scenario: "orchid-services-v1", behavior: "linked",
  routing: { mode: "explicit", routes, ownershipReviewed: true }
});
registerRoutes(app, instance);
await app.listen({ host: "127.0.0.1", port: 3000 });
```

**Next.js App Router:** copy [route.mjs](../examples/next/route.mjs) to `app/internal/route.js` in a Node runtime project. Reserve only `/internal`; outgoing links are filtered. The dedicated handler returns 404 on a miss, including Next's implicit HEAD invocation. Other verbs remain framework-owned. **Before Next.js or any URL parser normalizes the target**, enforce literal case-sensitive `/internal` for this mount, ignoring only the query. Reject aliases including encoded characters, dot segments, repeated slashes, backslashes, trailing slashes and rewrites into this route. A `Request` can already contain a canonical URL for an ambiguous raw target. If original-target enforcement is unavailable, leave the example unmounted. Each worker or cold start has its own admission window; enforce shared quotas upstream.

For rollback, disable instances where accessible, remove dedicated routes from every replica, drain admitted work and revalidate ownership before reuse. Rebuild/redeploy Next without the route. `disable()` alone does not unregister framework routes.

## Local events

With Express, set `scenario: "orchid-services-v1", behavior: "adaptive"` and optionally `telemetry: { sink: jsonLogger(localStream) }` using `import { jsonLogger } from "@rizkyriann/aizen/telemetry"` and a host-owned local Node Writable. Alternatively provide a trusted nonblocking `(event, signal) => void | Promise<void>` that honors cancellation. No network transport is supplied. Keep streams local, restrict access and set retention limits.

Each JSON line contains `service_visit`, Unix seconds, synthetic resource ID, mechanism, graph level, counts, labels and optionally a random session correlation ID independent of the cookie. No raw paths, headers, addresses, cookies, answers or bodies. See [policy](adaptive-policy.md). Delivery is deferred with one in flight, up to 128 pending events of 1 KiB each, backpressure handling and no retries. Overflow drops newest; inspect `status().telemetry.dropped` for losses including sink failures. Disable discards queued work and signals cancellation without closing the stream. Synchronous sink code can still stall the process.
