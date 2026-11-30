import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Origin, Repo } from '@intelligence/database';
import { requireOrgRole } from '../../common/access/org-access.js';
import { audit } from '../../common/audit/audit.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { TenantService, type Tx } from '../../common/database/tenant.service.js';
import type { LinkRepoInput, RepoResponse } from './repos.schemas.js';

@Injectable()
export class ReposService {
  constructor(private readonly tenant: TenantService) {}

  list(user: AuthUser, organizationId: string, projectId: string): Promise<RepoResponse[]> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'read');
      await assertProject(tx, organizationId, projectId);
      const repos = await tx.repo.findMany({
        where: { organizationId, projectId },
        orderBy: { fullName: 'asc' },
      });
      return repos.map(toResponse);
    });
  }

  link(
    user: AuthUser,
    organizationId: string,
    projectId: string,
    input: LinkRepoInput,
    origin: Origin,
  ): Promise<RepoResponse> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'write');
      await assertProject(tx, organizationId, projectId);
      const duplicate = await tx.repo.findFirst({
        where: { projectId, provider: 'github', externalId: input.externalId },
        select: { id: true },
      });
      if (duplicate)
        throw new ConflictException('This repository is already linked to the project.');
      const repo = await tx.repo.create({
        data: { ...input, organizationId, projectId, provider: 'github' },
      });
      await audit(tx, {
        organizationId,
        actorId: user.id,
        action: 'repo.linked',
        entityType: 'repo',
        entityId: repo.id,
        origin,
        metadata: { fullName: repo.fullName },
      });
      return toResponse(repo);
    });
  }

  unlink(
    user: AuthUser,
    organizationId: string,
    projectId: string,
    repoId: string,
    origin: Origin,
  ): Promise<void> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'admin');
      const repo = await tx.repo.findFirst({ where: { id: repoId, projectId, organizationId } });
      if (!repo) throw new NotFoundException('Repository not found.');
      if (await tx.issue.count({ where: { repoId } })) {
        throw new ConflictException('This repository still has issues. Close or move them first.');
      }
      await tx.repo.delete({ where: { id: repoId } });
      await audit(tx, {
        organizationId,
        actorId: user.id,
        action: 'repo.unlinked',
        entityType: 'repo',
        entityId: repoId,
        origin,
        metadata: { fullName: repo.fullName },
      });
    });
  }
}

export async function assertProject(
  tx: Tx,
  organizationId: string,
  projectId: string,
): Promise<void> {
  const project = await tx.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true },
  });
  if (!project) throw new NotFoundException('Project not found.');
}

function toResponse(repo: Repo): RepoResponse {
  return {
    id: repo.id,
    projectId: repo.projectId,
    provider: repo.provider,
    externalId: repo.externalId,
    fullName: repo.fullName,
    defaultBranch: repo.defaultBranch,
    connected: repo.installationId !== null,
    createdAt: repo.createdAt.toISOString(),
  };
}
