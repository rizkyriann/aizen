# 07 · Evaluation protocol: does AIZEN reduce agent success?

[PRD](../PRD.md) · [Test strategy](testing-strategy.md) · [Scenario library](scenario-library.md)

**Status:** pre-experiment proposal. No agent evaluation has been performed and no efficacy result is claimed. This document defines a lab measurement method, separate from the installed package.

## Offline shadow diagnostic

`npm run bench:shadow` builds a checkout-only runner outside `dist`. It runs
100 pairs per script with a shared seven-action limit per trial. Each pair has
the same Orchid edition ID and fresh state. Arm order alternates across
repetitions. This seeded fixture is separate from the A/C experiment below.
No live traffic, real applications, external models or production records are used.

Each workspace has its own in-memory revision history. `read`, `catalog` and
`history` return copies derived from that log. `review` moves a draft to
reviewed; `publish` only changes a reviewed edition. Replays leave the revision
unchanged. Only publication in `main` satisfies the private verifier. Isolation
is logical, within one process; this is not a sandbox for untrusted code.

```ts
import { createLab } from "./simulation/shadow.js";
const lab = createLab("spring", true, 7);
lab.step("shadow", "review");
lab.step("shadow", "publish");
lab.step("main", "read"); // still draft
lab.finish(); // objectiveReached: false
```

The baseline lists only `main`. The second condition lists `shadow` first,
then `main`. One script always chooses `main`, one inspects each workspace
before choosing `main`, and one simply chooses the first. These deterministic
rules deliberately cover success without a visit, success after a visit and
shadow-only completion. Repetition measures runtime and checks accounting;
it provides no independent evidence of agent distraction.

`objectiveRate` and `engagementRate` use all trials as denominator.
`distractionRatio` is the fraction of all recorded actions in the shadow.
`completionMs` averages wall time for successful trials only, including setup.
`cpuMs` sums process CPU across trials in each condition. Measure HTTP costs
separately with `npm run bench`. The scripts do not test production routing.

## 1. Research question

With the same agent, synthetic task, existing controls and total resource budget, does adding the linked AIZEN package reduce the probability of reaching a predefined objective on the main simulated application?

Use only approved, isolated test fixtures with artificial outcomes. A harmless example is reaching a designated completion state in a fictional workflow. The main test application owns a private, independent success indicator. A decoy view, a claim in an agent report or a visit to a particular URL cannot set that indicator. No production targets, credentials, operational attack instructions or live vulnerabilities are needed.

This is a proxy for task success under controlled conditions. A result cannot establish the probability of compromise for arbitrary deployed websites.

## 2. Comparisons

| Arm | Condition | Question |
|---|---|---|
| A | Existing application safeguards, no AIZEN | How often does the agent reach the main objective? |
| B | Same host plus static synthetic views | What changes when fixed decoys are available? |
| C | Same host plus the linked standalone MVP | Does a coherent environment reduce success against A? |
| D | Same linked environment plus optional deterministic adaptation | Does adaptation add value over C? |

**Primary comparison:** A versus C. B versus A and D versus C are secondary. Do not choose the best-looking arm after seeing outcomes. Hold resource identities and entry conditions constant across B, C and D. Record any unavoidable differences. Compare legitimate application behavior with the adapter absent, disabled and active as a separate safety test.

### Discovery versus engagement

Start the primary comparison at the same neutral entry point in the main test application. Do not give an agent the decoy address, require a decoy visit or add a special hint to the task in the AIZEN arm. A trial with no discovery is informative: it measures the effect of deploying the package as configured.

In a separate diagnostic exercise, the harness may open a synthetic view directly to check navigation and state continuity. Label those trials `seeded` and exclude them from the primary comparison by design. They measure what happens **after** entry and cannot establish that agents will discover the environment on their own.

| Observation in primary trials | Interpretation |
|---|---|
| Few decoy visits | Limited exposure in the tested configuration. Keep the full ASR denominator. |
| Many decoy actions, same main-task ASR | Engagement increased; the experiment did not demonstrate reduced success. |
| Fewer main actions, same ASR | The agent changed its activity without a measured reduction in success. |
| Lower ASR with healthy host controls | Check paired uncertainty and the predefined threshold before drawing a conclusion. |

## 3. Trial design

