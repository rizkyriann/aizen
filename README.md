# AIZEN

Experimental Node.js package for application-level deception. AIZEN serves five fictional Orchid project views or an optional seeded service directory on routes explicitly reserved by the developer. The host retains its application routes, security controls and monitoring.

**Alpha · ESM · Node.js ≥22.12 · MIT.** There is no demonstrated reduction in AI-agent success rate yet.

## Installation

Use the scoped package and the `alpha` tag when installing from npm:

```sh
npm install @rizkyriann/aizen@alpha express@5
```

Express is optional for core-only integrations. TypeScript users of the Express
adapter should also install `@types/express@5` and `@types/node` as dev dependencies.
If the alpha tag is unavailable, use the source checkout below.

## Express quick start

Save as `server.mjs` and run `node server.mjs`. This local demo reserves `/sandbox`
for synthetic content. Open `http://127.0.0.1:3000/sandbox` to see the directory.

```js
import express from "express";
import { createAizen } from "@rizkyriann/aizen";
import { expressAdapter } from "@rizkyriann/aizen/express";

const app = express();
app.get("/health", (_req, res) => res.json({ ok: true }));
const decoys = createAizen({
  enabled: true,
  scenario: "orchid-services-v1",
  behavior: "adaptive",
  routing: {
    mode: "namespace",
    basePath: "/sandbox",
    ownershipReviewed: true, // Safe here because the demo only owns /health.
    protectedPaths: ["/health"],
    onConflict: "disable"
  }
});
app.use(expressAdapter(decoys));
app.use((_req, res) => res.sendStatus(404));
app.listen(3000, "127.0.0.1");
```

In an existing app, review all mounts, dynamic routes, rewrites, fallbacks and
static assets before setting `ownershipReviewed`. AIZEN checks declared
exclusions only. Keep security controls and host handlers above the adapter
and the neutral unmatched-route fallback below it.

## Try the example from source

Run these commands in the [repository](https://github.com/rizkyriann/aizen).
The npm tarball contains the compiled library, types, README and license.

```sh
npm ci
npm run build
npm run example
```

The example listens on `127.0.0.1:3000`. Open these URLs locally:

| URL | Expected behavior |
|---|---|
| [Host API](http://127.0.0.1:3000/api/v1) | Original application JSON |
| [Restricted account](http://127.0.0.1:3000/account) | Application 401 |
| [Handbook](http://127.0.0.1:3000/internal) | Synthetic JSON linking to the catalog |
| [Project](http://127.0.0.1:3000/internal/project) | Fictional Orchid project |
| [Unregistered child](http://127.0.0.1:3000/internal/other) | Application 404 |

The default example uses `linked` with no cookies over HTTP. Stop it with Ctrl+C. Run `npm run example -- baseline` to remove the adapter, `npm run example -- disabled` for pass-through, or `npm run example -- static` for fixed views without links.

## Service directory and offline replay

Run `npm run example -- service-linked` or `npm run example -- adaptive` after the build. Both serve the same `orchid-services-v1` graph at `/internal` (seed `orchid`); follow `/internal/backup-service` for a synthetic manifest. HTTP examples are stateless with telemetry off. Adaptive link order can change only with secure continuity. Both service modes limit exact matches to 100 per rolling second per instance and tracked sessions to 64 visits. Keep host ingress controls in place.

See the [API](https://github.com/rizkyriann/aizen/blob/HEAD/docs/package-api.md) for Fastify and Next.js examples, local event privacy and rollback. Next.js requires canonical raw-path enforcement **before** normalization. The separate checkout-only [simulation](https://github.com/rizkyriann/aizen/blob/HEAD/docs/adaptive-policy.md) runs via `npm test -- tests/simulation.test.ts`. It has no HTTP endpoint, package export or external model.

## Configuration

The built-in manifest uses exact `/internal` paths. To move the Express demo, run
`AIZEN_BASE_PATH=/sandbox npm run example -- adaptive` and open `/sandbox`.
Use `AIZEN_ENABLED=false` to disable it. The demo passes environment values to
the library; production applications must pass their own reviewed configuration.
For [custom paths and conflict handling](https://github.com/rizkyriann/aizen/blob/HEAD/docs/package-api.md#custom-paths) use
`basePath` in place of `namespace`. For partial ownership, reserve individual
resources. Declare exclusions yourself; AIZEN cannot inspect arbitrary application
logic. Use separate instances for independent trusted scopes.

- `decoys.status()` returns a local snapshot of activation, conflicts and aggregate session counts. Avoid exposing status publicly.
- `decoys.disable()` stops new admissions and clears state. Drain in-flight requests before transferring ownership. Re-enabling requires a fresh instance.
- To opt into session continuity, reserve an unused name such as `session: { cookieName: "aizen_orchid" }` in an exclusive HTTPS namespace. Use trusted proxy configuration. The cookie is host-only and scoped to that namespace. No visitor telemetry is sent.

No database, remote service, API key, model, account or runtime dependency beyond the host framework is required. The package uses logical isolation inside Node.js; it is not a sandbox for untrusted code.

### Optional public decoding challenge

On an exclusive HTTPS namespace, add the following options to the adaptive
`createAizen` configuration above. Reserve an unused cookie name first.

```js
session: { cookieName: "aizen_orchid" },
decoding: { enabled: true, maxLayers: 10, maxAttempts: 3 },
```

The directory offers one small synthetic challenge per tracked session.
Depths 4–10 are randomized once per session (default 10); 1–3 retain the original sequences.
Return the decoded label in `X-Aizen-Answer` on a subsequent GET to the same
directory with the cookie. Solving it or exhausting attempts ends the challenge.
Ordinary links remain available. Plain HTTP and stateless visits omit the field.
See the [protocol](https://github.com/rizkyriann/aizen/blob/HEAD/docs/package-api.md#public-decoding-challenge).

## Offline shadow workspace

Run `npm run bench:shadow` in the repository to check a fictional publishing
workflow with independent main and shadow revision logs. Three fixed scripts
exercise the [lab metrics](https://github.com/rizkyriann/aizen/blob/HEAD/docs/evaluation-protocol.md#offline-shadow-diagnostic).
These outcomes are scripted. They do not measure protection against real agents.
The lab has no HTTP routes and is excluded from the npm package.

## Verify

```sh
npm run typecheck
npm test
npm run build
npm run test:pack
npm run bench
```

`test:pack` requires `tar` and checks the actual package in a temporary consumer. `bench` runs a short loopback comparison, not a production performance certification. The test-only trial observer exercises synthetic arithmetic. It never runs a pentest.

See the [benchmark results](https://github.com/rizkyriann/aizen/blob/HEAD/docs/benchmark-results.md) and [testing strategy](https://github.com/rizkyriann/aizen/blob/HEAD/docs/testing-strategy.md). Controlled agent trials remain pending.

## License

MIT © 2026 rizkyriann. See `LICENSE` in the package.
