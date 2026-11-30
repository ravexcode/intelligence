import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Origin } from '@intelligence/database';
import { requireOrgRole } from '../../common/access/org-access.js';
import { audit } from '../../common/audit/audit.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { TenantService } from '../../common/database/tenant.service.js';
import type {
  AddMemberInput,
  CreateOrganizationInput,
  MemberResponse,
  OrganizationResponse,
} from './organizations.schemas.js';

@Injectable()
export class OrganizationsService {
  constructor(private readonly tenant: TenantService) {}

  list(user: AuthUser): Promise<OrganizationResponse[]> {
    return this.tenant.run(user, async (tx) => {
      const memberships = await tx.organizationMember.findMany({
        where: { userId: user.id },
        include: { organization: true },
        orderBy: { createdAt: 'asc' },
      });
      return memberships.map((m) => ({
        id: m.organization.id,
        slug: m.organization.slug,
        name: m.organization.name,
        plan: m.organization.plan,
        role: m.role,
        createdAt: m.organization.createdAt.toISOString(),
      }));
    });
  }

  get(user: AuthUser, organizationId: string): Promise<OrganizationResponse> {
    return this.tenant.run(user, async (tx) => {
      const role = await requireOrgRole(tx, organizationId, user.id, 'read');
      const org = await tx.organization.findUniqueOrThrow({ where: { id: organizationId } });
      return {
        id: org.id,
        slug: org.slug,
        name: org.name,
        plan: org.plan,
        role,
        createdAt: org.createdAt.toISOString(),
      };
    });
  }

  create(
    user: AuthUser,
    input: CreateOrganizationInput,
    origin: Origin,
  ): Promise<OrganizationResponse> {
    return this.tenant.run(user, async (tx) => {
      // The slug is global: check without revealing which organization owns it.
      const taken = await tx.$queryRaw<Array<{ taken: boolean }>>`
        SELECT app.slug_taken(${input.slug}) AS taken`;
      if (taken[0]?.taken) throw new ConflictException('That organization URL is already taken.');
      const org = await tx.organization.create({ data: { ...input, ownerId: user.id } });
      await tx.organizationMember.create({
        data: { organizationId: org.id, userId: user.id, role: 'owner' },
      });
      await audit(tx, {
        organizationId: org.id,
        actorId: user.id,
        action: 'organization.created',
        entityType: 'organization',
        entityId: org.id,
        origin,
      });
      return {
        id: org.id,
        slug: org.slug,
        name: org.name,
        plan: org.plan,
        role: 'owner',
        createdAt: org.createdAt.toISOString(),
      };
    });
  }

  members(user: AuthUser, organizationId: string): Promise<MemberResponse[]> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'read');
      const rows = await tx.organizationMember.findMany({
        where: { organizationId },
        include: { user: { select: { username: true, avatarUrl: true } } },
        orderBy: { createdAt: 'asc' },
      });
      return rows.map((m) => ({
        userId: m.userId,
        username: m.user.username,
        avatarUrl: m.user.avatarUrl,
        role: m.role,
        joinedAt: m.createdAt.toISOString(),
      }));
    });
  }

  /** Owners add EXISTING users (they must have signed in once). Invitations by email: Q2. */
  addMember(
    user: AuthUser,
    organizationId: string,
    input: AddMemberInput,
    origin: Origin,
  ): Promise<MemberResponse> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'admin');
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT app.user_id_by_username(${input.username}) AS id`;
      const memberId = rows[0]?.id;
      if (!memberId) throw new NotFoundException('No user with that username has signed in yet.');
      const exists = await tx.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId, userId: memberId } },
      });
      if (exists) throw new ConflictException('That user is already a member.');
      const member = await tx.organizationMember.create({
        data: { organizationId, userId: memberId, role: input.role },
        include: { user: { select: { username: true, avatarUrl: true } } },
      });
      await audit(tx, {
        organizationId,
        actorId: user.id,
        action: 'organization.member_added',
        entityType: 'user',
        entityId: memberId,
        origin,
        metadata: { role: input.role },
      });
      return {
        userId: member.userId,
        username: member.user.username,
        avatarUrl: member.user.avatarUrl,
        role: member.role,
        joinedAt: member.createdAt.toISOString(),
      };
    });
  }
}
