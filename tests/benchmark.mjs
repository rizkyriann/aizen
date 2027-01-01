// Short loopback smoke benchmark. This does not establish statistical efficacy or an SLA.
import { once } from "node:events";
import assert from "node:assert/strict";
import { cpus } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import express from "express/package.json" with { type: "json" };
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { example } from "../examples/express/app.mjs";

const count = 2000;
const concurrency = 10;
const warmupCount = 300;
const paths = ["/internal", "/internal/backup-service", "/internal/storage-service"];
console.log({ node: process.version, express: express.version, platform: process.platform,
  arch: process.arch, cpu: cpus()[0]?.model, count, concurrency, warmupCount, paths, seed: "orchid" });
const timings = [];
for (const behavior of ["baseline", "service-linked", "adaptive"]) {
  const { app, decoys } = example(behavior);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}`;
  const delay = monitorEventLoopDelay({ resolution: 10 });
  const sample = [];
  const counts = { host200: 0, host404: 0, fallback404: 0, admitted200: 0, rejected429: 0, failed503: 0 };
  async function batch(size, warmup) {
    let next = 0;
    await Promise.all(Array.from({ length: concurrency }, async () => {
      while (next < size) {
        const i = next++;
        // Host fallback passes through the adapter. Host-owned API is handled before it.
        const service = i % 10 === 0;
        const path = service ? paths[(i / 10) % paths.length] : i % 2 ? "/api/v1" : "/missing";
        const start = performance.now();
        const response = await fetch(url + path);
        const body = await response.json();
        const elapsed = performance.now() - start;
        const key = !service ? (path === "/api/v1" ? "host200" : "host404")
          : !decoys ? "fallback404" : response.status === 429 ? "rejected429"
          : response.status === 503 ? "failed503" : "admitted200";
        assert.equal(response.status, Number(key.slice(-3)));
        if (key === "admitted200") assert.equal(body.service.api.path, path);
        else if (key === "host200") assert.equal(body.service, "sample");
        else assert.equal(body.error, response.status === 404 ? "route_not_found" :
          response.status === 429 ? "rate_limit" : "unavailable");
        if (!warmup) {
          counts[key]++;
          if (!service) sample.push(elapsed);
        }
      }
    }));
  }
  try {
    await batch(warmupCount, true);
    await wait(1050); // Expire the warmup admission window.
    const cpu = process.cpuUsage();
    delay.enable();
    await batch(count, false);
    delay.disable();
    const { user, system } = process.cpuUsage(cpu);
    assert.equal(counts.host200, 1000);
    assert.equal(counts.host404, 800);
    assert.equal(counts.fallback404, decoys ? 0 : 200);
    assert.equal(Object.values(counts).reduce((a, b) => a + b), count);
    assert.equal(counts.failed503, 0);
    if (decoys) assert.ok(counts.admitted200 >= 100);
    sample.sort((a, b) => a - b);
    const percentile = p => Number(sample[Math.ceil(sample.length * p) - 1].toFixed(2));
    timings.push({
      behavior, active: decoys?.status().active ?? 0, ...counts,
      hostMedianMs: percentile(0.5), hostP95ms: percentile(0.95), hostP99ms: percentile(0.99),
      eventLoopP95ms: Number((delay.percentile(95) / 1e6).toFixed(2)),
      cpuMs: Math.round((user + system) / 1000), heapMiB: Math.round(process.memoryUsage().heapUsed / 1048576),
      rssMiB: Math.round(process.memoryUsage().rss / 1048576)
    });
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
console.table(timings);
