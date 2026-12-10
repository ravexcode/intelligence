import { signal } from "@preact/signals";
import type { OrgDraft, ProjectDraft, RepoDraft } from "@/onboarding/validation";

/**
 * Onboarding drafts and progress, in memory only (module signals). They
 * survive the view unmounting (e.g. a 401 that sends the user to /login inside
 * the same tab) but not a page reload. Nothing here is written to storage.
 */

export const orgDraft = signal<OrgDraft & { slugEdited: boolean }>({ name: "", slug: "", slugEdited: false });
export const projectDraft = signal<ProjectDraft>({ name: "", description: "" });
export const repoDraft = signal<RepoDraft>({ owner: "", name: "", installationId: "" });

export interface OnboardingProgress {
  orgId: string;
  projectId: string;
  projectName: string;
  /** "owner/name" once connected. */
  repo: string | null;
  /** Repo step finished: connected or skipped. */
  repoDone: boolean;
}

/** Project created during this onboarding, tied to the org it belongs to. */
export const progress = signal<OnboardingProgress | null>(null);

/** Drafts that belong to one org. Cleared when the active org changes. */
export function resetOrgScopedDrafts(): void {
  projectDraft.value = { name: "", description: "" };
  repoDraft.value = { owner: "", name: "", installationId: "" };
}

/** Test helper and "start over". */
export function resetOnboarding(): void {
  orgDraft.value = { name: "", slug: "", slugEdited: false };
  resetOrgScopedDrafts();
  progress.value = null;
}
