# 12 · Testing strategy

[PRD](../PRD.md) · [Threat model](security-threat-model.md) · [Evaluation protocol](evaluation-protocol.md)

**Status:** alpha verification for PRD v0.4. The matrix maps 20 requirements to 15 test groups. It describes acceptance goals; the presence of a row is not a passing verdict.

## Verification status

- `tests/core.test.ts`, `tests/express.test.ts` and `tests/session.test.ts` cover local configuration, fixture relationships, pass-through, response handling, bounded state, cookie scope and shutdown. The HTTPS continuity test simulates a trusted loopback proxy.
- `tests/package-smoke.mjs` checks the packed contents, resolves all three exports in a temporary consumer and excludes simulation. `tests/benchmark.mjs` compares baseline, service-linked and adaptive loopback traffic. `tests/simulation-benchmark.ts` measures offline work separately. See [results and limitations](benchmark-results.md).
- `tests/integrations.test.ts` checks literal targets, framing, host fallback, JSON headers and denial status using framework stubs and source imports. `tests/simulation.test.ts` exercises replay, same-stage foreign IDs, deadlines and up to 10,000 stages. `tests/telemetry.test.ts` covers local redaction, queue limits, drain/resume, cancellation and errors with socket connections denied.
- `tests/evaluation/observer.test.ts` checks budget handling and paired arithmetic with fictional outcomes. It does not evaluate an AI agent.
- **Pending:** full T12 reference profile, deployment-specific proxy/CDN, multitenant and quota checks, live cutover across replicas, formal isolation review and actual T13–T15 experiments. A smoke benchmark cannot establish the proposed latency target.

## Environments

| Layer | Proposed setup | Evidence |
|---|---|---|
| Unit | Vitest, fixed synthetic manifests, injected times and bounded stores | Validation, expiration, state transitions and deterministic replay |
| Integration | Express fixture with static, dynamic, mounted, authenticated, fallback and error paths | Response parity and middleware behavior |
| Isolation | Synthetic tenants, private cookie jars, controlled cache and probes for forbidden I/O | No host-data access, cross-scope state, secrets in diagnostics or unexpected egress |
| Packaging | Build and inspect the artifact in a clean Node.js consumer | Core loads without Express; example uses the adapter; no test harness in the runtime |
| Performance | Repeatable traffic trace, resource instrumentation and controlled host limits | Latency, CPU, memory, event-loop delay and recovery |
| Evaluation | Isolated task simulator with an independent verifier and external lab counters | Matched ASR, confidence interval, safety checks and transparent limitations |

Exercise only owned synthetic fixtures. Do not collect production requests or reuse real application data. Network services are unnecessary for the package. Allow only local test traffic in integration fixtures.

## Requirement traceability

| Test | PRD IDs | Exercise | Expected result |
|---|---|---|---|
| T01 · Artifact | SDK-01, SDK-04 | Inspect packed files and imports. Load core without Express, then run the adapter with outbound calls denied. | No external dependency on a service, key, storage system, collector or model. No global modifications or lab code in the artifact. |
| T02 · Host parity | SDK-02, RTE-02, RTE-05, NFR-03 | Compare the host alone, with a disabled adapter and with active decoys. Run the route matrix below. | Same host status, body, relevant headers, security decisions and middleware order. No body consumption or duplicate continuation on a miss. |
| T03 · Approval | RTE-01, RTE-02, SDK-04 | Omit approval, omit ownership review, set only `enabled`, test explicit pairs and a full namespace. | Unapproved instances serve zero resources. The [API examples](package-api.md) yield 2 and 5 active entries respectively when enabled and reviewed. |
| T04 · Migration | RTE-04, SDK-04 | Disable affected instances, drain work on all replicas, revalidate exclusions and deploy the replacement before handing the path to the host. | Withdraw affected links and state before cutover. Stale work cannot restore them. Original routing survives removal. |
| T05 · Registry | RTE-03, RTE-04, SCN-02 | Exercise duplicate IDs and keys, ambiguous variants, invalid references, partial reservations and missing dependencies. | Invalid manifests stay inactive. Optional links disappear, required dependents are withheld and independent entries remain safe. |
| T06 · Fixtures | SCN-01, SCN-02, SCN-03, NFR-02 | Inspect all synthetic views in static and linked modes. Check object identity, links, response sizes and unknown resources. | Only consistent approved content is emitted. No live redirects, execution, production access or automatic requests. |
| T07 · Privacy | SCN-01, NFR-01, SDK-04 | Place unique inert markers in test headers, query values, application cookies and bodies. Inspect status, state, rendered content and error paths. | No marker reaches retained state, diagnostics, output or external services. Only opt-in allowlisted local events. |
| T08 · Session limits | SDK-03, NFR-02 | Interleave sessions, expire by idle and absolute time, exceed each capacity, reject cookies, restart and switch replicas. | No state crosses contexts. Exact boundaries expire correctly. Storage remains bounded; stateless fallback works. |
| T09 · Scope | SDK-03, RTE-05, NFR-01 | Test two trusted tenant contexts, independent hosts, unknown scope, CDN behavior, application cookies and shared quota fixtures. | Separate stores and handles. No shared decoy caching, identity changes, CORS expansion or application quota starvation. |
| T10 · Failure containment | SDK-02, NFR-03 | Inject controlled internal errors before admission, during rendering and after headers start. Disable during active work. | No crash, second response or replay of a claimed request. Subsequent host traffic works. |
| T11 · Optional policy | ADP-01, ADP-02, RTE-03 | Replay the [reference sequence](adaptive-policy.md) and counterexamples under repeatable time and state. | Deterministic link order with unchanged targets, no public stage progression. Legacy Orchid rejects adaptive mode. |
| T12 · Performance | NFR-02, RTE-05 | Compare identical normal, saturated and recovered workloads. Check all byte and count ceilings. | Measured overhead within agreed budgets, no attributable host failures, bounded state and stable recovery. |
| T13 · Outcome verifier | EVAL-01, EVAL-02 | Feed known synthetic outcomes to the independent verifier, including prior decoy use, no visits, voluntary stops and parallel workers. | One outcome per trial; any worker reaching the main objective counts. Decoy completion alone never counts. |
| T14 · Comparison integrity | EVAL-01, EVAL-02, EVAL-03 | Audit matched starting points, budgets, resets, randomization, trial validity, missing pairs and host probes. | No altered host safeguard or selective removal of trials. A broken host stops the comparison. Separate seeded visits from primary outcomes and report worker strata independently. |
| T15 · Reporting | EVAL-02, EVAL-03 | Check known counts, zero baseline, ties, adverse differences, uncertainty, incomplete runs and high engagement with unchanged ASR. | Correct absolute and relative values with denominators. No unsupported improvement claim. |

