import type { Repo } from "@/core";

/** URL helpers and labels shared by the issues views (no component code, keeps chunks small). */

export const projectBase = (projectId: string) => `/projects/${encodeURIComponent(projectId)}`;

export const issueHref = (projectId: string, issueId: string) =>
  `${projectBase(projectId)}/issues/${encodeURIComponent(issueId)}`;

/** First 8 chars of a UUID for compact display; show the full id in `title`. */
export const shortId = (id: string) => id.slice(0, 8);

export const repoLabel = (r: Pick<Repo, "owner" | "name">) => `${r.owner}/${r.name}`;
