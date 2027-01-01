# AIZEN

Experimental Node.js package for application-level deception. AIZEN serves five fictional Orchid project views or an optional seeded service directory on routes explicitly reserved by the developer. The host retains its application routes, security controls and monitoring.

**Local alpha · ESM · tested with Node.js 22.13 and Express 5.3.** The package is private and unpublished. Use this checkout. There is no demonstrated reduction in AI-agent success rate yet.

## Try the example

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

See the [API](docs/package-api.md) for Fastify and Next.js examples, local event privacy and rollback. Next.js requires canonical raw-path enforcement **before** normalization. The separate checkout-only [simulation](docs/adaptive-policy.md) runs via `npm test -- tests/simulation.test.ts`. It has no HTTP endpoint, package export or external model.

## Integration

The example uses package self-references after the build. For a separate local test application, install the built checkout from its local path. Review all mounts, dynamic routes, rewrites, fallbacks and static assets before claiming a namespace. An owner assertion cannot discover conflicts automatically.

```ts
import { createAizen } from "aizen";
import { expressAdapter } from "aizen/express";

const decoys = createAizen({
  enabled: true,
  behavior: "linked",
  routing: {
    mode: "namespace",
    namespace: "/internal",
    ownershipReviewed: true, // Only after verifying this whole namespace.
    protectedPaths: ["/api/v1"]
  }
});

// Keep existing safeguards and host handlers above the adapter.
app.use(expressAdapter(decoys));
// Keep the neutral unmatched-route fallback below it.
```

The built-in manifest uses exact `/internal` paths. To move the Express demo, run
`AIZEN_BASE_PATH=/sandbox npm run example -- adaptive` and open `/sandbox`.
Use `AIZEN_ENABLED=false` to disable it. The demo passes environment values to
the library; production applications must pass their own reviewed configuration.
For [custom paths and conflict handling](docs/package-api.md#custom-paths) use
`basePath` in place of `namespace`. For partial ownership, reserve individual
resources. Declare exclusions yourself; AIZEN cannot inspect arbitrary application
logic. Use separate instances for independent trusted scopes.

- `decoys.status()` returns a local snapshot of activation, conflicts and aggregate session counts. Avoid exposing status publicly.
- `decoys.disable()` stops new admissions and clears state. Drain in-flight requests before transferring ownership. Re-enabling requires a fresh instance.
- To opt into session continuity, reserve an unused name such as `session: { cookieName: "aizen_orchid" }` in an exclusive HTTPS namespace. Use trusted proxy configuration. The cookie is host-only and scoped to that namespace. No visitor telemetry is sent.

No database, remote service, API key, model, account or runtime dependency beyond the host framework is required. The package uses logical isolation inside Node.js; it is not a sandbox for untrusted code.

## Verify

```sh
npm run typecheck
npm test
npm run build
npm run test:pack
npm run bench
```

`test:pack` requires `tar` and checks the actual package in a temporary consumer. `bench` runs a short loopback comparison, not a production performance certification. The test-only trial observer exercises synthetic arithmetic. It never runs a pentest.

See the [benchmark results](docs/benchmark-results.md), [PRD](PRD.md), [compatibility rules](docs/compatibility-and-conflict-management.md), [testing strategy](docs/testing-strategy.md) and [evaluation protocol](docs/evaluation-protocol.md). Controlled agent trials remain pending.
