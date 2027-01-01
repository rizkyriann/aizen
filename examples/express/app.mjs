import express from "express";
import { createAizen } from "aizen";
import { expressAdapter } from "aizen/express";

export function example(behavior = "linked") {
  const app = express();
  app.disable("x-powered-by");
  app.get("/api/v1", (_req, res) => res.json({ service: "sample", version: 1 }));
  app.get("/api/v1/items/:id", (_req, res) => res.status(404).json({ error: "item_not_found" }));
  app.get("/account", (_req, res) => res.sendStatus(401));

  // This example has no host-owned routes, mounts or static assets below /internal.
  const services = behavior === "service-linked" || behavior === "adaptive";
  const decoys = behavior === "baseline" ? undefined : createAizen({
    ...(services && { scenario: "orchid-services-v1", graph: { seed: "orchid" } }),
    enabled: behavior !== "disabled",
    behavior: behavior === "disabled" || behavior === "service-linked" ? "linked" : behavior,
    routing: {
      mode: "namespace",
      namespace: "/internal",
      ownershipReviewed: true,
      protectedPaths: ["/api/v1", "/account"]
    }
  });
  if (decoys) app.use(expressAdapter(decoys));
  app.use((_req, res) => res.status(404).json({ error: "route_not_found" }));
  return { app, decoys };
}
