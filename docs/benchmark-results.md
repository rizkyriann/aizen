# Dual-mode smoke measurements

One local `npm run bench` on the Task 5 checkout (core `075528e`, version `0.1.0-alpha.0`). To reproduce, run `npm ci` and `npm run build` first. Linux x64, Intel Pentium B980 @ 2.40 GHz, Node 24.24.0, Express 5.3.0, tsup 8.5.1. No dedicated CPU or memory reservation. Seed `orchid`, default graph bounds, telemetry off.

## Express loopback

Fixed order below, 10 concurrent clients, 300 warmup requests per mode and a 1.05 s pause before each 2,000-request sample. Each sample contained 1,000 `/api/v1` successes and 800 `/missing` host 404s. The other 200 requests cycled through `/internal`, `/internal/backup-service` and `/internal/storage-service`. Both enabled modes had 12 active resources. Status and JSON checks passed; no 503s. Rejection counts depend on arrival timing.

| Mode | Service fallback 404 | Admitted 200 | Rejected 429 | Host median / p95 / p99 ms | Event loop p95 ms | CPU ms | Heap / RSS MiB |
|---|---:|---:|---:|---|---:|---:|---|
| Baseline | 200 | 0 | 0 | 7.21 / 15.95 / 30.52 | 19.22 | 2021 | 39 / 171 |
| Service-linked | 0 | 157 | 43 | 6.57 / 10.56 / 21.60 | 14.16 | 1692 | 27 / 177 |
| Adaptive | 0 | 155 | 45 | 6.46 / 10.73 / 22.40 | 14.72 | 1711 | 39 / 179 |

Host times include fetch and JSON consumption for the 1,800 host requests only. CPU includes client and server in the same process. HTTP was stateless, so this comparison does not exercise returning sessions or adaptive reordering. Fixed order, JIT warmup, garbage collection and shared machine load can skew differences. No speedup, SLA or efficacy conclusion follows.

## Offline process

`bench` bundles the local driver under `node_modules/.cache/aizen-bench` outside `dist`. Each generator had 100 warmups and 1,000 measured calls. Graph measures `services` alone, excluding registry compilation; challenge uses key `bench` and stages 1–1,000.

| Generator | Median µs | p95 µs | CPU ms | Heap / RSS MiB |
|---|---:|---:|---:|---|
| Graph | 138.54 | 437.97 | 203 | 7 / 62 |
| Challenge | 18.17 | 26.26 | 26 | 6 / 62 |

32 simultaneous handles (`bench0` through `bench31`) ran round-robin on one thread, first 100 warmup stages each, then 1,000 each with fresh handles. All 32 completed with correct synthetic answers: 16.24 sessions/s, 16,235 stages/s, 2,104 ms CPU, 14 MiB heap and 97 MiB RSS. Timings include startup, projections and correctness assertions. Memory values throughout are end snapshots, not peaks. Real cooperative deadlines can fail under load.

## Framework checks

A temporary consumer outside the checkout used the local tarball. Express 5.3.0 loopback checked default and service views plus host 401. Fastify 5.12.10 injection checked both GETs, host API, misses, HEAD and disable. Next.js 16.5.3 with React 19.3.1 built the copied `app/internal/route.js` with webpack; the production handler on loopback returned GET 200 with private no-store, HEAD 404, POST 405 and unknown child 404. These spot checks do not validate actual edge normalization, proxy rewrites, HTTPS continuity, multi-worker quotas, sustained saturation or recovery. Enforce the [raw-target contract](package-api.md) before Next.js and run the [host matrix](testing-strategy.md) in each deployment.
