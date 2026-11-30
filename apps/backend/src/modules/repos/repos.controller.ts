import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import type { Origin } from '@intelligence/database';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/decorators.js';
import { ClientOrigin } from '../../common/http/client-origin.js';
import { uuidParam } from '../../common/http/params.js';
import { linkRepoSchema, type LinkRepoInput } from './repos.schemas.js';
import { ReposService } from './repos.service.js';

@ApiTags('repos')
@ApiBearerAuth()
@Controller('organizations/:orgId/projects/:projectId/repos')
export class ReposController {
  constructor(private readonly repos: ReposService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Param('projectId', { schema: uuidParam }) projectId: string,
  ) {
    return this.repos.list(user, orgId, projectId);
  }

  @Post()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  link(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Param('projectId', { schema: uuidParam }) projectId: string,
    @Body({ schema: linkRepoSchema }) body: LinkRepoInput,
    @ClientOrigin() origin: Origin,
  ) {
    return this.repos.link(user, orgId, projectId, body, origin);
  }

  @Delete(':repoId')
  @HttpCode(204)
  unlink(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Param('projectId', { schema: uuidParam }) projectId: string,
    @Param('repoId', { schema: uuidParam }) repoId: string,
    @ClientOrigin() origin: Origin,
  ) {
    return this.repos.unlink(user, orgId, projectId, repoId, origin);
  }
}
