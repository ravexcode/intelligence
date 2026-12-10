import {
  activeOrgId,
  apiRequest,
  createDraftStore,
  getQueryData,
  invalidate,
  setQueryData,
  useMutation,
  usePaginated,
  useQuery,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  type AddMemberBody,
  type AddProjectMemberBody,
  type Member,
  type MemberRole,
  type Page,
  type Project,
  type ProjectMember,
} from "@/core";
import { issueKeys } from "@/issues/api";

/**
 * Settings data layer. Contract: ../backend/src/organizations/router.ts and
 * projects/router.ts (POST members). The API can add members but not change
 * a role, remove anyone or list who has access to a project.
 */

const enc = encodeURIComponent;

export const settingsKeys = {
  members: (orgId: string) => `org:${orgId}:settings:members`,
  projects: (orgId: string) => `org:${orgId}:settings:projects`,
};

export function useMembers() {
  const orgId = activeOrgId.value;
  return usePaginated<Member>(orgId ? settingsKeys.members(orgId) : null, (cursor, signal) =>
    apiRequest<Page<Member>>("GET", `/orgs/${enc(orgId ?? "")}/members`, { query: { limit: DEFAULT_PAGE_SIZE, cursor }, signal }),
  );
}

/** Projects to give access to (first page, up to 100). */
export function useProjectOptions() {
  const orgId = activeOrgId.value;
  return useQuery<Page<Project>>(orgId ? settingsKeys.projects(orgId) : null, (signal) =>
    apiRequest<Page<Project>>("GET", `/orgs/${enc(orgId ?? "")}/projects`, { query: { limit: MAX_PAGE_SIZE }, signal }),
  );
}

export function useAddMember() {
  const orgId = activeOrgId.value;
  return useMutation<AddMemberBody, Member>(
    (body, ctx) => apiRequest<Member>("POST", `/orgs/${enc(orgId ?? "")}/members`, { body, idempotencyKey: ctx.idempotencyKey }),
    {
      onSuccess: (member) => {
        if (!orgId) return;
        const key = settingsKeys.members(orgId);
        if (getQueryData<Page<Member>>(key)) {
          setQueryData<Page<Member>>(key, (prev) => ({
            items: [member, ...(prev?.items ?? []).filter((m) => m.id !== member.id)],
            nextCursor: prev?.nextCursor ?? null,
          }));
        }
        invalidate(issueKeys.members(orgId)); // logins shown across the app
      },
    },
  );
}

export type ProjectAccess = AddProjectMemberBody & { projectId: string };

export function useAddProjectMember() {
  const orgId = activeOrgId.value;
  return useMutation<ProjectAccess, ProjectMember>(({ projectId, ...body }, ctx) =>
    apiRequest<ProjectMember>("POST", `/orgs/${enc(orgId ?? "")}/projects/${enc(projectId)}/members`, {
      body,
      idempotencyKey: ctx.idempotencyKey,
    }),
  );
}

// ---------------------------------------------------------------- forms

export interface MemberDraft {
  /** GitHub login or email. */
  who: string;
  role: MemberRole;
}
export interface AccessDraft {
  projectId: string;
  userId: string;
  role: MemberRole;
}
export const memberDrafts = createDraftStore<MemberDraft>("settings.member", { who: "", role: "developer" });
export const accessDrafts = createDraftStore<AccessDraft>("settings.access", { projectId: "", userId: "", role: "developer" });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** AddMemberBody takes exactly one of login or email; the "@" decides which. */
export function toMemberBody(d: MemberDraft): AddMemberBody {
  const who = d.who.trim();
  return who.includes("@") ? { email: who, role: d.role } : { githubLogin: who, role: d.role };
}

export function validateWho(value: string): string | undefined {
  const who = value.trim();
  if (!who) return "Escribe un usuario de GitHub o un correo.";
  if (who.includes("@")) return who.length > 254 || !EMAIL_RE.test(who) ? "Escribe un correo válido." : undefined;
  return who.length > 39 || !/^[A-Za-z0-9-]+$/.test(who) ? "Un usuario de GitHub usa letras, números y guiones (máximo 39)." : undefined;
}
