# 13 · Compatibility and conflict management

[Product requirements](../PRD.md) · [Architecture](system-architecture.md) · [Package API](package-api.md) · [Verification](testing-strategy.md)

**Status:** proposed standalone integration contract. The application owner has final authority over every request. This contract applies to all package behaviors, including optional adaptive experiments.

## 1. What happens when both systems use `/api/v1`?

An application that serves `GET /api/v1` owns that path across all methods. AIZEN cannot register it. A router **mounted** at `/api/v1` may also own descendants. The owner must establish which paths the router handles, including middleware, dynamic routes and fallbacks. An unused-looking path is insufficient evidence.

The following cases use a hypothetical test manifest to illustrate ownership. The bundled `orchid-v1` fixture uses `/internal` only. The [Express example](package-api.md) additionally excludes the entire `/api/v1` subtree.

| Application behavior | Proposed decoy | Decision |
|---|---|---|
| Exact `GET /api/v1` | `GET /api/v1` | Block the decoy. |
| Exact `POST /api/v1` | `GET /api/v1` | Exclude the entire path from AIZEN across methods. |
| Only exact `GET /api/v1`, with reviewed child reservations | `GET /api/v1/inventory` | Eligible only with a local reservation, a registered fixture and no other overlap. |
| `/api/v1/:id` or a nested router claiming every child | `GET /api/v1/inventory` | Block. The application can consume this request. |
| SPA fallback or wildcard owns the subtree | Any descendant | Block unless the owner explicitly excludes a dedicated namespace from that handler and tests the result. |
| Ownership or proxy rewriting is unknown | Any affected path | Keep the affected scope inactive. |

An application's `401`, `403`, `404`, `405`, `429` or `500` is final. A handler calling `next()` can still own the path. Never intercept a response, infer availability from a status code or issue probes to discover unused routes.

## 2. Local routing modes

The host supplies all authority locally. It selects a trusted scope, verifies exclusions, chooses a bundled scenario and enables the package explicitly. An installed fixture cannot reserve its own path.

| Mode | Permission | Default behavior |
|---|---|---|
| `explicit` (P0, default) | Owner approves exact method/path pairs individually. | No reservations means validation only. |
| `namespace` (P0) | Owner dedicates a non-root path and its descendants to installed, locally reviewed resources. | Only exact registered method/path pairs can respond. Unregistered descendants pass through. |

Illustrative routing fragment for one application and trusted host scope. A reservation only permits a resource if it is also defined in the selected manifest.

```json
{
  "routing": {
    "mode": "explicit",
    "ownershipReviewed": true,
    "routes": [
      {"method": "GET", "path": "/internal/catalog"}
    ]
  }
}
```

Alternatively, after the owner dedicates `/internal`:

```json
{"routing":{"mode":"namespace","namespace":"/internal","ownershipReviewed":true}}
```

`/internal` includes the root itself and `/internal/catalog`; it excludes `/internal-tools`. A namespace never grants automatic ownership of a newly added host route. Do not mix modes in one scope or reserve `/` as a namespace. The package defaults to disabled. When enabled without review or reservations it runs validation only: zero active resources, no visitor state and no response changes. Explicit `protectedPaths` exclude each listed path and its descendants even inside a reservation.

## 3. Host integration and Route Guard

The owner reviews the inventory of routes, mounts, dynamic patterns, static paths, rewrites and fallbacks before setting `ownershipReviewed`. That flag is an assertion, not proof. Express middleware ordering alone cannot prove exclusivity. The package does not rely on undocumented framework internals. Omit ambiguous reservations or exclude the affected subtree using `protectedPaths`. If exclusion cannot be established, leave the scope inactive.

1. **Preserve the host pipeline.** Keep authentication, authorization, CORS, security headers and global limits in force. Install the adapter after legitimate handlers and before a neutral final unmatched response, or inside an explicitly excluded, dedicated namespace. Account for earlier body parsers and application middleware with side effects. If safe ordering cannot be arranged, leave the scope inactive.
2. **Check ownership before reading input.** Skip disabled, validation-only, ambiguous or already-handled requests. Never attach to upgrade, WebSocket or streaming/SSE traffic. Preserve `HEAD`, `OPTIONS`, preflight and method-override requests for the host. Do not infer `HEAD` from `GET`.
3. **Compare at the correct mount.** Match the effective method and full application path, including router base paths. Use trusted deployment configuration for origin, tenant and proxy rewrites. Ignore query strings for lookup. Use exact case-sensitive ASCII decoy paths. Reject an approval when case folding, trailing slashes, repeated separators, encoded delimiters, dot segments or decoding differences could overlap an application path. Never rewrite or repeatedly decode the incoming request.
4. **Require all checks to agree.** Local enablement, reviewed host exclusion, local reservation, valid installed manifest, active registry entry and local safety limits must all permit the match. The first adapter serves only body-free GET requests. Pass requests with bodies or uncertain framing to the host without reading them.
5. **On pass-through**, continue the untouched request exactly once if the host pipeline is still open. No body consumption, header mutation, cookie or decoy session. Leave an already started response alone. After claiming a confirmed decoy, use a bounded local error response on failure and never redispatch to host business logic.

