import { signal } from "@preact/signals";
import { onOrgChange, registerDrafts } from "@/core";

/**
 * Drafts of the projects forms, kept in memory (never in storage) so what the
 * user typed survives a failed send or an expired session (the login round
 * trip stays inside the SPA). Cleared on success and on org change.
 */

export interface ProjectDraft {
  name: string;
  description: string;
}

export interface RepoDraft {
  owner: string;
  name: string;
  installationId: string;
}

export const emptyProjectDraft = (): ProjectDraft => ({ name: "", description: "" });
export const emptyRepoDraft = (): RepoDraft => ({ owner: "", name: "", installationId: "" });

export const projectDraft = signal<ProjectDraft>(emptyProjectDraft());
/** Connect-repo drafts by project id. */
export const repoDrafts = signal<Record<string, RepoDraft>>({});

export function resetProjectsStore(): void {
  projectDraft.value = emptyProjectDraft();
  repoDrafts.value = {};
}

onOrgChange(() => resetProjectsStore());

registerDrafts("projects.repo", {
  read: () => repoDrafts.peek(),
  write: (d) => {
    repoDrafts.value = d as Record<string, RepoDraft>;
  },
});

registerDrafts("projects.create", {
  read: () => (projectDraft.peek().name || projectDraft.peek().description ? { draft: projectDraft.peek() } : {}),
  write: (d) => {
    projectDraft.value = (d.draft as ProjectDraft | undefined) ?? emptyProjectDraft();
  },
});
