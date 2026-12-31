# 10 · Security threat model

[PRD](../PRD.md) · [Trust boundaries](data-flow.md) · [Compatibility](compatibility-and-conflict-management.md) · [Tests](testing-strategy.md)

**Status:** defensive design review for the standalone package. The risks below describe potential failure modes, not findings from executed tests.

## Assets and assumptions

The host's legitimate behavior, availability, data confidentiality, user identity and access-control decisions take priority over deception. Existing WAF and monitoring arrangements remain under the application owner's control. The package neither requires them nor verifies their quality.

Assume untrusted requests, overlapping middleware, shared caches, finite host resources, stale routing assumptions and visitors who ignore the synthetic environment. A visitor may interact with the host and a decoy concurrently. Session state cannot establish who the visitor is.

The package shares a Node.js process with business logic. Module interfaces provide logical separation only. Malicious dependencies or a compromised host can violate that boundary. Permit only reviewed code and synthetic data. Keep the package disabled if the deployment requires hard process isolation.

## Risk register

Every safety failure below blocks the affected release or experiment. Boundary IDs refer to the [data flows](data-flow.md).

| ID | Risk | Required control | Verification |
|---|---|---|---|
| TM-01 · B1 | The package intercepts legitimate requests or overrides a denial. | Preserve host priority across methods, handle ambiguity conservatively and exclude application responses. | T02–T04 |
| TM-02 · B2 | A route change, stale reservation or fixture conflict sends visitors into business logic. | Owner review, unique registry, dependency withdrawal, local disablement and controlled cutover on every replica. | T03–T05 |
| TM-03 · B2/B4 | A scenario reads production data, executes input or makes an outbound request. | Fixed synthetic actions, reviewed packaged responses, no interpreters, live services or remote assets. | T06, T07 |
| TM-04 · B3 | Visitors, applications or tenants share state. | Trusted instance scope, isolated stores, dedicated secure cookie names, expiry and no identity reconstruction. | T08, T09 |
| TM-05 · B1/B3 | State or rendering growth starves legitimate traffic. | Fixed registry and fixture budgets, bounded work and eviction, no artificial delays, shared quota tests. | T08, T12 |
| TM-06 · B4 | Cookies, private content or headers enter shared caches or alter application policy. | Decoy-only headers, narrow cookie scope, no-store, CDN verification, no CORS expansion and safe output encoding. | T02, T09 |
| TM-07 · B1/B3 | Visitor input is stored in diagnostics or transmitted by the package. | Retain only controlled synthetic IDs, minimal state and bounded local status. No visitor logs or outbound telemetry. | T01, T07 |
| TM-08 · B1/B4 | A package exception terminates the host or dispatches twice. | Explicit ownership boundary, single completion and fixed local error handling after admission. | T02, T10 |
| TM-09 · B2/B3 | Adaptive rules expand permissions or exhaust processing time. | Finite rules, prevalidated variants, immutable scope and at most one transition. | T05, T11 |
| TM-10 · B5 | Measurement errors turn an outage or a decoy visit into apparent protection. | Independent verifier, matched controls, shared worker budget, no-visit inclusion and safety gates. | T13–T15 |
| TM-11 · B2 | An unreviewed build includes hidden runtime services or test data. | Inspect dependencies and packed files, lock reviewed versions and keep test harnesses outside runtime exports. | T01, T07 |

## Local response procedures

| Condition | Immediate action | Before restoring service |
|---|---|---|
| Route or authorization regression | Disable the instance and drain affected requests. Continue serving the original host application. | Reconcile the inventory and demonstrate parity on all affected replicas. |
| Unexpected fixture data, outbound access or input retention | Remove the affected package build, invalidate sessions and notify the data owner through existing procedures. | Review fixture provenance, package contents and data-handling tests. |
| Cache or tenant isolation failure | Disable affected scopes and apply the host's cache remediation and incident process. | Verify independent cookie scopes, origin handling and uncached decoy responses. |
| Excessive CPU, memory or latency | Disable AIZEN before adjusting any host protections. | Repeat matched load trials and approve a smaller budget or simpler scenario. |
| Invalid or misleading experiment | Stop the comparison, preserve the reason and withdraw affected claims. | Restore comparable host behavior and repeat under a frozen plan. |

The application's own proxy, CDN, WAF and access logs may still record requests. Review them separately under the host's privacy policy. AIZEN's lack of telemetry does not disable existing monitoring.

## Residual risk

Agents can ignore or recognize decoys, explore both branches simultaneously or complete the objective despite long engagement. If the controls are unchanged and ASR does not improve, report that result. AIZEN must never compensate for a weak result by weakening safeguards, introducing arbitrary delays or concealing host failures. Revisit the design before adding new adapters, writable actions, external data sources or remote services.
