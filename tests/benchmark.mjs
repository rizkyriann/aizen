// Short loopback smoke benchmark. This does not establish statistical efficacy or an SLA.
import { once } from "node:events";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { example } from "../examples/express/app.mjs";

const count = 2000;
const concurrency = 10;
const timings = [];
for (const behavior of ["baseline", "static", "linked"]) {
  const { app } = example(behavior);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}`;
  const delay = monitorEventLoopDelay({ resolution: 10 });
  const sample = [];
  async function batch(size, warmup) {
    let next = 0;
    await Promise.all(Array.from({ length: concurrency }, async () => {
      while (next < size) {
        const i = next++;
        // Host fallback passes through the adapter. Host-owned API is handled before it.
        const path = i % 20 === 0 ? "/internal/catalog" : i % 2 ? "/api/v1" : "/missing";
        const start = performance.now();
        const response = await fetch(url + path);
        await response.arrayBuffer();
        const expected = path === "/api/v1" || (path === "/internal/catalog" && behavior !== "baseline") ? 200 : 404;
        if (response.status !== expected) throw Error(`Unexpected response on ${path}`);
        if (!warmup && path !== "/internal/catalog") sample.push(performance.now() - start);
      }
    }));
  }
  try {
    await batch(300, true);
    const cpu = process.cpuUsage();
    delay.enable();
    await batch(count, false);
    delay.disable();
    const { user, system } = process.cpuUsage(cpu);
    sample.sort((a, b) => a - b);
    const percentile = p => Number(sample[Math.ceil(sample.length * p) - 1].toFixed(2));
    timings.push({
      behavior, count, concurrency, hostP95ms: percentile(0.95), hostP99ms: percentile(0.99),
      eventLoopP95ms: Number((delay.percentile(95) / 1e6).toFixed(2)),
      cpuMs: Math.round((user + system) / 1000), heapMiB: Math.round(process.memoryUsage().heapUsed / 1048576)
    });
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
console.table(timings);