## Route matrix for T02

Run the [routing contract](compatibility-and-conflict-management.md) with explicit and namespace permissions where applicable.

| Host fixture | Input | Expected owner |
|---|---|---|
| Exact `GET /api/v1` | Same path and method | Host |
| Exact `POST /api/v1` | `GET /api/v1` | Host method or fallback response; path protected across methods |
| Exact parent only | Approved synthetic child in a dedicated test manifest | Decoy only after verified exclusion from host handlers |
| Dynamic `/api/v1/:id`, nested router, static files, SPA fallback | Overlapping literal path | Host, even when a handler calls `next()` |
| Dedicated `/internal` | `/internal-tools` or unregistered descendant | Host fallback |
| Proxy rewrite or ambiguous normalization | Case, slash, encoding or mount variation | Host, with original request intact |
| Unsupported protocol or method | `HEAD`, `OPTIONS`, preflight, method override, upgrade, SSE | Host |
| Application denial, domain error or started response | `401`, `403`, `404`, `405`, `429`, `500`, partial response | Preserve host response exactly once |

Inspect decoys for `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`. Verify original headers and sitemap on legitimate traffic. Include a real host request after each invalid configuration case to verify availability.

## Boundary and performance protocol

1. Test every configured ceiling one below, exactly at and one above its limit. Include multibyte fixture text for byte limits, exact clock boundaries and loss of session continuity.
2. Record hardware, Node.js and Express versions, package revision, active resource count, traffic mix and host CPU/memory budgets. Include both the five-view fixture and a maximum-size synthetic registry.
3. Proposed starting profile: 50 concurrent clients, two-minute warm-up, five paired ten-minute trials with alternating order. Compare legitimate-only traffic first, then identical offered traffic with 5% reserved paths. Record achieved throughput separately.
4. For each pair calculate added p95 on legitimate requests as integrated p95 minus baseline p95. Proposed target ≤ 1 ms. Report p99, errors, heap, resident memory, CPU, garbage collection and event-loop delay. Do not infer heap bounds solely from serialized sizes.
5. Repeat at capacity and after draining. Verify that emergency shutdown stops new state allocation and memory stabilizes. Never count service degradation as diversion.

## Outcome calculation fixtures

These are arithmetic checks for the lab report, not agent results. Equal-weight matched samples are assumed.

| Baseline | Linked | Expected absolute reduction | Expected relative reduction |
|---|---|---|---|
| 40/100 | 25/100 | 15 percentage points | 37.5% |
| 0/20 | 0/20 | 0 percentage points | Undefined |
| 5/20 | 5/20 | 0 percentage points | 0% |
| 4/20 | 6/20 | −10 percentage points | −50% |

Marginal totals alone cannot supply paired uncertainty. Verify interval calculations using the underlying matched trial outcomes. Preserve task clusters when resampling. Apply the [predeclared decision rule](evaluation-protocol.md) even when secondary engagement measures increase.

## Evidence and sign-off

Record the package and fixture revisions, test ID, environment, expected and actual results, failures and reviewer. Mark unavailable tests **not run**. Require safety, isolation, compatibility and removal evidence before distribution. Require independent controlled results before any ASR-reduction claim. An experimental feature cannot be promoted on engagement alone.
