import { signal } from "@preact/signals";
import { onOrgChange, registerDrafts } from "@/core";

/**
 * Create-issue drafts per project, in memory only. They survive the view
 * unmounting (e.g. a 401 sends the user to /login and back) and are cleared on
 * success, on discard and when the active organization changes.
 */

export interface IssueDraft {
  title: string;
  body: string;
  repoId: string;
  assigneeUserId: string;
}

export const EMPTY_DRAFT: IssueDraft = { title: "", body: "", repoId: "", assigneeUserId: "" };

export const issueDrafts = signal<Record<string, IssueDraft>>({});

export function getDraft(projectId: string): IssueDraft {
  return issueDrafts.value[projectId] ?? EMPTY_DRAFT;
}

export function saveDraft(projectId: string, draft: IssueDraft): void {
  issueDrafts.value = { ...issueDrafts.value, [projectId]: draft };
}

export function clearDraft(projectId: string): void {
  if (!(projectId in issueDrafts.value)) return;
  const next = { ...issueDrafts.value };
  delete next[projectId];
  issueDrafts.value = next;
}

registerDrafts("issues", {
  read: () => issueDrafts.peek(),
  write: (d) => {
    issueDrafts.value = d as Record<string, IssueDraft>;
  },
});

let registered = false;
/** Called by the views; idempotent. Org change drops every draft. */
export function registerIssueStore(): void {
  if (registered) return;
  registered = true;
  onOrgChange(() => {
    issueDrafts.value = {};
  });
}

/** Test helper. */
export function resetIssueStore(): void {
  issueDrafts.value = {};
  registered = false;
}