```mermaid
flowchart TD
    A[Request reaches adapter] --> B{Host response started?}
    B -->|Yes| C[Leave response alone]
    B -->|No| D{Enabled and protocol supported?}
    D -->|No| P[Continue host pipeline unchanged]
    D -->|Yes| E{Host exclusion and reservation confirmed?}
    E -->|No or uncertain| P
    E -->|Yes| F{Exact active registry entry?}
    F -->|No| P
    F -->|Yes| G[Validate bounded action and resolve session]
    G --> H[Choose approved response variant]
```

## 4. One registry, one owner per route

The package compiles one local resource registry per trusted application, tenant and origin scope. Use `(method, canonical path)` as its lookup key within that scope. Each entry owns a stable `resource_id`, its approved response variants, fixed action, default response, related synthetic entities and dependency references. Each ID must resolve to one key in a manifest. The host exclusion check remains path-wide even though decoy lookup is method-specific.

For example, `res_project` owns `GET /internal/project`. Its default is `project_summary`. The experimental `project_context` variant represents the same fictional project on the same route. Choosing a different view cannot increase route ownership or resource count.

Two independent registrations for the same key, conflicting defaults, an unapproved variant or a dangling reference invalidate a manifest. Never choose a winner by registration order. Scenario modules provide data; only the adapter handles requests. The adaptive engine cannot change path ownership.

## 5. Conflict lifecycle

Separate the immutable installed manifest from the **effective local registry**. Exclusions can only remove permissions. Rebuild the registry in a newly validated instance whenever route ownership changes.

| Checkpoint | Required behavior |
|---|---|
| Development | Run local validation against declared host ownership and the installed manifest. Show a bounded report with remediation. |
| CI/CD | Require route parity tests for the integration using the application's declared ownership. Do not rely on automatic discovery. |
| Startup | Validate before serving. Suppress locally conflicting resources and their dependent variants, links and rules. Keep independent validated entries available. If safety cannot be established for the remaining graph, disable that scope. Never prevent the host from starting. |
| Package or fixture update | Validate each new manifest against current local reservations and exclusions. An invalid candidate stays inactive. Recheck the old version against current ownership before rollback. |
| Host change | Before exposing new routes, disable the affected instance, drain in-flight work, update the ownership inventory and deploy a newly validated instance. Clear affected sessions. |
| Runtime | A mismatch or ambiguity passes through. On confirmed ownership drift, disable the affected scope immediately and withhold the resource and its dependencies during revalidation. |
| Recovery | Require owner review and validation before restoring withdrawn resources. Reinstalling an older package cannot authorize a reclaimed route. |

**Example migration:** the application is about to claim `/internal/project`. Disable the affected instances and drain them first. Exclude the reclaimed path, rebuild the registry and check that the catalog no longer links to that resource. Deploy the real handler and run parity checks. Update or drain every replica before cutover.

The package cannot automatically detect arbitrary runtime mutations of an Express router. The host must restart with a reviewed inventory or keep the package disabled for mutable scopes. Discard a candidate compiled against an outdated inventory.

## 6. Compatibility beyond routing

| Surface | Contract |
|---|---|
| Cookies and sessions | Separate opaque handles, host-only secure cookies and a dedicated name per scope. Never overwrite, clear or reuse host authentication cookies. For disjoint explicit paths without safe cookie scope, use independent sessions. |
| Authentication, middleware and errors | Preserve application identity, permissions, error handlers, request streams and global controls. Never invoke business logic from a fixture. |
| Headers, CORS and caching | Write only confirmed decoy responses, preserve mandatory security headers and never broaden CORS. Set `Cache-Control: private, no-store` and verify CDN bypass for session-dependent content. |
| Static assets, SPA and indexing | Respect assets and frontend fallbacks. Omit decoys from sitemaps and send `X-Robots-Tag: noindex, nofollow` only on decoy responses. Indexing directives provide no access control. |
| Rate limits and resources | Bound decoy work separately without bypassing global protections. If shared quotas can starve legitimate traffic, leave the package disabled. |
| Logging and persistence | Keep bounded local diagnostics separate from application logs. Never reuse host tables, pools or session storage. No persistent visitor history. |
| Environment and dependencies | The host supplies options. Never mutate the host environment, framework prototypes, global timers or error handlers. Keep adapter dependencies optional. |
| Proxies, hosts and tenants | Use the host's trusted scope resolver and separate instances, cookie scopes, registries and session stores. Unresolved scopes pass through. |

## 7. Reporting and operator action

Local diagnostics show the mode, manifest ID, active and withheld counts and controlled issue codes. Never include raw incoming URLs, real host route lists, credentials or request contents. Report at most one issue per affected resource, capped at 128 entries. Use the table below to interpret each issue.

| Condition | Local reason | Operator action |
|---|---|---|
| No approval | `awaiting_approval` | Review and approve explicit entries or a dedicated namespace. |
| Application owns the path | `host_owned` | Remove the proposed decoy or choose a different reserved path. |
| Unknown match semantics or scope | `ambiguous_scope` | Verify the mount, proxy and host routing rules. |
| Duplicate owner or invalid variant | `registry_conflict` | Consolidate variants under one resource ID and validate again. |
| Entry depends on a withdrawn resource | `dependency_withheld` | Remove the reference or restore its approved dependency. |
| Resource outside permission | `outside_reservation` | Leave it inactive; review any requested expansion separately. |
| Invalid local settings | `invalid_config` | Correct the settings and create a fresh instance. |

Read [local status](package-api.md) explicitly when reviewing an installation. No conflict, error or visitor data is exported. The package has no background reporting service.
