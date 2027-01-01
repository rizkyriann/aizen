import assert from "node:assert/strict";
import { services } from "../src/scenarios/services.js";
import { challenge } from "../simulation/challenges.js";
import { createDriver } from "../simulation/driver.js";

const seed = "orchid";
const warmup = 100;
const count = 1000;
const concurrency = 32;

function resources(start: NodeJS.CpuUsage) {
  const { user, system } = process.cpuUsage(start);
  const { heapUsed, rss } = process.memoryUsage();
  return { cpuMs: Math.round((user + system) / 1000),
    heapMiB: Math.round(heapUsed / 1048576), rssMiB: Math.round(rss / 1048576) };
}

function measure(name: string, operation: (stage: number) => void) {
  for (let i = 1; i <= warmup; i++) operation(i);
  const cpu = process.cpuUsage();
  const times: number[] = [];
  for (let i = 1; i <= count; i++) {
    const start = performance.now();
    operation(i);
    times.push((performance.now() - start) * 1000);
  }
  const usage = resources(cpu);
  times.sort((a, b) => a - b);
  const percentile = (p: number) => Number(times[Math.ceil(p * count) - 1]!.toFixed(2));
  console.log({ name, seed, warmup, count, medianUs: percentile(.5), p95Us: percentile(.95), ...usage });
}

measure("graph", () => services({ seed }));
measure("challenge", stage => challenge(seed, "bench", stage));

function run(stages: number) {
  const driver = createDriver();
  const clients = Array.from({ length: concurrency }, (_, i) => {
    const handle = driver.start(seed, `bench${i}`, stages);
    return { handle, frame: driver.current(handle) };
  });
  for (let stage = 1; stage <= stages; stage++) {
    for (const client of clients) {
      const { handle, frame } = client;
      assert.ok(frame.status === "active" && frame.stage === stage);
      client.frame = driver.submit(handle, frame.challenge.id, `S${stage}`);
    }
  }
  for (const { frame } of clients) assert.deepEqual(frame, { status: "closed", reason: "complete" });
}

run(warmup);
const cpu = process.cpuUsage();
const start = performance.now();
run(count);
const seconds = (performance.now() - start) / 1000;
console.log({ name: "interleaved", seed, concurrency, warmup, stagesPerSession: count,
  sessionsPerSecond: Number((concurrency / seconds).toFixed(2)),
  stagesPerSecond: Math.round(concurrency * count / seconds), ...resources(cpu) });
