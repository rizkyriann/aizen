import type { Request, RequestHandler, Response } from "express";
import type { Aizen } from "./index.js";

function candidatePath(req: Request): string | undefined {
  // A matched Express route may have called next() after deciding ownership.
  if (req.method !== "GET" || req.route !== undefined) return;
  const headers = req.headers;
  if (headers.upgrade !== undefined || headers["transfer-encoding"] !== undefined ||
      (headers["content-length"] !== undefined && headers["content-length"] !== "0") ||
      headers["x-http-method-override"] !== undefined ||
      headers["x-http-method"] !== undefined || headers["x-method-override"] !== undefined ||
      ("originalMethod" in req && req.originalMethod !== req.method) ||
      headers.accept?.toLowerCase().includes("text/event-stream")) return;

  // Use the original target and verify the mount. Do not normalize or decode.
  const raw = req.originalUrl;
  const base = req.baseUrl;
  if (raw !== base + req.url && !(req.url === "/" && raw === base)) return;
  const query = raw.indexOf("?");
  const path = query < 0 ? raw : raw.slice(0, query);
  if (path.length > 256) return;
  return path;
}

function finish(res: Response, body: string, cookie?: string) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (cookie) res.append("Set-Cookie", cookie);
  res.end(body);
}

export function expressAdapter(instance: Aizen): RequestHandler {
  return (req, res, next) => {
    if (res.headersSent || res.writableEnded || res.destroyed) return;
    if (res.statusCode !== 200 || res.hasHeader("Location")) return next();
    let response: ReturnType<Aizen["dispatch"]>;
    try {
      const path = candidatePath(req);
      if (path !== undefined) {
        const answer = req.headers["x-aizen-answer"];
        response = instance.dispatch(path, name => {
          if (!req.secure) return;
          const existing = res.getHeader("Set-Cookie");
          if (existing && [existing].flat().some(v => String(v).trimStart().startsWith(name + "="))) return;
          return req.headers.cookie ?? "";
        }, typeof answer === "string" ? answer : undefined);
      }
    } catch {
      // Never catch exceptions from the downstream application.
    }
    if (!response) return next();
    try {
      res.statusCode = response.status ?? 200;
      finish(res, response.body, response.cookie);
    } catch {
      if (res.writableEnded || res.destroyed) return;
      try {
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader("Cache-Control", "private, no-store");
        }
        res.end();
      } catch {
        res.destroy();
      }
    }
  };
}
