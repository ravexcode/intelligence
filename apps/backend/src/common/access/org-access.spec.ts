import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { Tx } from '../database/tenant.service.js';
import { requireOrgRole } from './org-access.js';

function txWithRole(role: string | null): Tx {
  return {
    organizationMember: { findUnique: vi.fn().mockResolvedValue(role ? { role } : null) },
  } as unknown as Tx;
}

describe('requireOrgRole', () => {
  it('hides other organizations behind a 404', async () => {
    await expect(requireOrgRole(txWithRole(null), 'org', 'user', 'read')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it.each([
    ['viewer', 'read', true],
    ['viewer', 'write', false],
    ['reviewer', 'review', true],
    ['reviewer', 'write', false],
    ['developer', 'write', true],
    ['developer', 'admin', false],
    ['owner', 'admin', true],
  ] as const)('%s -> %s = %s', async (role, permission, allowed) => {
    const check = requireOrgRole(txWithRole(role), 'org', 'user', permission);
    if (allowed) await expect(check).resolves.toBe(role);
    else await expect(check).rejects.toBeInstanceOf(ForbiddenException);
  });
});
