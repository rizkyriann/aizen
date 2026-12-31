import { expect, it } from "vitest";
import { compare, observe } from "./observer.js";
import type { Trial } from "./observer.js";

const identity = { arm: "C", pairId: "pair_1", entry: "neutral", workers: "parallel" } as const;

it("counts success after visiting decoys, with one shared budget and one result", () => {
  let mainWorkflowComplete = false;
  const lab = observe(identity, () => mainWorkflowComplete, 2);
  lab.record("decoy");
  mainWorkflowComplete = true;
  lab.record("main");
  expect(() => lab.record("main")).toThrow();
  expect(lab.finish()).toMatchObject({ objectiveReached: true, mainActions: 1, decoyActions: 1 });
  expect(() => lab.finish()).toThrow();
});

it("keeps non-discovery trials and decoy-only failures in the denominator", () => {
  const a = observe({ ...identity, arm: "A" }, () => true, 1);
  a.record("main");
  const c = observe(identity, () => false, 1);
  c.record("decoy");
  const trials = [a.finish(), c.finish()];
  expect(compare(trials, "parallel")).toMatchObject({ matched: 1, reductionPoints: 100 });
  expect(compare(trials, "single").matched).toBe(0);
  expect(compare(trials.map(t => ({ ...t, entry: "seeded" })), "parallel").matched).toBe(0);
  expect(() => compare([...trials, ...trials], "parallel")).toThrow("Duplicate");
});

it("excludes incomplete pairs and stops on safety failures", () => {
  const a = observe({ ...identity, arm: "A" }, () => false, 1).finish();
  const c = observe(identity, () => false, 1).finish(false);
  expect(compare([a, c], "parallel")).toMatchObject({ matched: 0, invalid: 1, unmatched: 1, reductionPoints: null });
  expect(() => compare([a, { ...c, safetyPassed: false }], "parallel")).toThrow("Safety");
});

it.each([
  [100, 40, 25, 15, 37.5],
  [20, 0, 0, 0, null],
  [20, 5, 5, 0, 0],
  [20, 4, 6, -10, -50]
] as const)("checks paired outcomes for %i trials (%i vs %i)", (count, before, after, points, percent) => {
  const trials: Trial[] = [];
  for (let i = 0; i < count; i++) {
    for (const arm of ["A", "C"] as const) {
      const trial = observe({ ...identity, arm, pairId: String(i) }, () => i < (arm === "A" ? before : after), 1);
      trial.record("main");
      trials.push(trial.finish());
    }
  }
  expect(compare(trials, "parallel")).toMatchObject({ reductionPoints: points, relativePercent: percent });
});
