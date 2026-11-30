import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import type { Origin } from '@intelligence/database';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/decorators.js';
import { ClientOrigin } from '../../common/http/client-origin.js';
import { uuidParam } from '../../common/http/params.js';
import {
  createProjectSchema,
  listProjectsQuerySchema,
  updateProjectSchema,
  type CreateProjectInput,
  type ListProjectsQuery,
  type UpdateProjectInput,
} from './projects.schemas.js';
import { ProjectsService } from './projects.service.js';

@ApiTags('projects')
@ApiBearerAuth()
@Controller('organizations/:orgId/projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Query({ schema: listProjectsQuerySchema }) query: ListProjectsQuery,
  ) {
    return this.projects.list(user, orgId, query);
  }

  @Post()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  create(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Body({ schema: createProjectSchema }) body: CreateProjectInput,
    @ClientOrigin() origin: Origin,
  ) {
    return this.projects.create(user, orgId, body, origin);
  }

  @Get(':projectId')
  get(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Param('projectId', { schema: uuidParam }) projectId: string,
  ) {
    return this.projects.get(user, orgId, projectId);
  }

  @Patch(':projectId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Param('projectId', { schema: uuidParam }) projectId: string,
    @Body({ schema: updateProjectSchema }) body: UpdateProjectInput,
    @ClientOrigin() origin: Origin,
  ) {
    return this.projects.update(user, orgId, projectId, body, origin);
  }

  @Delete(':projectId')
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('orgId', { schema: uuidParam }) orgId: string,
    @Param('projectId', { schema: uuidParam }) projectId: string,
    @ClientOrigin() origin: Origin,
  ) {
    return this.projects.remove(user, orgId, projectId, origin);
  }
}
