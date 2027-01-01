# AIZEN Dual Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add bounded public observation of Orchid services and an offline, reproducible simulation.

**Architecture:** Compile a seeded catalog into approved exact GET views. Reuse the host guard and session store, isolate optional event delivery, and keep the offline driver in the checkout.

**Tech Stack:** Node.js >=22.12.0, strict TypeScript ESM, tsup, Vitest, optional Express 5.

**Spec:** [Approved dual-mode design](../specs/2026-12-31-aizen-dual-mode-design.md)

## Global Constraints

- Preserve `orchid-v1`, defaults and host responses. No wildcard routing, body parsing, runtime dependencies, production data, external models or publication.
- Public views: 1 MiB aggregate, 64 KiB each, eight links. No public challenge handler.
- At most 1,000 sessions, 8 KiB encoded each, 16 observations, 15 minutes idle, one hour absolute.
- Use injected monotonic clocks for deadline tests. Cooperative limits cannot guarantee process CPU or RSS isolation.
- Adaptive telemetry is opt-in and local only. No SIEM connectors or network transports. No raw request data, agent attribution or execution of visitor input.
- Start with `npm ci`, `npm run typecheck` and `npm test` on a clean feature branch. Record baseline failures separately. Commit only files named for each task.

## Review Focus

1. Protected IDs must disappear from nested service metadata as well as links (T1).
2. Discarding cookies cannot reset instance admission limits (T2).
3. Replaying a stale submission cannot move another session's cursor (T3).
4. A stalled local stream cannot cause unbounded queue growth or block dispatch (T4).
5. Framework URL normalization must never expand the reserved route set (T5).

---

### Task 1: Service catalog and filtered views

**Files:** Create `src/scenarios/services.ts`, `tests/services.test.ts`; modify `src/scenarios/orchid.ts`, `src/routing/registry.ts`.

**Interfaces:** `services(options: GraphOptions): readonly Resource[]` takes `{seed:string,maxNodes:number,depth:number,branching:number}`. Extend `Resource` with optional service data and `View` with optional `{level:number,index:number,targets:readonly number[],variants:readonly string[]}` under `service`. Expose `DecoyDependency` with `resourceId`, `dependencies`, `metadata`, `version` as specified.

- [ ] Write catalog tests using `g = services(opts)`; assert `expect(services(opts)).toEqual(g)`, `expect(g.length).toBeLessThanOrEqual(32)`, `expect(target.level).toBeGreaterThan(source.level)` for each edge. Check branch caps, distinct seeds, shared targets, reasons, schema/migration versions and leaf behavior. For a protected optional service assert `expect(JSON.stringify([...views.values()])).not.toContain(blockedId)`; test required dependency removal separately.
- [ ] Run `npm test -- tests/services.test.ts`; expect missing catalog failure.
- [ ] Implement `services` using role-specific allowed edges and stable seeded selection. Include root `/internal`; use defaults 12/3/3 and ceilings 32/6/4 for nodes/depth/branching. Generate data-only manifests, API docs, schemas and migrations.
- [ ] Extend `compileRegistry` after prerequisite pruning. Project all references through selected IDs; precompute bounded first/returning link rotations, charging every serialized variant to fixture limits. Preserve legacy output.
- [ ] Run `npm test -- tests/services.test.ts tests/core.test.ts`; expect all green.
- [ ] Commit scoped files: `git commit -m "Compile bounded Orchid service views"`.

### Task 2: Admission, isolated visits and observation

**Files:** Modify `src/config.ts`, `src/index.ts`, `src/sessions/store.ts`, `src/express.ts`; create `src/sessions/budget.ts`, `src/detection/behavior.ts`, `tests/adaptive.test.ts`.

**Interfaces:** Consume T1 views. Add `scenario:"orchid-services-v1"` with `graph?:Partial<GraphOptions>`, `behavior:"linked"|"adaptive"`; `dispatch` may additionally return `status?:429|503`. `observe(history:readonly Visit[],view:View,at:number):Observation` returns bounded counts, intervals, levels and labels for T4. `Visit` records view index, edge traversal and time.

