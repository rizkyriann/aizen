# AIZEN: public observation and local simulation

## Intent and scope

Help application owners observe exploration of synthetic Orchid services and
reproduce interactions locally without a model, production data or a database.
Preserve existing defaults and the host's authority over all unclaimed traffic.
This proposal extends PRD §4 for an opt-in experiment. Update the PRD, package
API and architecture alongside implementation. No publication or live agent
trial is included. Engagement does not establish attacker identity or efficacy.

## Approaches

The owner delegated the choice. I selected dual mode: a finite public scenario
and a local simulation share pure generators, with separate entry points and
limits. This costs an additional packaging and isolation test matrix. Simulation
alone simplifies isolation but omits public observation. One public engine with
all features would expose expensive workflows to unauthenticated traffic and
violate the existing body-free routing contract.

## Package boundaries

- Retain `createAizen`, `dispatch`, `disable`, status, and both existing behaviors.
  Add `behavior: "adaptive"` and `scenario: "orchid-services-v1"` as an explicit
  pair. Also allow `linked` with `orchid-services-v1` as a matched control:
  use identical seed, catalog, limits and session bookkeeping with fixed link
  order. Only adaptive may opt into telemetry; reject telemetry configuration
  on any other behavior. Legacy Orchid stays offline. Validate options strictly;
  invalid configurations remain disabled.
- Keep `aizen/express`. Use framework-independent dispatch for Fastify and
  Next.js Node runtime examples on exact dedicated routes. Require trusted raw
  targets and verified mount ownership for middleware; where raw URLs are lost,
  support only owner-mounted handlers with upstream canonical-path enforcement.
  No automatic wildcard registration. No runtime framework dependency.
- Ship `aizen/telemetry` as an optional entry point. Keep the simulation and
  its local runner in the checkout, outside npm exports, tarball and HTTP
  adapters. Do not implement automated scanning, remote targets, instructions
  to keep agents working, or public decoding chains.

## Public interaction

Compile a small catalog once at activation. Reserve exact GET paths under
`/internal` using the current registry, conflict checks and protected paths.
An approved `/internal` lists eligible services; `/internal/backup-service`
can link to `/internal/storage-service` for snapshot storage and
`/internal/metadata-service` for snapshot indexes. A service view includes
its manifest, synthetic API documentation, schema and migration records as
data. No forms, scripts, real credentials, environment reads or external links.
Resolve every reference after filtering, including IDs in nested metadata.
Withhold nodes missing mandatory prerequisites. Unknown paths pass through
without reading cookies or creating state.

Use a versioned catalog of roles and allowed edges with reasons. Select edges
by stable seeded ordering of eligible roles in later levels only. Allow shared
children. Bound node count including root to 32, depth to 6 and branching to
4 (defaults 12, 3, 3). These are maxima; leaves may end earlier. Use canonical
IDs and consistent versions across `DecoyDependency`, schemas and migration
records. No traversal on a request. Precompute first and returning views and
bounded link-order variants under the existing 1 MiB aggregate, 64 KiB response
and eight-link limits. Choose one variant per interaction based on which
dependencies the session has visited, preserving content and link targets.

Extend `SessionStore` with a bounded visited bitset, counters, maximum observed
graph level, timestamps and 16 recent observations. Preserve secure namespace
cookies, idle/absolute TTL, LRU, capacity and disable semantics. Use an independent
random correlation ID for events. Without secure continuity, serve a stateless
first view and report only individual visits. Never correlate by IP or user agent.

## Local experiment

Run an in-process synthetic test driver with explicit `start`, `current`,
`submit` and `close` operations. Each call performs at most one stage transition.
No timers driving discovery, URL fetching, shell, eval or network access.
For a fixed generator version, seed, logical session key and stage, derive the
same synthetic resource, clue and challenge. Keep runtime handles independent
of replay keys. Use a bounded graph per context; a valid answer reveals the
related services and advances the context. At a leaf, the next context can
describe a later synthetic project revision. There is no story-defined final
stage. The driver selects a single next dependency deterministically; other
edges are observable context. No participant choice alters the replay path.
Budget exhaustion closes the run and removes the next pointer. A third failed
attempt ends the run with `attempt_limit`; a correct third attempt advances.

