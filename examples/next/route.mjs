import { createAizen } from "@rizkyriann/aizen";

// Copy to app/internal/route.js ONLY behind a raw-target ingress check.
// Next and Request may already have removed dot segments or rewritten paths.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const path = "/internal";
const instance = createAizen({
  enabled: true, scenario: "orchid-services-v1", behavior: "adaptive",
  routing: { mode: "explicit", ownershipReviewed: true, routes: [{ method: "GET", path }] }
});

export function GET(request) {
  const { method, url, headers, body } = request;
  const target = /^https?:\/\/[^/?#\\]+(\/[^?]*)/.exec(url)?.[1];
  if (method !== "GET" || target !== path || body != null ||
      ["upgrade", "transfer-encoding", "x-http-method-override", "x-http-method", "x-method-override"]
        .some(key => headers.has(key)) ||
      (headers.has("content-length") && headers.get("content-length") !== "0") ||
      headers.get("accept")?.toLowerCase().includes("text/event-stream")) return new Response(null, { status: 404 });
  const result = instance.dispatch(path);
  if (!result) return new Response(null, { status: 404 });
  return new Response(result.body, {
    status: result.status ?? 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-content-type-options": "nosniff"
    }
  });
}
