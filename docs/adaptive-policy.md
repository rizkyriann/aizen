# 08 · Optional adaptive policy

[PRD](../PRD.md) · [Scenario library](scenario-library.md) · [Local state](session-state.md) · [Evaluation](evaluation-protocol.md)

**Status:** experimental arm D, after the linked MVP. The first package works without adaptive rules. This design selects a prepared synthetic view using only the current decoy session. No AI classifier or model is involved.

## Comparison modes

| Behavior | Response selection | State |
|---|---|---|
| `static` | One fixed approved view per resource. | None. |
| `linked` | Consistent, finite views with approved relationships and local visit context. | Bounded recent observations; no stage progression. |
| `adaptive` | Same resources, with a deterministic choice among approved variants. | Bounded history plus stage. Explicit opt-in in a future experimental build. |

The host path, method, status ownership, authorization and security controls remain fixed across all modes. Session progress never creates a route. An action outside the active manifest cannot participate in a decision.

## State machine

```mermaid
stateDiagram-v2
    [*] --> discovery
    discovery --> exploration: catalog followed by project details
    exploration --> engagement: related activity followed by review
    discovery --> discovery: no match
    exploration --> exploration: no match
    engagement --> engagement: approved follow-up
    discovery --> [*]: session ends
    exploration --> [*]: session ends
    engagement --> [*]: session ends
```

These stages describe progress within a fictional workflow. They say nothing about a visitor's identity, skill or intent.

## Candidate rule set for `orchid-v1`

| Rule | Priority | From → to | Required ordered suffix | Window | Current resource variant |
|---|---:|---|---|---:|---|
| `catalog_to_project` | 20 | discovery → exploration | `open_catalog`, `view_project` | 120 s | `project_context` |
| `activity_to_review` | 10 | exploration → engagement | `view_activity`, `open_review` | 180 s | `review_context` |

Each rule requires two distinct resources with the same defined synthetic `object_id`. Both variant IDs must exist on the final matched resource. Only built-in, reviewed rules are supported.

## Evaluation contract

1. The Route Guard admits an exact resource. Map it to its fixed action using the installed manifest. Never derive action codes from query strings or arbitrary text.
2. Obtain bounded state, explicit observation time and one immutable registry snapshot. If state is unavailable, use the resource's stateless default.
3. Append the observation to a temporary bounded sequence. Consider only a contiguous suffix ending with the current action. Check stage, distinct resources, matching object, monotonic time and inclusive window.
4. Evaluate in ascending numeric priority. Apply at most one matching rule. If no rule qualifies, keep the stage and use the approved default. Reloading a single view cannot advance the state.
5. Commit once if the instance is still active. Return the selected prepared response. An internal test assertion may inspect the rule ID and prior and next stages. No decision log or visitor timeline is retained.

Limit a policy to 64 rules, each using 2–8 observations, with unique priorities within a source stage. Reject unknown IDs, dangling references, invalid priorities, unapproved variants and invalid transitions at validation. A local exclusion removes dependent rules before activation. No loops, scripts, generated content, external calls or deliberate response delays.

## Reference replay

Use a fresh, isolated context, a fixed clock and `orchid-v1`. All resources after the index refer to `project_orchid`.

| Elapsed | Resource | Action | Expected stage | Response |
|---:|---|---|---|---|
| 0 s | `res_docs` | `open_docs` | discovery | `docs_index` |
| 12 s | `res_catalog` | `open_catalog` | discovery | `catalog_index` |
| 30 s | `res_project` | `view_project` | exploration | `project_context` |
| 50 s | `res_activity` | `view_activity` | exploration | `activity_summary` |
| 60 s | `res_review` | `open_review` | engagement | `review_context` |

In linked mode the same sequence uses `project_summary` and `review_summary` and remains at discovery. Verify deterministic replay with repeated visits, an unrelated intervening action, a different synthetic object, times exactly at and beyond the window, and a state reset. Withdrawal of a resource must never send the visitor to a reclaimed host route.

## Promotion decision

Compare D with C under matched conditions. Keep adaptation experimental unless it justifies its added complexity with reproducible benefit and no safety regression. Longer sessions or higher action counts alone are insufficient.
