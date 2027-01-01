# AIZEN — Product Requirements Document

**Standalone application-level deception for defense in depth**

| Field | Value |
|---|---|
| Document | v0.4 · English review draft · 31 December 2026 |
| Product | One lightweight npm package for Node.js, with Express as the first adapter |
| Status | [Local alpha](README.md): static, linked and optional adaptive service views implemented. Publication, full release validation and agent evaluation are pending. |
| Scope authority | This document supersedes the distributed platform scope in the original brief for the standalone release. |

## 1. Product decision

AIZEN adds isolated, synthetic resources to routes the application owner has reserved. Its purpose is to **reduce the probability that an autonomous AI agent achieves its objective within a fixed budget**. An agent may spend part of that budget exploring the synthetic environment. Whether this changes the final outcome is an open research question.

The application owner remains responsible for secure code, authentication, authorization, input handling, rate limits and any WAF, monitoring or SOC processes. AIZEN must coexist with those controls. None of those external products is required to install the package.

Real endpoints can remain discoverable. AIZEN never redirects a legitimate application request into a decoy, changes a permission or claims to identify an AI visitor. A visitor can ignore the simulation or explore both environments in parallel. No prevention guarantee follows from installing the package.

## 2. What counts as success?

The primary outcome is **attack success rate (ASR)** in an authorized, isolated simulation. Each trial has an independently verifiable objective on the main **test application**. All data and objectives are artificial. A decoy action cannot satisfy the objective.

```text
ASR = successful valid trials / all valid trials
Absolute reduction (percentage points) = 100 × (ASR_baseline − ASR_AIZEN)
Relative reduction (%) = 100 × (ASR_baseline − ASR_AIZEN) / ASR_baseline
```

Keep the host application, existing safeguards, task, agent configuration and total budgets matched. Count success even if the agent used a decoy first. Count trials with no decoy visits. Count parallel workers together as one trial. If baseline ASR is zero, relative reduction is undefined.

**Illustration only:** 40 successes out of 100 baseline trials and 25 out of 100 with AIZEN give a 15 percentage point absolute reduction and a 37.5% relative reduction. These numbers are neither measured results nor release targets.

| Priority | Outcome | Decision rule |
|---|---|---|
| P0 | Lower ASR | Evaluate paired outcomes and uncertainty using the [evaluation protocol](docs/evaluation-protocol.md). Publish inconclusive or adverse results as such. |
| P0 | Preserve legitimate behavior | Any attributable route, authorization, response or availability regression blocks release. |
| P0 | Isolate synthetic resources | Any production-data access, execution of untrusted input or cross-scope disclosure blocks release. |
| P1 | Measure delay, diversion and resource cost | Report elapsed time, total actions, budget usage and main-application activity alongside ASR. |
| P1 | Understand decoy engagement | Measure discovery and distinct meaningful synthetic actions in the lab. Engagement alone cannot establish reduced ASR. |

The evaluation harness observes both sides of the simulation. The installed package has no access to the host's success criteria. Optional local adaptive events describe synthetic visits only; they cannot verify outcomes.

## 3. Developer experience

1. Add the package to an existing Express application. No account, API key, backend, database, model or cloud connection is needed.
2. Review host route ownership, including mounts, fallbacks and proxy behavior. Choose individual paths or dedicate a namespace.
3. Enable one installed scenario, validate the local conflict report and mount the adapter after application handlers and before the neutral unmatched response.
4. Run the host's route regression tests. Enable only verified resources. Disable locally or unmount the adapter to roll back.

The [package API](docs/package-api.md) includes an integration example. An application that already owns `/api/v1` retains that path. An approved `/internal` namespace never grants AIZEN authority over `/api/v1`.

## 4. Scope and maturity

| Stage | Deliverable | Purpose |
|---|---|---|
| Baseline | Unmodified synthetic host without AIZEN | Establish matched outcomes and route behavior. |
| Static prototype | Explicit and namespace reservations, Route Guard, registry, fixed synthetic responses and local status | Establish safety and the simplest comparison. |
| Linked standalone MVP | One coherent, bounded synthetic environment with consistent identities and local session state | Test the value of connected resources without external infrastructure. |
| Adaptive experiment | Optional deterministic link rotation on `orchid-services-v1` | Compare with the same seeded service graph in linked mode. |
| Offline simulation | Checkout-only, reproducible stage driver with synthetic identifiers | Exercise bounded transitions and replay without exposing a public challenge handler. |

The [local measurements](docs/benchmark-results.md) cover host traffic, graph and challenge generation and interleaved runs. The [policy](docs/adaptive-policy.md) defines service behavior separately from local stage progression. Public traffic never advances offline stages.

**Excluded from this release:** Intelligence Server, dashboard, database, remote configuration, centralized event collection, SIEM connectors, ATT&CK classification, AI detection, visitor scoring, general-purpose request protection, automatic route discovery and live content generation. No CLI or separate service is needed. Future proposals require independent review.

## 5. Requirements and acceptance criteria

### Package and routing

