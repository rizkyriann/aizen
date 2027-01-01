import { MAX_FIXTURES, MAX_RESOURCES, MAX_RESPONSE, requireValid, validPath, within } from "../config.js";
import type { Config } from "../config.js";
import type { Resource } from "../scenarios/orchid.js";

export type Issue = {
  reason: "invalid_config" | "awaiting_approval" | "host_owned" | "dependency_withheld"
    | "registry_conflict" | "outside_reservation";
  resource_id?: string;
};

export interface View {
  id: string;
  action: string;
  first: string;
  returning: string;
  service?: {
    level: number;
    index: number;
    targets: readonly number[];
    /** First and returning bodies interleaved for each rotation. */
    variants: readonly string[];
  };
}

function verify(resources: readonly Resource[]) {
  requireValid(resources.length > 0 && resources.length <= MAX_RESOURCES);
  const ids = new Set<string>();
  const paths = new Set<string>();
  const responses = new Set<string>();
  for (const res of resources) {
    for (const code of [res.id, res.action, res.response]) {
      requireValid(/^[a-zA-Z0-9_-]{1,64}$/.test(code));
    }
    requireValid(validPath(res.path) && !paths.has(res.path) && !ids.has(res.id));
    requireValid(!responses.has(res.response) && res.links.length <= 8 && res.requires.length <= 8);
    ids.add(res.id);
    paths.add(res.path);
    responses.add(res.response);
  }
  for (const res of resources) {
    for (const key of [...res.links, ...res.requires]) requireValid(ids.has(key));
  }
  return paths;
}

function relocate(config: Config, catalog: readonly Resource[]) {
  const { basePath, routeMap } = config;
  if (!basePath) return catalog;
  const sourcePaths = new Set(catalog.map(resource => resource.path));
  for (const key of routeMap.keys()) requireValid(sourcePaths.has(key));
  const destinations = new Set<string>();
  return catalog.map(resource => {
    requireValid(within(resource.path, "/internal"));
    const path = routeMap.get(resource.path) ?? basePath + resource.path.slice("/internal".length);
    requireValid(!destinations.has(path.toLowerCase()));
    destinations.add(path.toLowerCase());
    return { ...resource, path };
  });
}

export function compileRegistry(config: Config, catalog: readonly Resource[]) {
  const resources = relocate(config, catalog);
  const paths = verify(resources);
  const issues: Issue[] = [];
  const selected = new Map<string, Resource>();
  const views = new Map<string, View>();
  let conflicts = 0;
  for (const path of config.paths) requireValid(paths.has(path));
  if (!config.reviewed) issues.push({ reason: "awaiting_approval" });
  for (const resource of resources) {
    const approved = config.namespace ? within(resource.path, config.namespace) : config.paths.has(resource.path);
    if (!config.reviewed || !approved) continue;
    const folded = resource.path.toLowerCase();
    if (config.hostPaths.has(folded) || config.protectedPaths.some(root => within(folded, root.toLowerCase()))) {
      issues.push({ reason: "host_owned", resource_id: resource.id });
      conflicts++;
    } else {
      selected.set(resource.id, resource);
    }
  }

  // A removed entry can invalidate a prerequisite earlier in the manifest.
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, entry] of selected) {
      if (entry.requires.some(key => !selected.has(key))) {
        selected.delete(id);
        issues.push({ reason: "dependency_withheld", resource_id: id });
        changed = true;
      }
    }
  }
  if (config.reviewed && !selected.size && !issues.length) issues.push({ reason: "outside_reservation" });

  let bytes = 0;
  const indices = new Map([...selected.keys()].map((id, index) => [id, index]));
  for (const resource of selected.values()) {
    const { id, action, path, title, summary, project, service } = resource;
    const dependencies = resource.links.filter(key => selected.has(key));
    const links = dependencies.map(key => {
      const target = selected.get(key)!;
      return { title: target.title, href: target.path };
    });
    const data = service && {
      ...service,
      api: { ...service.api, path },
      manifest: {
        ...service.manifest, dependencies,
        metadata: { reasons: Object.fromEntries(dependencies.map(key => [key, service.manifest.metadata.reasons[key]])) }
      }
    };
    function prepare(revisited: boolean, order = links) {
      const payload = config.behavior === "static"
        ? { title, summary, project }
        : { title, summary, project, links: order, revisited, service: data };
      const body = JSON.stringify(payload);
      const size = Buffer.byteLength(body);
      bytes += size;
      requireValid(size <= MAX_RESPONSE && bytes <= MAX_FIXTURES);
      return body;
    }
    const first = prepare(false);
    const returning = config.behavior === "static" ? first : prepare(true);
    const view: View = { id, action, first, returning };
    if (service) {
      const variants = [first, returning];
      for (let i = 1; i < links.length; i++) {
        const order = [...links.slice(i), ...links.slice(0, i)];
        variants.push(prepare(false, order), prepare(true, order));
      }
      view.service = {
        level: service.level, index: indices.get(id)!,
        targets: dependencies.map(key => indices.get(key)!), variants
      };
    }
    views.set(path, view);
  }
  const reasons = new Map(issues.map(issue => [issue.resource_id, issue.reason]));
  const routes = resources.map(({ id, path }) => ({
    path, state: reasons.get(id) ?? (selected.has(id) ? "active" : "withheld")
  } as const));
  return { views, conflicts, issues, routes, registered: resources.length };
}
