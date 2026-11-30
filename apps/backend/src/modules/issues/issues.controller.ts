import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { Origin } from '@intelligence/database';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/decorators.js';
import { ClientOrigin } from '../../common/http/client-origin.js';
import { uuidParam } from '../../common/http/params.js';
import {
  createIssueSchema,
  listIssuesQuerySchema,
  updateIssueSchema,
  type CreateIssueInput,
  type ListIssuesQuery,
  type UpdateIssueInput,
} from './issues.schemas.js';
import { IssuesService } from './issues.service.js';

@ApiTags('issues')
@ApiBearerAuth()
@Controller('organizations/:orgId')
export class IssuesController {
  constructor(private readonly issues: IssuesService) {}

  @Get('projects/:projectId/issues')
  list(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Param('projectId', { schema: uuidParam }) projectId: string,
    @Query({ schema: listIssuesQuerySchema }) query: ListIssuesQuery,
  ) {
    return this.issues.list(user, orgId, projectId, query);
  }

  @Post('projects/:projectId/issues')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  create(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Param('projectId', { schema: uuidParam }) projectId: string,
    @Body({ schema: createIssueSchema }) body: CreateIssueInput,
    @ClientOrigin() origin: Origin,
  ) {
    return this.issues.create(user, orgId, projectId, body, origin);
  }

  @Get('issues/:issueId')
  get(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Param('issueId', { schema: uuidParam }) issueId: string,
  ) {
    return this.issues.get(user, orgId, issueId);
  }

  @Patch('issues/:issueId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Param('issueId', { schema: uuidParam }) issueId: string,
    @Body({ schema: updateIssueSchema }) body: UpdateIssueInput,
    @ClientOrigin() origin: Origin,
  ) {
    return this.issues.update(user, orgId, issueId, body, origin);
  }
}