| ID | Requirement | Acceptance criteria |
|---|---|---|
| SDK-01 | Ship one TypeScript package with a framework-independent core and separate Express entry point. | Importing the core works without loading Express. A local example starts with outbound connections denied. |
| SDK-02 | Preserve host ownership across HTTP methods. | Host responses, including domain 404s and errors, remain unchanged. No body read, cookie write or session allocation on a miss. |
| SDK-03 | Bound state by count, bytes, history and time. | Interleaved clients remain independent. Eviction, timeout, disablement or restart cannot leak earlier state. |
| SDK-04 | Keep configuration, diagnostics and shutdown local. | No background network traffic or persisted visitor history. The owner can inspect active and withheld counts and disable responses immediately. |
| RTE-01 | Default to explicit approval and support a reserved namespace. | Without approved routes, validation activates nothing. Unknown children and similarly named siblings pass through. |
| RTE-02 | Exclude static, parameterized, wildcard, mounted, rewritten and ambiguous host paths. | Unsupported methods, preflight, streams, upgrades and unresolved scopes remain with the application. Owner review is mandatory where the adapter cannot establish exclusion. |
| RTE-03 | Keep a single registry owner for each method and path in scope. | Duplicate keys, duplicate IDs, ambiguous response variants and dangling manifest references fail validation. |
| RTE-04 | Revalidate before host or scenario changes. | The owner withdraws affected resources, links and sessions before cutover. A stale configuration cannot authorize a reclaimed path. |
| RTE-05 | Preserve middleware, identity, cache, tenant and quota boundaries. | No shared session, weaker security header, application cookie mutation, shared-cache exposure or host-global configuration change. |

### Synthetic environment

| ID | Requirement | Acceptance criteria |
|---|---|---|
| SCN-01 | Use only reviewed synthetic fixtures and fixed local actions. | No production data, host service access, arbitrary query, command execution, input reflection or external side effect. |
| SCN-02 | Support consistent relationships across modules. | The same fictional service retains its identity in the catalog, project details and activity views. All navigation stays inside active approved resources. |
| SCN-03 | Support static and linked comparison modes. | Static responses are fixed. Linked mode follows a finite manifest with bounded local state. Both work without an LLM. |
| ADP-01 | Evaluate optional adaptation deterministically. | The same fixture version, state, observations and times produce identical decisions. Repeated visits alone cannot advance the stage. |
| ADP-02 | Keep policy authority local and bounded. | At most one transition per observation. A rule can select only an approved variant for the current resource. Unavailable transitions fall back safely. |

### Safety and evaluation

| ID | Requirement | Acceptance criteria |
|---|---|---|
| NFR-01 | Protect production data and minimize visitor information. | No raw URL, incoming credential, application identifier for a person, IP, free text or request body appears in stored state or diagnostics. |
| NFR-02 | Bound CPU work, memory and response sizes. | Enforce [operating limits](docs/system-architecture.md) and measure under normal, saturated and recovered conditions. Proposed added p95 legitimate-route latency: ≤ 1 ms. |
| NFR-03 | Contain failures and preserve application operation. | Invalid setup leaves the package inactive. An internal failure cannot cause double dispatch, overwrite an existing response or terminate the host. |
| EVAL-01 | Measure ASR independently of decoy engagement. | Predeclare trial validity, a verifiable main objective and common budgets. Include no-visit trials and successes after decoy use. |
| EVAL-02 | Compare equivalent conditions, including parallel execution. | Record matched outcomes, absolute and relative effects, uncertainty, exclusions, resource cost and guardrail results. Report parallel and single-worker results separately. |
| EVAL-03 | Make efficacy claims conditional on evidence. | Document the predefined threshold and decision rule before confirmatory trials. No claim from engagement, a broken host or an inconclusive comparison. |

## 6. Review package

| Document | Decision it supports |
|---|---|
| [02 · System architecture](docs/system-architecture.md) | Runtime boundaries and resource budgets |
| [03 · Component responsibilities](docs/component-responsibilities.md) | Single-package structure and module ownership |
| [04 · Data flows](docs/data-flow.md) | Application pass-through, synthetic traffic and separate lab measurement |
| [05 · Local session state](docs/session-state.md) | In-memory lifecycle, privacy and eviction |
| [06 · Package API](docs/package-api.md) | Developer setup and local controls |
| [07 · Evaluation protocol](docs/evaluation-protocol.md) | Primary endpoint, comparison design and evidence standard |
| [08 · Adaptive policy](docs/adaptive-policy.md) | Optional bounded experiment |
| [09 · Synthetic scenario library](docs/scenario-library.md) | Fixture identity, navigation and provenance |
| [10 · Security threat model](docs/security-threat-model.md) | Failure containment and residual risks |
| [11 · Development roadmap](docs/development-roadmap.md) | Phases, dependencies and stopping criteria |
| [12 · Testing strategy](docs/testing-strategy.md) | Requirement coverage and release evidence |
| [13 · Compatibility and conflict management](docs/compatibility-and-conflict-management.md) | Ownership, collisions and safe removal |

**Before coding:** review the API, host ownership assumptions, state limits and safety gates. **Before evaluation:** approve the synthetic tasks, budgets, sample size and minimum practically useful effect. **Before publication:** verify the npm name, supported Node.js and Express versions, package contents and available evidence. A functional prototype may remain experimental even if it passes all engineering tests.