- [ ] Test `expect(dispatch("/missing")).toBeUndefined()`, `expect(visit65.status).toBe(429)`, `expect(cookieFreeVisit101.status).toBe(429)` within one second. Assert reset at one second, unmodified host routes, session independence, ambiguous cookies, expiry, LRU, disable, invalid pairs, no partial writes after a simulated 5 ms overrun and a 503 response. Compare identical linked/adaptive targets, adaptive order changes, and fixed linked order.
- [ ] Run `npm test -- tests/adaptive.test.ts`; expect unsupported scenario failure.
- [ ] Validate plain options, seed 1–64 ASCII identifier bytes (default `orchid`), graph integers and scenario combinations. Select catalog at initialization and expose actual manifest in status. Keep invalid config disabled.
- [ ] Implement `admit(now:number):boolean` on a per-instance rolling window of 100 timestamps after match. Limit tracked visits to 64 per lifetime. Bound expiry pruning per visit, check the requested handle directly, preserve existing TTL/LRU. Admit stateless visits under the instance cap. Apply these safeguards to both service profiles.
- [ ] Stage changes before committing within the 5 ms deadline. Track a 32-bit visited set, maximum level, duration and 16 recent visits; select an unvisited dependency first when possible. Label three consecutive edges and three matching nodes in four visits. Assert both labels, intervals, distinct counts and encoded state size. Forward optional status in Express with fixed link-free errors and no new cookies.
- [ ] Run `npm test -- tests/adaptive.test.ts tests/session.test.ts tests/express.test.ts tests/core.test.ts`; expect all green.
- [ ] Commit scoped files: `git commit -m "Bound service sessions and classify visits"`.

### Task 3: Offline simulation and replay

**Files:** Create `simulation/challenges.ts`, `simulation/driver.ts`, `simulation/run.ts`, `tests/simulation.test.ts`; include `simulation` in `tsconfig.json`. Use existing tsup for a temporary local runner build outside `dist`.

**Interfaces:** Consume T1 catalog. `createDriver(now?:()=>number)` returns `start(seed:string,key:string,stages:number):string`, `current(handle:string):Frame`, `submit(handle:string,id:string,answer:string):Frame`, `close(handle:string):void`. `Frame` is a discriminated union of active resource/clue/challenge and closed reason. Internal `challenge(seed:string,key:string,stage:number):DecodingChallenge` is available only to local tests and validator.

- [ ] Test all transform vectors and combinations, `expect(frame.challenge).not.toHaveProperty("expectedResult")`, deterministic projections and unique runtime handles. Assert stale or foreign IDs consume only the submitting session's attempt; third failure closes, third correct advances. Exercise 100, 1,000 and 10,000 stages with `expect(history.length).toBeLessThanOrEqual(16)` and `expect(generatedAtStart).toBe(1)`. Reject stage count 10,001 and concurrent session 33.
- [ ] Run `npm test -- tests/simulation.test.ts`; expect missing driver failure.
- [ ] Implement the eleven specified transforms as local synthetic fixtures, 1–3 per recipe, no adjacent identical recipes, stage-specific sources and 4 KiB intermediate cap. Match bounded literal answers only. Bind projected IDs to runtime handles, keeping deterministic replay data separate.
- [ ] Implement one transition per call with deterministic dependency selection and revision rollover, private expected results, 10 ms cooperative deadline, TTL, 30,000 submissions maximum, no next pointer when closed. Keep only current context, counters, recent history and in-memory observations. Test expired/closed handles and timeout rollback with injected clocks.
- [ ] Provide a finite local sample in `simulation/run.ts` without network or server imports. Run `npm test -- tests/simulation.test.ts` and `npm run typecheck`; expect success.
- [ ] Commit scoped files: `git commit -m "Add checkout-only synthetic replay tests and driver"`.

