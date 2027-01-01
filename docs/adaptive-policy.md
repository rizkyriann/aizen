# 08 · Optional adaptive policy

[PRD](../PRD.md) · [API](package-api.md) · [Measurements](benchmark-results.md)

## Public observation

`orchid-v1` retains static and linked behavior. Select `orchid-services-v1` with `linked` for the control or `adaptive` for the experiment. Match seed, reservations, exclusions, graph limits, continuity and traffic. Keep telemetry off for the comparison.

The directory and service manifests are synthetic data. Candidate dependencies point to the next level and carry reasons. After filtering, a prepared rotation starts at each eligible link. Linked always keeps the original order. Adaptive starts at the first unvisited dependency in that original order, wrapping around; when all have been visited it uses the original order. Both modes select the returning view when the current node has already been visited. Neither changes the set of targets.

For replay with a fresh secure session and at least two directory links:

1. Read `/internal` and record the original order.
2. Follow the first link with the same session cookie.
3. Revisit `/internal`. Both modes report `revisited: true`. Only adaptive starts with the former second link.

Without secure continuity every visit stands alone. Each instance admits at most 100 matched requests per rolling second even without cookies. A tracked session allows 64 visits. Denials return 429; processing beyond the cooperative 5 ms budget returns 503. Neither emits a visit. See [limits](system-architecture.md).

The observer derives visits, distinct resources, repeats, traversed edges, maximum level, elapsed time and recent intervals from bounded session state. Three consecutive dependency edges yield `chain_exploration`; three visits to any one resource in the last four observations yield `repetition`. These labels describe navigation only. They never identify a visitor, change authorization or trigger blocking. The optional [local projection](package-api.md) omits sequences, intervals and durations.

The optional [public decoding challenge](package-api.md#public-decoding-challenge)
is a single session-scoped directory field with at most three attempts. It
does not gate links or change their selection. Leave it off for matched comparisons.

## Checkout-only simulation

Run `npm test -- tests/simulation.test.ts` for replay and boundary examples or `npm run bench` after building for interleaved runs. In a local TypeScript test:

```ts
import { createDriver } from "../simulation/driver.js";

const driver = createDriver();
const handle = driver.start("orchid", "trial", 100);
const frame = driver.current(handle);
if (frame.status === "active") driver.submit(handle, frame.challenge.id, "S1");
driver.close(handle);
```

Replay uses generator version, seed, logical key and stage. Runtime handles and challenge IDs are session-specific. The driver creates one current challenge with 1–3 reversible transforms on a synthetic ASCII stage identifier, bounded to 4 KiB per intermediate. It checks the current ID and literal answer, then follows the first dependency or starts a new revision at a leaf. Related edges are context. Wrong, stale and foreign submissions consume attempts. A correct third attempt advances; a third mismatch closes the run.

Each driver accepts 32 concurrent runs of 1–10,000 stages, at most 30,000 submissions per run, 16 recent outcomes, 15 minutes idle and one hour absolute. A cooperative 10 ms step deadline discards incomplete transitions. Closing or exhausting the run removes continuation. The driver has no HTTP adapter, package export, model, evaluator of visitor code or network access. Local completion and public engagement cannot demonstrate reduced attack success.
