import { Injectable, NotFoundException } from '@nestjs/common';
import type { IssueStatus, Origin, Prisma } from '@intelligence/database';
import { requireOrgRole } from '../../common/access/org-access.js';
import { audit } from '../../common/audit/audit.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { TenantService, type Tx } from '../../common/database/tenant.service.js';
import { toPage, type Page } from '../../common/http/params.js';
import type {
  CreateProjectInput,
  ListProjectsQuery,
  ProjectResponse,
  UpdateProjectInput,
} from './projects.schemas.js';

const OPEN: IssueStatus[] = ['open', 'in_progress', 'in_review'];

@Injectable()
export class ProjectsService {
  constructor(private readonly tenant: TenantService) {}

  list(
    user: AuthUser,
    organizationId: string,
    query: ListProjectsQuery,
  ): Promise<Page<ProjectResponse>> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'read');
      const rows = await tx.project.findMany({
        where: { organizationId, ...(query.cursor ? { id: { lt: query.cursor } } : {}) },
        orderBy: { id: 'desc' },
        take: query.limit + 1,
        include: projectCounts,
      });
      return toPage(rows, query.limit, toResponse);
    });
  }

  get(user: AuthUser, organizationId: string, projectId: string): Promise<ProjectResponse> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'read');
      return toResponse(await findProject(tx, organizationId, projectId));
    });
  }

  create(
    user: AuthUser,
    organizationId: string,
    input: CreateProjectInput,
    origin: Origin,
  ): Promise<ProjectResponse> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'write');
      const project = await tx.project.create({
        data: { organizationId, name: input.name, description: input.description ?? null },
        include: projectCounts,
      });
      await audit(tx, {
        organizationId,
        actorId: user.id,
        action: 'project.created',
        entityType: 'project',
        entityId: project.id,
        origin,
      });
      return toResponse(project);
    });
  }

  update(
    user: AuthUser,
    organizationId: string,
    projectId: string,
    input: UpdateProjectInput,
    origin: Origin,
  ): Promise<ProjectResponse> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'write');
      await findProject(tx, organizationId, projectId);
      const project = await tx.project.update({
        where: { id: projectId },
        data: input,
        include: projectCounts,
      });
      await audit(tx, {
        organizationId,
        actorId: user.id,
        action: 'project.updated',
        entityType: 'project',
        entityId: projectId,
        origin,
        metadata: { fields: Object.keys(input) },
      });
      return toResponse(project);
    });
  }

  remove(user: AuthUser, organizationId: string, projectId: string, origin: Origin): Promise<void> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'admin');
      await findProject(tx, organizationId, projectId);
      await tx.issue.deleteMany({ where: { projectId } });
      await tx.project.delete({ where: { id: projectId } });
      await audit(tx, {
        organizationId,
        actorId: user.id,
        action: 'project.deleted',
        entityType: 'project',
        entityId: projectId,
        origin,
      });
    });
  }
}

const projectCounts = {
  _count: { select: { repos: true, issues: { where: { status: { in: OPEN } } } } },
} satisfies Prisma.ProjectInclude;

async function findProject(tx: Tx, organizationId: string, projectId: string) {
  const project = await tx.project.findFirst({
    where: { id: projectId, organizationId },
    include: projectCounts,
  });
  if (!project) throw new NotFoundException('Project not found.');
  return project;
}

type ProjectRow = Awaited<ReturnType<typeof findProject>>;

function toResponse(project: ProjectRow): ProjectResponse {
  return {
    id: project.id,
    organizationId: project.organizationId,
    name: project.name,
    description: project.description,
    repoCount: project._count.repos,
    openIssueCount: project._count.issues,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}
