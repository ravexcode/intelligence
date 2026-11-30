import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Origin, Prisma } from '@intelligence/database';
import { requireOrgRole } from '../../common/access/org-access.js';
import { audit } from '../../common/audit/audit.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { TenantService, type Tx } from '../../common/database/tenant.service.js';
import { toPage, type Page } from '../../common/http/params.js';
import { assertProject } from '../repos/repos.service.js';
import type {
  CreateIssueInput,
  IssueResponse,
  ListIssuesQuery,
  UpdateIssueInput,
} from './issues.schemas.js';

const userRef = { select: { id: true, username: true, avatarUrl: true } } as const;
const issueInclude = {
  repo: { select: { id: true, fullName: true } },
  createdBy: userRef,
  assignee: userRef,
} as const satisfies Prisma.IssueInclude;

@Injectable()
export class IssuesService {
  constructor(private readonly tenant: TenantService) {}

  list(
    user: AuthUser,
    organizationId: string,
    projectId: string,
    query: ListIssuesQuery,
  ): Promise<Page<IssueResponse>> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'read');
      await assertProject(tx, organizationId, projectId);
      const rows = await tx.issue.findMany({
        where: {
          organizationId,
          projectId,
          ...(query.repoId ? { repoId: query.repoId } : {}),
          ...(query.status ? { status: query.status } : {}),
          ...(query.assigneeId
            ? { assigneeId: query.assigneeId === 'none' ? null : query.assigneeId }
            : {}),
          ...(query.cursor ? { id: { lt: query.cursor } } : {}),
        },
        orderBy: { id: 'desc' },
        take: query.limit + 1,
        include: issueInclude,
      });
      return toPage(rows, query.limit, toResponse);
    });
  }

  get(user: AuthUser, organizationId: string, issueId: string): Promise<IssueResponse> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'read');
      return toResponse(await findIssue(tx, organizationId, issueId));
    });
  }

  create(
    user: AuthUser,
    organizationId: string,
    projectId: string,
    input: CreateIssueInput,
    origin: Origin,
  ): Promise<IssueResponse> {
    return this.tenant.run(user, async (tx) => {
      await requireOrgRole(tx, organizationId, user.id, 'write');
      await assertProject(tx, organizationId, projectId);
      const repo = await tx.repo.findFirst({
        where: { id: input.repoId, projectId, organizationId },
        select: { id: true },
      });
      if (!repo) throw new BadRequestException('That repository is not linked to this project.');
      if (input.assigneeId) await assertMember(tx, organizationId, input.assigneeId);

      const issue = await tx.issue.create({
        data: {
          organizationId,
          projectId,
          repoId: input.repoId,
          title: input.title,
          body: input.body ?? null,
          assigneeId: input.assigneeId ?? null,
          createdById: user.id,
          origin,
        },
        include: issueInclude,
      });
      await audit(tx, {
        organizationId,
        actorId: user.id,
        action: 'issue.created',
        entityType: 'issue',
        entityId: issue.id,
        origin,
        metadata: { projectId, repoId: input.repoId },
      });
      return toResponse(issue);
    });
  }

  update(
    user: AuthUser,
    organizationId: string,
    issueId: string,
    input: UpdateIssueInput,
    origin: Origin,
  ): Promise<IssueResponse> {
    return this.tenant.run(user, async (tx) => {
      // Reviewers may move status (review gate); editing content needs write access.
      const contentChange =
        input.title !== undefined || input.body !== undefined || input.assigneeId !== undefined;
      await requireOrgRole(tx, organizationId, user.id, contentChange ? 'write' : 'review');
      const before = await findIssue(tx, organizationId, issueId);
      if (input.assigneeId) await assertMember(tx, organizationId, input.assigneeId);

      const issue = await tx.issue.update({
        where: { id: issueId },
        data: input,
        include: issueInclude,
      });
      await audit(tx, {
        organizationId,
        actorId: user.id,
        action:
          input.status && input.status !== before.status ? 'issue.status_changed' : 'issue.updated',
        entityType: 'issue',
        entityId: issueId,
        origin,
        metadata: {
          fields: Object.keys(input),
          ...(input.status ? { from: before.status, to: input.status } : {}),
        },
      });
      return toResponse(issue);
    });
  }
}

async function findIssue(tx: Tx, organizationId: string, issueId: string) {
  const issue = await tx.issue.findFirst({
    where: { id: issueId, organizationId },
    include: issueInclude,
  });
  if (!issue) throw new NotFoundException('Issue not found.');
  return issue;
}

async function assertMember(tx: Tx, organizationId: string, userId: string): Promise<void> {
  const member = await tx.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { userId: true },
  });
  if (!member) throw new BadRequestException('The assignee must be a member of this organization.');
}

type IssueRow = Awaited<ReturnType<typeof findIssue>>;

function toResponse(issue: IssueRow): IssueResponse {
  return {
    id: issue.id,
    organizationId: issue.organizationId,
    projectId: issue.projectId,
    repo: issue.repo,
    title: issue.title,
    body: issue.body,
    status: issue.status,
    origin: issue.origin,
    externalNumber: issue.externalNumber,
    createdBy: issue.createdBy,
    assignee: issue.assignee,
    createdAt: issue.createdAt.toISOString(),
    updatedAt: issue.updatedAt.toISOString(),
  };
}
