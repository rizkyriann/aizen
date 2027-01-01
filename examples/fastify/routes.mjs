// Reserve exactly these two routes in the instance as well as the host.
export const routes = ["/internal", "/internal/catalog-service"].map(path => ({ method: "GET", path }));

export function registerRoutes(app, instance) {
  for (const { path } of routes) {
    app.get(path, { exposeHeadRoute: false }, (request, reply) => {
      const { method, url, headers } = request.raw;
      if (method !== "GET" || request.originalUrl !== url || url.split("?", 1)[0] !== path ||
          headers.upgrade !== undefined || headers["transfer-encoding"] !== undefined ||
          (headers["content-length"] !== undefined && headers["content-length"] !== "0") ||
          headers["x-http-method-override"] !== undefined || headers["x-http-method"] !== undefined ||
          headers["x-method-override"] !== undefined ||
          headers.accept?.toLowerCase().includes("text/event-stream")) return reply.callNotFound();
      const result = instance.dispatch(path);
      if (!result) return reply.callNotFound();
      return reply.code(result.status ?? 200).headers({
        "content-type": "application/json; charset=utf-8",
        "cache-control": "private, no-store",
        "x-robots-tag": "noindex, nofollow",
        "x-content-type-options": "nosniff"
      }).send(result.body);
    });
  }
}
