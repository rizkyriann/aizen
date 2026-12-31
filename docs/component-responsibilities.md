# 03 · Component responsibilities

[PRD](../PRD.md) · [Architecture](system-architecture.md) · [Public API](package-api.md)

**Status:** local alpha. The core and Express adapter are separate exports. Local configuration and diagnostics live in the core. The policy evaluator remains a later experiment.

```text
aizen/
├── src/
│   ├── index.ts
│   ├── express.ts
│   ├── config.ts
│   ├── routing/
│   ├── scenarios/
│   └── sessions/
├── examples/express/
├── tests/
│   └── evaluation/
├── docs/
├── PRD.md
└── package.json
```

## Runtime ownership

| Module | Owns | Boundary |
|---|---|---|
| Core factory | Construct a scoped instance, expose validation, dispatch, status and shutdown. | No global singleton or process hooks. |
| Express adapter | Read existing response state, method, mount and path, delegate once, preserve host semantics. | Framework dependency stays in the adapter entry point. Never consume a body to determine ownership. |
| Configuration | Validate local settings, limits, scope review and installed manifest versions. | Reject unknown settings. No network configuration or credential handling. |
| Route Guard | Decide `handled`, `pass` or `match` before any session work. | Application ownership and ambiguity override decoy eligibility. |
| Resource registry | Compile one owner per exact key; validate references, variants and exclusions. | Scenarios cannot register handlers or expand local permissions. |
| Scenario library | Supply synthetic identities, finite relationships, fixed responses and approved variants. | No application services, host data readers, remote assets or executable visitor input. |
| Session manager | Allocate ephemeral handles, maintain bounded recent state and evict expired entries. | No application authentication identifiers or persistent correlation. |
| Policy evaluator | Optional pure state transitions from ordered synthetic observations. | No I/O, random decision, AI attribution, global scoring or changes to routing. |
| Diagnostics | Expose bounded local reasons and occupancy counters on explicit inspection. | No public HTTP endpoint, visitor timeline or automatic export. |

## Internal handoffs

1. `validate` checks structural constraints. A valid owner review and local reservations determine what may activate.
2. The registry intersects that permission with the selected fixture set. It removes unavailable links and dependencies before exposing an immutable view.
3. The adapter presents only the metadata required by the guard. `handled` stops; `pass` continues the original request once; `match` yields one approved resource.
4. The engine resolves a fixed action from that resource. Stateful modes obtain a local context when safe. Policy selection occurs within the permitted variants of the current resource.
5. The renderer returns prepared content with decoy-only headers. The adapter sends it once. The host owns all other responses.
6. A local disable invalidates the active registry for new requests and clears state. A fresh instance must validate again before serving.

## Build and test boundaries

- Core modules share types and validators within the package. No `src/` import may depend on examples, test instrumentation or the evaluation harness.
- The package entry point must work without Express installed. The Express entry point declares its supported host versions before publication.
- The example demonstrates route ownership, startup diagnostics, normal host traffic and local removal using synthetic data.
- `tests/evaluation/` owns the main test objective, paired trial records and analysis. Production modules never receive trial identities, success labels or agent metadata.
- Inspect the packed artifact for accidental development files, network clients, credentials and unintended runtime dependencies. Publish only the reviewed build, fixture data and necessary package documentation.