### Task 4: Optional local JSON logging and callbacks

**Files:** Create `src/telemetry.ts`, `src/telemetry/queue.ts`, `tests/telemetry.test.ts`; modify `src/config.ts`, `src/index.ts`, `package.json`, `tests/package-smoke.mjs`.

**Interfaces:** Consume T2 observations. `type Sink = (event:Readonly<SecurityEvent>,signal:AbortSignal)=>void|Promise<void>`; accept `telemetry?:{sink:Sink}` only on adaptive instances. Export `jsonLogger(stream:Writable):Sink` from `aizen/telemetry` for local streams.

- [ ] Test `expect(sink).not.toHaveBeenCalled()` before dispatch returns; after deferred delivery verify JSON lines, independent correlation IDs, redaction, opt-in validation and `expect(maxInFlight).toBe(1)`. Simulate stalled streams, rejected writes, overflow and disable with networking disabled; assert no retries or raw cookie exposure.
- [ ] Run `npm test -- tests/telemetry.test.ts`; expect missing module failure.
- [ ] Project only approved fields, cap each at 1 KiB, enqueue up to 128, drop newest on overflow. Expose aggregate drops via status. Defer via `setImmediate`, await one sink at a time, catch failures and clear/abort on disable. Skip denied requests.
- [ ] Respect local stream backpressure. Clean up drain/error listeners on cancellation without closing the host stream.
- [ ] Add telemetry build/export, retain exact tarball allowlist and test import from clean consumer. Assert `await assert.rejects(import("aizen/simulation"))` in consumer and check bundle contents for simulation code.
- [ ] Run `npm test -- tests/telemetry.test.ts`, `npm run build`, `npm run test:pack`; expect success.
- [ ] Commit scoped files: `git commit -m "Deliver opt-in bounded security events"`.

### Task 5: Host integrations, measurements and documentation

**Files:** Modify `examples/express/app.mjs`, `examples/express/server.mjs`, `tests/benchmark.mjs`, `package.json`, `README.md`, `PRD.md`, `docs/{package-api,system-architecture,adaptive-policy,testing-strategy}.md`; create `examples/fastify/routes.mjs`, `examples/next/route.mjs`, `tests/integrations.test.ts`, `tests/simulation-benchmark.ts`, `docs/benchmark-results.md`.

**Interfaces:** Consume T2 dispatch and T4 sinks. Expose `registerRoutes(app,instance)` for Fastify and owner-mounted Node `GET(request)` for Next.js. Keep framework packages out of runtime dependencies.

- [ ] Add handler contract tests: `expect(miss).toBeUndefined()` for ambiguous raw paths and host-owned URLs; verify GET-only ownership, body/upgrade rejection, correct JSON headers, 429/503 propagation and host fallback. Test examples with stubs and smoke-test actual frameworks in temporary consumers when available.
- [ ] Run `npm test -- tests/integrations.test.ts`; expect missing examples failure.
- [ ] Implement exact approved routes, document canonical-path enforcement before Next.js normalization, and preserve Express defaults. Add explicit service-linked and adaptive example modes with telemetry off.
- [ ] Extend `npm run bench` with matched service paths, seed and traffic; separate admitted and rejected requests. Report host latency, graph/challenge median and p95, CPU, heap/RSS, concurrent session throughput, warmup, counts and runtime versions. Compile offline benchmark outside `dist`.
- [ ] Run `npm run typecheck`, `npm test`, `npm run build`, `npm run test:pack`, `npm run bench` in order. Require zero failures, verify response counts and record actual observations without SLA or efficacy claims.
- [ ] Update listed docs with measured results, setup, limits, telemetry privacy, simulation isolation, rollback and smoke-test limitations. Verify `git diff --check` produces no errors.
- [ ] Commit scoped files: `git commit -m "Exercise host integrations and document dual-mode evidence"`.
