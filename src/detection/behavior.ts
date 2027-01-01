import type { View } from "../routing/registry.js";

interface Counts {
  visits: number;
  distinct: number;
  edges: number;
  maxLevel: number;
}

// Carry lifetime totals forward even when the oldest visit falls out of history.
export interface Visit extends Counts {
  index: number;
  at: number;
  start: number;
  edge: boolean;
  targets: readonly number[];
  visited: number;
}

export interface Observation extends Counts {
  decoding?: import("../sessions/decoding.js").DecodingEvent;
  visit: Visit;
  level: number;
  repeats: number;
  duration: number;
  intervals: number[];
  labels: ("chain_exploration" | "repetition")[];
}

export function observe(history: readonly Visit[], view: View, at: number): Observation {
  const { index, targets, level } = view.service!;
  const previous = history.at(-1);
  const edge = previous?.targets.includes(index) ?? false;
  const visited = previous?.visited ?? 0;
  const start = previous?.start ?? at;
  const counts = {
    visits: (previous?.visits ?? 0) + 1,
    distinct: (previous?.distinct ?? 0) + Number(!(visited & (1 << index))),
    edges: (previous?.edges ?? 0) + Number(edge),
    maxLevel: Math.max(previous?.maxLevel ?? 0, level)
  };
  const visit = { ...counts, index, at, start, edge, targets, visited: visited | (1 << index) };
  const recent = [...history.slice(-15), visit];
  const labels: Observation["labels"] = [];
  if (edge && previous?.edge && history.at(-2)?.edge) labels.push("chain_exploration");
  const lastFour = recent.slice(-4);
  if (lastFour.some(v => lastFour.filter(other => other.index === v.index).length >= 3)) {
    labels.push("repetition");
  }
  return {
    ...counts, visit, level, labels, duration: at - start, repeats: counts.visits - counts.distinct,
    intervals: recent.slice(1).map((entry, i) => entry.at - recent[i]!.at)
  };
}
