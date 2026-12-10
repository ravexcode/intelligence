import { activeOrgId, currentUser } from "@/core";

/**
 * Saved issue filters, one set per user, organization and project. They are
 * UI preferences kept in localStorage: a status, two ids and the search text.
 * Never a token nor anything the API returned about an issue.
 */

export interface SavedFilters {
  status: string;
  repo: string;
  assignee: string;
  q: string;
}

const FIELDS = ["status", "repo", "assignee", "q"] as const;

function keyFor(projectId: string): string | null {
  const userId = currentUser.peek()?.id;
  const orgId = activeOrgId.peek();
  return userId && orgId ? `intelligence.issue-filters:${userId}:${orgId}:${projectId}` : null;
}

export function loadFilters(projectId: string): SavedFilters | null {
  const key = keyFor(projectId);
  if (!key) return null;
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null") as Record<string, unknown> | null;
    if (!v || typeof v !== "object") return null;
    const text = (k: (typeof FIELDS)[number]) => (typeof v[k] === "string" ? (v[k] as string) : "");
    return { status: text("status"), repo: text("repo"), assignee: text("assignee"), q: text("q") };
  } catch {
    return null;
  }
}

/** False when the browser blocks storage. */
export function saveFilters(projectId: string, filters: SavedFilters): boolean {
  const key = keyFor(projectId);
  if (!key) return false;
  try {
    localStorage.setItem(key, JSON.stringify(filters));
    return true;
  } catch {
    return false;
  }
}

export const sameFilters = (a: SavedFilters, b: SavedFilters): boolean => FIELDS.every((f) => a[f] === b[f]);
