import express from "express";
import { createAizen } from "@rizkyriann/aizen";
import { expressAdapter } from "@rizkyriann/aizen/express";

export function example(behavior = "linked", env = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.get("/api/v1", (_req, res) => res.json({ service: "sample", version: 1 }));
  app.get("/api/v1/items/:id", (_req, res) => res.status(404).json({ error: "item_not_found" }));
  app.get("/account", (_req, res) => res.sendStatus(401));

  // The complete host route inventory for this demo is protected below.
  const services = behavior === "service-linked" || behavior === "adaptive";
  const decoys = behavior === "baseline" ? undefined : createAizen({
    ...(services && { scenario: "orchid-services-v1", graph: { seed: "orchid" } }),
    enabled: behavior !== "disabled" && (env.AIZEN_ENABLED ?? "true") === "true",
    behavior: behavior === "disabled" || behavior === "service-linked" ? "linked" : behavior,
    routing: {
      mode: "namespace",
      basePath: env.AIZEN_BASE_PATH ?? "/internal",
      ownershipReviewed: true,
      protectedPaths: ["/api/v1", "/account"]
    }
  });
  if (decoys) app.use(expressAdapter(decoys));
  app.use((_req, res) => res.status(404).json({ error: "route_not_found" }));
  return { app, decoys };
}
