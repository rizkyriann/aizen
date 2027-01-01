import type { ServiceData } from "./services.js";

export interface Resource {
  id: string;
  path: string;
  action: string;
  response: string;
  title: string;
  summary: string;
  links: readonly string[];
  requires: readonly string[];
  project?: typeof project;
  service?: ServiceData;
}

// All identities, dates and activity below are fictional and local to this fixture.
const project = {
  id: "project_orchid",
  name: "Orchid",
  milestone: "Spring collection",
  status: "In review",
  reviewDate: "2026-03-18"
} as const;

export const orchid: readonly Resource[] = [
  {
    id: "res_docs", path: "/internal", action: "open_docs", response: "docs_index",
    title: "Project handbook",
    summary: "The catalog groups projects by collection and review status.",
    links: ["res_catalog"], requires: []
  },
  {
    id: "res_catalog", path: "/internal/catalog", action: "open_catalog", response: "catalog_index",
    title: "Project catalog", project,
    summary: "One project is awaiting editorial review in the Spring collection.",
    links: ["res_project"], requires: []
  },
  {
    id: "res_project", path: "/internal/project", action: "view_project", response: "project_summary",
    title: "Orchid project brief", project,
    summary: "A field guide to flowering seasons. The illustrated edition is ready for review.",
    links: ["res_activity"], requires: []
  },
  {
    id: "res_activity", path: "/internal/activity", action: "view_activity", response: "activity_summary",
    title: "Orchid activity", project,
    summary: "2026-03-16: Illustrations added. 2026-03-18: Editorial review opened.",
    links: ["res_review"], requires: []
  },
  {
    id: "res_review", path: "/internal/review", action: "open_review", response: "review_summary",
    title: "Orchid review notes", project,
    summary: "Illustration captions checked. Final editorial sign-off is pending.",
    links: ["res_project"], requires: []
  }
];
