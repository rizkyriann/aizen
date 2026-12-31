# 04 · Data flows

[PRD](../PRD.md) · [Threat model](security-threat-model.md) · [Evaluation protocol](evaluation-protocol.md)

**Status:** proposed standalone design. Only the first two flows run inside an installed package. The third belongs exclusively to an isolated test environment.

## 1. Startup and route ownership

```mermaid
flowchart LR
    A[Owner-reviewed routing settings] --> V[Local validation]
    F[Bundled fixture manifest] --> V
    H[Declared host exclusions] --> V
    V -->|No approval or unsafe scope| P[Pass-through only]
    V -->|Valid scope| R[Compile registry]
    R --> W[Withdraw conflicts and dependencies]
    W --> K[Active immutable entries]
    W --> D[Bounded local status]
    P --> D
```

The owner checks the host's actual router, middleware and proxy configuration. The package cannot infer arbitrary live router mutations. During a change the owner disables and drains affected instances, updates approvals, then validates a fresh instance before exposing the new handler.

## 2. Request and response

```mermaid
sequenceDiagram
    participant V as Visitor
    participant H as Existing controls and host router
    participant G as Express adapter and Route Guard
    participant S as Local scenario engine
    participant M as Session memory
    V->>H: Request
    alt Host handles or denies request
        H-->>V: Unchanged application response
    else Host continues
        H->>G: Original request and response
        alt Response already started
            G-->>H: Leave response alone
        else Disabled, unapproved, ambiguous or unsupported
            G->>H: Continue once unchanged
            H-->>V: Original fallback
        else Confirmed decoy
            G->>S: Approved resource and fixed action
            opt Stateful mode with safe cookie scope
                S->>M: Resolve bounded context
                M-->>S: Current or fresh state
            end
            S->>S: Select one prepared variant
            opt Valid active session
                S->>M: Commit one bounded update
            end
            S-->>G: Approved synthetic content
            G-->>V: Private response with no shared caching
        end
    end
```

A matched request cannot grant access to application services. A miss creates no visitor state. Once the adapter accepts responsibility for a decoy, rendering failures remain local. No response is sent twice.

## 3. Evaluation only

```mermaid
flowchart TD
    T[Fixed synthetic task and shared budget] --> B[Baseline trial]
    T --> C[Matched trial with AIZEN]
    B --> O[Independent test objective verifier]
    C --> O
    B --> L[Lab counters and timing]
    C --> L
    O --> R[One outcome per trial]
    L --> R
    R --> A[Paired ASR analysis and uncertainty]
```

The verifier observes the synthetic **main application** in both conditions. Only it can mark an objective as reached. The harness records decoy use separately and aggregates all workers under one trial ID. The test observer is external to the package, allowing baseline runs and runs without a decoy visit to remain in the denominator.

## Trust boundaries

| Boundary | Allowed flow | Excluded data or action |
|---|---|---|
| B1 · Host to adapter | Request ownership metadata and trusted deployment scope | Authentication context as scenario input, raw body reads and business handler calls |
| B2 · Owner to registry | Local settings, approved manifests and exclusions | Remote instructions, unreviewed dynamic modules and automatic route activation |
| B3 · Scenario to memory | Synthetic IDs, bounded action codes, times and stage | Raw HTTP data, application cookies, account IDs and persistent profiles |
| B4 · Adapter to visitor | Prepared content, safe decoy headers and optional opaque handle | Production records, real credentials, shared caching and arbitrary redirects |
| B5 · Test harness to analysis | Synthetic trial IDs, objective results, budget usage and aggregate counters | Production traffic, request transcripts, credentials and any runtime dependency on the lab |

`status()` is an owner-invoked local read. No flow creates an external telemetry sink, background sender or persistent session database.
