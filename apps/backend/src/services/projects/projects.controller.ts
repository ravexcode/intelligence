import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser } from '../../common/auth/decorators.js';
import {
  createProjectSchema,
  listProjectsQuerySchema,
  projectIdSchema,
  updateProjectSchema,
  type CreateProject,
  type ListProjectsQuery,
  type UpdateProject,
} from './projects.schemas.js';
import { ProjectsService } from './projects.service.js';

/** HTTP only: parse/validate input, call one service method, pick the status code. */
@ApiTags('projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: listProjectsQuerySchema }) query: ListProjectsQuery,
  ) {
    return this.projects.list(user.id, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', { schema: projectIdSchema }) id: string) {
    return this.projects.get(user.id, id);
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } }) // writes are cheaper to abuse: tighter budget
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createProjectSchema }) body: CreateProject,
  ) {
    return this.projects.create(user.id, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: projectIdSchema }) id: string,
    @Body({ schema: updateProjectSchema }) body: UpdateProject,
  ) {
    return this.projects.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: projectIdSchema }) id: string,
  ) {
    await this.projects.remove(user.id, id);
  }
}