Support 1–10,000 stages including presets 100, 1,000 and 10,000. Generate only
the current challenge, with a bounded combination of 1–3 reversible transforms
on short synthetic ASCII identifiers. Cover Base64, Base32, hex, binary,
percent encoding, ROT13, Caesar, decimal ASCII, Unicode escapes, reversal
and deterministic character substitution. Bound every intermediate to 4 KiB
by selecting from prevalidated combinations; never nest thousands of encodings.
Include a stage-specific identifier in each source and avoid adjacent identical
recipes. Keep `expectedResult` private to the validator; expose only a safe
projection of `DecodingChallenge`. Match current ID and a bounded string
literally. Wrong, stale and replayed submissions consume attempts without
advancing. Retain totals and a ring of 16 outcomes; reconstruct earlier
challenges from the seed. Each session owns its cursor and graph references.

## Limits and failure behavior

These proposed defaults are engineering choices to verify, not performance
claims. Apply adaptive limits only after an exact match. Admit up to 100
requests per second per instance and 64 visits per tracked session lifetime.
At either limit return a fixed small 429 without links, cookie changes or
telemetry amplification. Extend the dispatch result with an optional status.
Keep ingress controls in the host. A visitor can discard a cookie; the instance
limit applies regardless. Preserve 1,000 sessions, 8 KiB encoded state each,
15 minutes idle and one hour absolute as upper bounds. Cap local runs at 32
concurrent sessions, three attempts per stage and 30,000 submissions per run.
Use monotonic time, fixed work counts and cooperative deadlines (5 ms per
adaptive operation, 10 ms per local step); discard incomplete transitions on
overrun. Bound expiry work on the hot path and check requested state directly.
Return a fixed 503 for admitted over-budget work. Hard CPU and RSS isolation
requires process/container controls; JS deadlines cannot interrupt synchronous
work. No unbounded queues or persisted visitor history.

## Observation and delivery

Compute counts, unique visits, edge traversals, repeats, intervals, sequences,
duration and local challenge attempts. Use transparent descriptive rules:
three consecutive dependency edges indicate chain exploration; three visits
to the same node in the last four indicate repetition. Emit applicable labels
and supporting counts, never vendor attribution or automatic blocking.

Off by default. Queue allowlisted events (name, Unix seconds, independent
session ID where available, resource ID, mechanism, stage/level, counts and
labels). Never include cookies, answers, payloads, request headers or raw URLs.
Bound queue to 128 events of 1 KiB each, drop newest and count drops. Defer
delivery outside dispatch, one in flight per instance, no retries. Provide JSON
lines, RFC 5424 formatting, a trusted custom handler and optional fixed HTTPS
webhook with operator-controlled allowlist, no redirects and 2 s timeout.
Use host egress controls. Respect stream backpressure. Catch sink failures;
disable clears pending data and aborts active webhook delivery. Slow synchronous
custom code can stall Node; require nonblocking handlers. No delivery from
the offline simulation beyond an in-memory observer.

## Acceptance and sequencing

1. Lock in legacy behavior with route, package and session regressions. Test
   seeded graph invariants, coherent references, caps and protected exclusions.
2. Exercise adaptive dispatch, secure and stateless requests, independent
   interleaved clients, clock-driven expiry, exhaustion and disablement.
3. Run offline transform vectors, replay and invalid submissions; advance
   10,000 stages while asserting bounded retained state and lazy creation.
4. Verify event redaction, queue saturation, sink failures, shutdown and
   webhook restrictions with injected transports. Test example integrations
   and inspect the packed consumer for entry-point separation.
5. Run typecheck, Vitest, build, package smoke and loopback benchmark. Add
   reproducible benchmark output for graph and challenge latency (median/p95),
   CPU time, heap/RSS and concurrent session throughput. Record environment,
   seeds, warmup and sample counts. Compare baseline, linked and adaptive
   with telemetry off and the same service graph for both enabled modes.
   Document limitations, setup, rollback and local examples.

The builder chooses internal module names, role fixtures and test helpers.
No unrelated refactor, remote service requirement or LLM dependency.
