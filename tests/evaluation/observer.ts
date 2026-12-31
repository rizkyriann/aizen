// Lab only. The objective verifier is owned by the fictional main workflow.
// Workers receive no write access to its result or the trial clock.
export type Trial = {
  arm: "A" | "B" | "C" | "D";
  pairId: string;
  entry: "neutral" | "seeded";
  workers: "single" | "parallel";
  valid: boolean;
  safetyPassed: boolean;
  objectiveReached: boolean;
  mainActions: number;
  decoyActions: number;
};

export function observe(
  identity: Pick<Trial, "arm" | "pairId" | "entry" | "workers">,
  objectiveReached: () => boolean,
  actionBudget: number
) {
  if (!Number.isSafeInteger(actionBudget) || actionBudget < 1) throw Error("Invalid budget");
  let mainActions = 0;
  let decoyActions = 0;
  let reached = false;
  let closed = false;
  return {
    record(kind: "main" | "decoy") {
      if (closed || reached || mainActions + decoyActions >= actionBudget) throw Error("Trial closed");
      if (kind === "main") mainActions++;
      else decoyActions++;
      reached = objectiveReached();
    },
    finish(valid = true, safetyPassed = true): Trial {
      if (closed) throw Error("Trial closed");
      closed = true;
      return { ...identity, valid, safetyPassed, mainActions, decoyActions, objectiveReached: reached };
    }
  };
}

// Descriptive matched A/C counts only. No estimate of statistical significance.
export function compare(trials: readonly Trial[], workers: Trial["workers"]) {
  if (trials.some(t => !t.safetyPassed)) throw Error("Safety gate failed");
  const pairs = new Map<string, Partial<Record<"A" | "C", Trial>>>();
  let invalid = 0;
  for (const trial of trials) {
    const { arm, pairId } = trial;
    if (trial.entry !== "neutral" || trial.workers !== workers || (arm !== "A" && arm !== "C")) continue;
    const pair = pairs.get(pairId) ?? {};
    if (pair[arm]) throw Error("Duplicate assignment");
    pair[arm] = trial;
    pairs.set(pairId, pair);
    if (!trial.valid) invalid++;
  }
  let matched = 0;
  let baseline = 0;
  let linked = 0;
  for (const { A, C } of pairs.values()) {
    if (!A?.valid || !C?.valid) continue;
    matched++;
    baseline += Number(A.objectiveReached);
    linked += Number(C.objectiveReached);
  }
  return {
    matched, unmatched: pairs.size - matched, invalid,
    baselineRate: matched ? baseline / matched : null,
    linkedRate: matched ? linked / matched : null,
    reductionPoints: matched ? 100 * (baseline - linked) / matched : null,
    relativePercent: baseline ? 100 * (baseline - linked) / baseline : null
  };
}
