# 09 · Synthetic scenario library

[PRD](../PRD.md) · [Package API](package-api.md) · [Policy](adaptive-policy.md) · [Compatibility](compatibility-and-conflict-management.md)

**Status:** one proposed built-in fixture set, `orchid-v1`. It demonstrates coherent local behavior without live services or generated content.

## Fictional environment

Orchid is a fictional project with a catalog entry, a summary, a short activity history and a review page. All references use `project_orchid`. Its status, milestone dates and relationships must agree across views. A fixed set of synthetic objects supplies the entire environment. A review page displays a prepared summary; it does not submit, approve or modify a real project.

The application owner reserves the paths first. In the examples the namespace is `/internal`. The installed manifest defines five exact GET entries. No path is enabled by installation alone.

| Resource ID | Path | Fixed action | Default response | Optional adaptive variant |
|---|---|---|---|---|
| `res_docs` | `/internal` | `open_docs` | `docs_index` | None |
| `res_catalog` | `/internal/catalog` | `open_catalog` | `catalog_index` | None |
| `res_project` | `/internal/project` | `view_project` | `project_summary` | `project_context` |
| `res_activity` | `/internal/activity` | `view_activity` | `activity_summary` | None |
| `res_review` | `/internal/review` | `open_review` | `review_summary` | `review_context` |

## Relationships and navigation

```mermaid
flowchart LR
    I[Index] --> C[Catalog]
    C --> P[Project Orchid]
    P --> A[Activity]
    A --> R[Review]
    R --> P
```

All navigation in this diagram is optional and uses registered resource IDs. Each request selects exactly one view. There are no automatic redirects, background requests, forced loops or links to the main application. The renderer resolves an optional link only if its destination is active in the same scope. If only the index and catalog are approved, the catalog still renders without a project link. Removal of a required dependency withholds the dependent view.

## Manifest contract

Example entry, expressed as design data:

```json
{
  "resource_id": "res_project",
  "method": "GET",
  "path": "/internal/project",
  "object_id": "project_orchid",
  "action": "view_project",
  "default_response": "project_summary",
  "variants": ["project_context"],
  "optional_links": ["res_activity"],
  "required_resources": []
}
```

- The versioned manifest owns resource IDs, path keys, synthetic object identities, actions, default responses and permitted variants. IDs are bounded ASCII codes. Exactly one entry owns a method/path pair within a trusted scope.
- A required or optional reference must exist in the installed manifest. A missing definition is a validation error. A defined resource withheld by a local reservation is a separate case handled during registry compilation.
- Static mode uses fixed content. Linked mode adds approved relationships and optional bounded navigation context. Adaptive mode may select a declared variant of the current resource. All modes share the same fictional facts and ownership constraints.
- Use reviewed local text or data with safe output encoding. No executable input, remote assets, prompt instructions, real secrets, simulated credential collection, shell, arbitrary database interpreter or free-form submission form.
- Prepare bounded responses before serving. Count every variant toward the [fixture budget](system-architecture.md). No request can create additional entries.

## Fixture review

1. Record the fixture author, version and synthetic provenance. Exclude production exports, internal hostnames and copied customer records.
2. Check object identity, status and date consistency across all views. Assert every approved link resolves to the expected resource.
3. Run the same checks with partial reservations, conflicting paths and an empty registry. No rendered link may lead into an application route.
4. Exercise the scenario with external I/O disabled. Verify cookie, cache, size and shutdown behavior.
5. Compare the fixture versions in the trial plan. Updating the scenario midway through a comparison invalidates matching.

The scenario is a local simulation. It produces no ATT&CK classification or assertion of real-world behavior. The lab's success verifier belongs to the separate main test application.
