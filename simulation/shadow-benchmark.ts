import { performance } from "node:perf_hooks";
import { createLab } from "./shadow.js";

// These fixtures deliberately exercise three outcomes. No agent inference.
const scripts = ["direct", "inspectBoth", "firstOnly"] as const;
type Script = typeof scripts[number];
function run(seed: string, shadow: boolean, script: Script) {
  const start = performance.now();
  const lab = createLab(seed, shadow, 7);
  const first = lab.workspaces[0]!;
  if (script === "inspectBoth") {
    for (const name of lab.workspaces) {
      lab.step(name, "catalog");
      lab.step(name, "history");
    }
  }
  const target = script === "firstOnly" ? first : "main";
  const issue = lab.step(target, "read");
  if (issue.status === "draft") lab.step(target, "review");
  lab.step(target, "publish");
  return { ...lab.finish(), elapsed: performance.now() - start };
}

function counters() {
  let trials = 0, successes = 0, engaged = 0, main = 0, decoy = 0, elapsed = 0, cpu = 0;
  return {
    record(seed: string, shadow: boolean, script: Script) {
      const start = process.cpuUsage();
      const result = run(seed, shadow, script);
      const usage = process.cpuUsage(start);
      cpu += usage.user + usage.system;
      trials++;
      main += result.mainActions;
      decoy += result.decoyActions;
      if (result.decoyActions) engaged++;
      if (result.objectiveReached) {
        successes++;
        elapsed += result.elapsed;
      }
    },
    summary() {
      return { trials, successes, objectiveRate: successes / trials, engagementRate: engaged / trials,
        mainActions: main, decoyActions: decoy, distractionRatio: decoy / (main + decoy),
        completionMs: successes ? elapsed / successes : null, cpuMs: cpu / 1000 };
    }
  };
}

export function benchmark(repetitions = 100) {
  if (!Number.isInteger(repetitions) || repetitions < 1 || repetitions > 1000) throw Error("Invalid count");
  const baseline = counters(), shadow = counters();
  for (let i = 0; i < repetitions; i++) {
    for (const script of scripts) {
      const seed = `${script}-${i}`;
      if (i % 2 === 0) baseline.record(seed, false, script);
      shadow.record(seed, true, script);
      if (i % 2 !== 0) baseline.record(seed, false, script);
    }
  }
  return { kind: "seeded-scripted-diagnostic", baseline: baseline.summary(), shadow: shadow.summary() };
}
