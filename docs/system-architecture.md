# 02 · System architecture

[PRD](../PRD.md) · [Components](component-responsibilities.md) · [Routing contract](compatibility-and-conflict-management.md)

**Status:** local alpha. AIZEN runs in the host Node.js process. One package contains everything required to serve synthetic responses offline.

## Deployment boundary

```mermaid
flowchart TD
    V[Visitor] --> C[Existing perimeter and application controls]
    C --> H[Host router and business handlers]
    H -->|Host handles request| O[Original host response]
    H -->|Continue| G
    subgraph AIZEN[Local package]
        G[Route Guard] -->|Approved match| S[Scenario engine]
        R[Validated local registry] --> G
        F[Bundled synthetic fixtures] --> S
        S <--> M[Bounded session memory]
        S --> D[Prepared synthetic response]
    end
    G -->|Pass| U[Host unmatched handler]
```

Perimeter protection, secure application code, authorization and monitoring remain under host control. Keep host controls in the same order with AIZEN enabled or absent. Do not send a blocked request to the package for a second decision. The package cannot change an existing response or redirect application traffic.

## Architecture decisions

### A1. One installable artifact

Use TypeScript on Node.js, an optional Express adapter, tsup for builds and Vitest for tests. Bundle versioned fixtures as data. No service account, external API, LLM, database, collector, listening management port or network client is required. The evaluation harness is excluded from the distributed artifact.

### A2. Local authority only

Build one immutable registry per trusted scope at startup. The owner approves either exact method/path pairs or a dedicated namespace, verifies host exclusions and selects an installed manifest. Resolve all links and response variants against active resources. Host path ownership always wins. An unknown scope or ambiguous request passes through. A missing reservation starts validation only.

On route changes, disable affected instances before cutover and replace the registry only after revalidation. There is no runtime route discovery guarantee. The [compatibility contract](compatibility-and-conflict-management.md) covers `/api/v1` collisions and the migration of `/internal/project` to the host.

### A3. Finite local behavior

The static prototype returns a fixed fixture. The linked MVP adds consistent navigation and an in-memory visit history. The optional adaptive experiment changes which approved variant is shown using a deterministic state machine. None of the modes generates routes, runs visitor input, inspects business data or identifies attackers.

The service registry filters protected nodes and mandatory dependents before resolving links, manifest dependencies and nested reason keys. Startup prepares rotations and returning variants. A request reads a single view; the [policy](adaptive-policy.md) uses a visited bitset. The offline driver reuses the pure graph generator from the checkout, with independent state and no import from the HTTP layer into the driver or vice versa.

### A4. No persistent visitor history by default

Session state is process-local and disposable. Static mode requires no session. Linked and adaptive modes may use a decoy-only handle under the [session contract](session-state.md). Local diagnostics describe configuration, active counts and bounded capacity counters. No request stream is recorded or transmitted. A separate test harness determines trial outcomes.

### A5. Remove without migration

`disable()` stops new admissions immediately and clears session state. Drain previously admitted work before changing ownership. The host can then remove the adapter and package without migrating tables, uninstalling agents or waiting for a remote acknowledgment.

When explicitly enabled, a per-instance queue defers delivery to a trusted local sink. See [privacy and shutdown](package-api.md). Hosts control stream storage and retention. Disable clears pending events and signals active work; it cannot undo delivery.

## Operating limits

These values are review inputs for the [benchmark](testing-strategy.md). They are not measured performance guarantees. Count every instance in the host's total memory budget.

| Resource | Initial ceiling per instance | Behavior at the limit |
|---|---|---|
| Registered resources | 128 exact GET routes | Reject an oversized manifest before activation. |
| Identifier / canonical path | 64 / 256 ASCII bytes | Reject invalid declarations. Pass ambiguous incoming paths through. |
| Fixture set / prepared response | 1 MiB / 64 KiB UTF-8 | Reject oversize data before activation. Include all variants in the total. |
| Outgoing synthetic links | 8 per response | Reject excessive fan-out; remove unavailable optional links. |
| Sessions | 1,000; 8 KiB encoded state each; 16 recent observations | Expire idle sessions, then evict least recently active. Fall back to a stateless view if allocation fails. |
| Session lifetime | 15 minutes idle; 1 hour absolute | Start fresh when either threshold is reached. |
| Service graph | 32 nodes including root, depth 6, branching 4 | Reject excessive settings; leaves may end earlier. |
| Service admission (linked and adaptive) | 100 matches per rolling second, 64 visits per tracked session | Fixed 429, no links, new cookies or events. Discarding cookies cannot reset instance admission. |
| Service processing | 5 ms cooperative deadline | Fixed 503 on overrun before committing a visit. |
| Adaptive events | 128 pending × 1 KiB, one in flight | Drop newest on overflow. |
| Local diagnostics | One detail per resource, maximum 128, plus fixed counters | Coalesce repeated conditions. No per-request log buffer. |

The first adapter accepts only reviewed, body-free GET interactions. It never installs a global body parser. Do not accept request bodies as scenario data. Declared sizes bound encoded data; JavaScript object overhead, garbage collection, CPU, resident memory and event-loop delay require [measurement](benchmark-results.md). Cooperative deadlines cannot interrupt synchronous work or guarantee CPU or RSS isolation. Use external process or container limits where required.

## Failure behavior

| Condition | Result |
|---|---|
| Invalid manifest, unverified scope or no approvals | Keep host routing intact. Return a local validation status. |
| Conflict affects a subset | Withhold affected resources and required dependents. Disable the full scope if the remaining graph cannot be validated. |
| Host response already started | Leave it alone; never continue or write twice. |
| Failure before the package claims a request | Pass through once if the pipeline remains open. |
| Failure after a confirmed decoy is claimed | Return a small fixed local error if possible; otherwise finish safely without invoking business logic. |
| Cookie absent, wrong replica, restart or eviction | Discard continuity and return a safe first view. |
| No decoy visits or an agent explores both environments | Preserve normal behavior. Include the outcome in the full evaluation. |

Logical module boundaries inside a shared process cannot contain a compromised dependency. Only reviewed code and packaged fixtures are eligible. If a host requires hard process separation or cannot establish safe route ownership, leave AIZEN disabled.
