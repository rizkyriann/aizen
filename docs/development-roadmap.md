# 11 · Development roadmap

[PRD](../PRD.md) · [Testing strategy](testing-strategy.md) · [Evaluation protocol](evaluation-protocol.md)

**Status:** local alpha. Static and linked implementations are available with automated tests, a local example and a short benchmark. Formal performance, deployment-specific safety review and controlled efficacy trials remain pending. See [verification status](testing-strategy.md).

## Milestones

| Phase | Deliverable | Exit evidence |
|---|---|---|
| 0 · Review | Approved runtime boundary, package API and synthetic trial plan | Recorded owners, safety criteria and unresolved decisions |
| 1 · Static prototype | Express integration, Route Guard, registry and fixed views | Baseline A and static B are comparable; host parity and isolation pass |
| 2 · Linked standalone MVP | Coherent `orchid-v1` environment with bounded local sessions | Linked C passes safety, compatibility, privacy and performance gates |
| 3 · Controlled evaluation | Primary comparison of A and C, with B as a secondary comparison | Matched results, uncertainty, invalid trials, costs and limitations |
| 4 · Optional adaptation | Deterministic local variant selection using the same resources | D versus C results plus replay and safety evidence |
| 5 · Release review | One inspected npm artifact and documented support boundaries | Engineering sign-off and claims limited to measured evidence |

## Phase 0 · Decide before coding

- Application owner: approve route exclusions, trusted tenant boundaries, cookie scope and middleware ordering. Identify any catch-all behavior that prevents safe integration.
- Package maintainer: review the [public API](package-api.md), expected Node.js and Express support, resource ceilings and emergency shutdown.
- Security reviewer: approve fixture provenance, no-egress boundary and [threat controls](security-threat-model.md).
- Evaluation owner: define the main synthetic objective and independent verifier, matching rules, shared budgets and single-worker and parallel-worker cases. Predefine pilot and confirmation procedures separately.

Keep the original security configuration intact. If no safe reservation exists, stop integration for that host.

## Phase 1 · Establish compatibility first

1. Set up the single TypeScript package and an Express example with existing application routes and a neutral fallback. Record the unmodified host behavior.
2. Implement local validation, explicit and namespace permissions, exact resource binding, conflict reporting, safe pass-through and shutdown.
3. Package bounded static views. Verify that passing traffic, denied requests and application errors are unchanged.
4. Establish the independent lab observer and validate outcome counting using synthetic fixtures.

**Exit:** T01–T07, T09–T10 and T12–T13 as applicable to static mode. **Recovery:** unmount the adapter. No data migration or external shutdown is required.

## Phase 2 · Deliver the linked MVP

1. Add the five related [Orchid views](scenario-library.md), consistent synthetic identities and validated optional links.
2. Add bounded session memory, expiration, eviction and safe stateless fallback. No session is required for basic static responses.
3. Exercise partial reservations, route changes, multiple clients, replica switches and removal. Measure packaged size, host overhead and memory recovery.

**Exit:** T01–T10 and T12 pass for all available modes. If linked views interfere with the application, disable the package. Keep a reviewed static build available for laboratory comparison.

## Phase 3 · Test the central hypothesis

Run a separate feasibility pilot. Freeze tasks, sample size, effect threshold, budgets and reporting rules before confirmation. Compare existing safeguards alone with exactly those safeguards plus the linked package. Include static fixtures for context. Keep any agent task execution confined to an authorized synthetic lab.

**Exit:** T13–T15 produce a reproducible report. A favorable safety result and a favorable ASR result are separate decisions:

- **Meaningful reduction:** record the measured effect, uncertainty, tested scope and limitations.
- **Uncertain or negligible effect:** keep the package experimental; make no efficacy claim. Revisit the hypothesis before increasing complexity.
- **Adverse outcome or safety failure:** halt promotion, investigate and repeat the relevant review.

## Phase 4 · Optional experiment

Proceed only with an approved reason to test adaptation. Add deterministic transitions and replay fixtures. Retain exactly the approved route set and fictional facts. Compare D with C, including parallel workers. Run T11 and repeat all applicable safeguards. Keep linked mode as the default unless a new review approves a change.

## Phase 5 · Publication decision

Review npm naming and ownership, package contents, supported versions, offline installation prerequisites, example configuration, limitations, recovery instructions and test evidence. Never label untested work complete. If engineering gates pass without confirmed efficacy, any distribution must be explicitly experimental and make no claim of reduced attack success.

### Outside the roadmap

An Intelligence Server, dashboard, persistent event history, SOC integrations, ATT&CK analytics, AI identification, cloud credentials and built-in WAF functionality are outside the standalone product. They have no milestone or dependency in this plan. Future work starts with a separate scope and privacy review.