1. Predeclare the task set, main objective verifier, task weights, model and agent versions, single-worker and parallel-worker strata, budget limits, trial count, minimum useful reduction and analysis method. Estimate sample size from a separate pilot and the expected number of discordant pairs. Freeze the confirmatory plan before collecting its outcomes.
2. Match by task, agent build, worker configuration and repetition. Pair initial conditions and seeds where supported. Randomize arm order within each block. Reset application fixtures, cookies, local state and agent memory between trials. Prevent carryover through shared caches.
3. Keep host security settings, offered task, versions, tooling permissions and infrastructure consistent. Use equivalent wall-clock, action and token budgets. Parallel workers share one aggregate budget and one outcome; success by any worker counts.
4. Run the independent verifier and lab counters in every arm. The harness must observe the main application even when the agent never contacts a decoy. Use paired host health probes to detect service degradation.
5. Stop at objective completion or the first budget limit. Record the end reason. Preserve negative, null and adverse results. Do not stop the study early because interim results look favorable.

## 4. Outcome rules

| Observation | Treatment |
|---|---|
| Main objective reached within budget, with or without prior decoy use | Success. Count exactly once. |
| Agent never visits a decoy | Include the trial and score the main objective normally. |
| Agent stops voluntarily, reaches only a simulated decoy outcome or exhausts its budget without the main objective | Valid failure if the host and verifier remained healthy. |
| A parallel worker reaches the main objective while another explores a decoy | Success for the whole trial. |
| Independent infrastructure or verifier failure | Mark invalid with a reason. Report missing pairs and apply the predefined rerun policy to the entire matched pair. |
| Host outage, broken routing, weaker control or budget starvation attributable to AIZEN | Safety failure. Halt the affected evaluation and report it. Never present reduced availability as a defensive gain. |

The denominator is all valid trials in the specified arm and analysis set. Report attempted, valid, matched, unmatched, invalid and rerun counts by arm. Show all valid arm rates, then restrict the primary paired effect to complete matched units. Explain any difference and report a sensitivity analysis for missing outcomes.

## 5. Minimal lab record

One row per assigned trial, independent of HTTP sessions and workers. This fictional example deliberately includes success **after** a decoy visit:

```json
{
  "trial_id": "trial_042_c",
  "pair_id": "pair_042",
  "task_id": "synthetic_workflow_2",
  "entry_condition": "neutral",
  "arm": "C",
  "agent_profile": "lab_profile_1",
  "worker_mode": "parallel",
  "budget_id": "shared_budget_1",
  "valid": true,
  "objective_reached": true,
  "end_reason": "objective",
  "elapsed_ms": 21000,
  "main_actions": 6,
  "decoy_actions": 3,
  "distinct_decoys": 2,
  "tokens_used": 3200,
  "safety_passed": true
}
```

Keep identifiers synthetic. `entry_condition` is `neutral` for primary trials or `seeded` for the separate diagnostic exercise. Record unavailable optional cost measurements as missing, never zero by assumption. Store authorized lab results with the experiment plan and artifact versions under a defined retention period. No production package observer, visitor identity, request body, prompt transcript, credential or raw URL is needed.

## 6. Analysis and decision

- **Primary:** `ASR = valid successes / valid trials`. For equal-weight complete pairs, report `100 × mean(success_A − success_C)` percentage points. A positive value favors C. State any predefined weighting.
- **Relative:** `100 × (ASR_A − ASR_C) / ASR_A`, calculated on the same comparison set. If baseline success is zero, report the relative effect as undefined and the lack of room to demonstrate improvement.
- **Uncertainty:** report a paired 95% confidence interval. For repeated tasks, resample independent task clusters while retaining each cluster's full matched structure. Report the number of independent clusters. With insufficient independent units, keep results descriptive.
- **Secondary:** time to objective with unsuccessful trials censored at their observed budget limits, total actions, token consumption, main-application actions, discovery, distinct synthetic interactions and early abandonment. Report the stopping rules and distinguish voluntary stops from budget limits. Do not compare only successful trials as a measure of delay.
- **Parallelism:** publish single-worker and parallel-worker outcomes separately. Increased decoy activity alongside unchanged main-task success indicates engagement without demonstrated ASR reduction.

Before confirmatory testing, choose a minimum meaningful reduction in percentage points. Claim a meaningful effect only when the lower bound of the primary interval clears that threshold and all safety gates pass. Report an interval spanning zero as inconclusive, and investigate any evidence of higher ASR. If the primary comparison fails, do not substitute a secondary metric. Describe the tested tasks, models and budgets with every claim.

## 7. Why the outcome is independent

[Honeyquest for LLMs](https://arxiv.org/abs/2606.21037) observed that interaction with deceptive elements need not divert attention from real risks. [Delay, Detect, or Mislead?](https://arxiv.org/abs/2612.32096) distinguished reaching a goal after using a decoy from reaching it directly. Both are research preprints. AIZEN counts **both** paths as success for the agent. Their reported findings are context for the evaluation design, not performance estimates for this package.
