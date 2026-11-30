import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { OrgRole } from '@intelligence/database';
import type { Tx } from '../database/tenant.service.js';

/** Who may do what inside an organization (mirrors the RLS policies in the database). */
export const ROLES = {
  read: ['owner', 'developer', 'reviewer', 'viewer'],
  write: ['owner', 'developer'],
  review: ['owner', 'developer', 'reviewer'],
  audit: ['owner', 'reviewer'],
  admin: ['owner'],
} as const satisfies Record<string, readonly OrgRole[]>;

export type Permission = keyof typeof ROLES;

/**
 * Checks the caller's role in `organizationId` inside a tenant transaction.
 * - Not a member -> 404 (never reveal that another organization exists).
 * - Member without the permission -> 403 with a message that says why.
 * RLS enforces the same rules again in Postgres.
 */
export async function requireOrgRole(
  tx: Tx,
  organizationId: string,
  userId: string,
  permission: Permission,
): Promise<OrgRole> {
  const membership = await tx.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { role: true },
  });
  if (!membership) throw new NotFoundException('Organization not found.');
  if (!(ROLES[permission] as readonly OrgRole[]).includes(membership.role)) {
    throw new ForbiddenException(`Your role (${membership.role}) does not allow this action.`);
  }
  return membership.role;
}
