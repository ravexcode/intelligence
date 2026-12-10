import { activeOrg } from "@/core/org";
import type { Permission, Role } from "@/core/types";

/**
 * UI-only mirror of ../backend/src/auth/permissions.ts ROLE_PERMISSIONS.
 * It decides what to show or disable; the API stays the authority and a 403
 * must always be handled.
 *
 * Where the role comes from: GET /v1/orgs returns each org with the caller's
 * org `role`; that object becomes the active org (core/org.ts). GET /v1/me has
 * no role. Inside a project the backend uses the lower of org role and project
 * role (auth/authorize.ts), but no endpoint returns the caller's project role,
 * so the UI can only use the org role and may show an action that ends in 403.
 */

export const ALL_PERMISSIONS: readonly Permission[] = [
  "org:read",
  "org:manage",
  "project:create",
  "project:read",
  "project:manage",
  "repo:manage",
  "issue:read",
  "issue:write",
  "workflow:read",
  "workflow:run",
  "review:request",
  "review:decide",
  "services:read",
  "services:manage",
  "audit:read",
  "mcp:manage",
];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  owner: new Set(ALL_PERMISSIONS),
  developer: new Set<Permission>([
    "org:read",
    "project:read",
    "repo:manage",
    "issue:read",
    "issue:write",
    "workflow:read",
    "workflow:run",
    "review:request",
    "services:read",
  ]),
  reviewer: new Set<Permission>([
    "org:read",
    "project:read",
    "issue:read",
    "workflow:read",
    "review:request",
    "review:decide",
    "services:read",
  ]),
  viewer: new Set<Permission>(["org:read", "project:read", "issue:read", "workflow:read", "services:read"]),
};

/** Lower rank = fewer privileges (backend ROLE_RANK). */
export const ROLE_RANK: Record<Role, number> = { viewer: 0, reviewer: 1, developer: 2, owner: 3 };

export function can(role: Role | null | undefined, perm: Permission): boolean {
  return !!role && ROLE_PERMISSIONS[role].has(perm);
}

/** Lowest role that grants `perm`, for "necesitas rol X" explanations. */
export function minimumRoleFor(perm: Permission): Role {
  const roles: Role[] = ["viewer", "reviewer", "developer", "owner"];
  return roles.find((r) => ROLE_PERMISSIONS[r].has(perm)) ?? "owner";
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  developer: "Developer",
  reviewer: "Reviewer",
  viewer: "Viewer",
};

/** Current org role, or null without an active org. Reactive in components. */
export function useRole(): Role | null {
  return activeOrg.value?.role ?? null;
}

/** Whether the current org role allows `perm`. Reactive in components. */
export function useCan(perm: Permission): boolean {
  return can(activeOrg.value?.role, perm);
}
