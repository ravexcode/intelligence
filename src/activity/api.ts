import { activeOrgId, apiRequest, can, activeOrg, usePaginated, MAX_PAGE_SIZE, type AuditEntry, type Page } from "@/core";

/**
 * Audit data layer. Contract: ../backend/src/audit/router.ts. The log is per
 * organization, requires `audit:read` (Owner) and has no filters: project and
 * issue filters apply on the client over the pages loaded so far.
 */

export const auditKey = (orgId: string) => `org:${orgId}:audit`;

/** Disabled (stays "loading") without `audit:read`: check the role before rendering it. */
export function useAudit() {
  const orgId = activeOrgId.value;
  const allowed = can(activeOrg.value?.role, "audit:read");
  return usePaginated<AuditEntry>(orgId && allowed ? auditKey(orgId) : null, (cursor, signal) =>
    apiRequest<Page<AuditEntry>>("GET", `/orgs/${encodeURIComponent(orgId ?? "")}/audit`, {
      query: { limit: MAX_PAGE_SIZE, cursor },
      signal,
    }),
  );
}

export interface AuditFilters {
  /** Target type ("issue", "review"...) or "" for any. */
  type: string;
  /** Surface ("api", "zed", "mcp"...) or "" for any. */
  surface: string;
}

export function filterAudit(items: readonly AuditEntry[], projectId: string, f: AuditFilters): AuditEntry[] {
  return items.filter(
    (e) => e.projectId === projectId && (!f.type || e.targetType === f.type) && (!f.surface || e.surface === f.surface),
  );
}

/** Entries about one issue: the issue itself and its reviews (metadata.issueId). */
export function auditOfIssue(items: readonly AuditEntry[], issueId: string): AuditEntry[] {
  return items.filter((e) => e.targetId === issueId || e.metadata.issueId === issueId);
}
