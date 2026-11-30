import { Injectable, NotFoundException } from '@nestjs/common';
import type { Project } from '@intelligence/database';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  CreateProject,
  ListProjectsQuery,
  ProjectPage,
  ProjectResponse,
  UpdateProject,
} from './projects.schemas.js';

/**
 * Business rules for projects. Knows nothing about HTTP.
 * Every query is scoped by `ownerId`: a user can never read or touch another user's rows.
 */
@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ownerId: string, { limit, cursor }: ListProjectsQuery): Promise<ProjectPage> {
    // UUIDv7 ids are time-ordered, so `id` desc == newest first and makes a stable cursor.
    const rows = await this.prisma.project.findMany({
      where: { ownerId, ...(cursor ? { id: { lt: cursor } } : {}) },
      orderBy: { id: 'desc' },
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const items = (hasMore ? rows.slice(0, limit) : rows).map(toResponse);
    return { items, nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null };
  }

  async get(ownerId: string, id: string): Promise<ProjectResponse> {
    const project = await this.prisma.project.findFirst({ where: { id, ownerId } });
    if (!project) throw new NotFoundException('Project not found.');
    return toResponse(project);
  }

  async create(ownerId: string, input: CreateProject): Promise<ProjectResponse> {
    const project = await this.prisma.project.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        // The profile row is created on first use (id = Supabase auth user id).
        owner: { connectOrCreate: { where: { id: ownerId }, create: { id: ownerId } } },
      },
    });
    return toResponse(project);
  }

  async update(ownerId: string, id: string, input: UpdateProject): Promise<ProjectResponse> {
    // `where` includes ownerId: a foreign id behaves exactly like a missing one (P2025 -> 404).
    const project = await this.prisma.project.update({
      where: { id, ownerId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
      },
    });
    return toResponse(project);
  }

  async remove(ownerId: string, id: string): Promise<void> {
    await this.prisma.project.delete({ where: { id, ownerId } });
  }
}

function toResponse(project: Project): ProjectResponse {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}
