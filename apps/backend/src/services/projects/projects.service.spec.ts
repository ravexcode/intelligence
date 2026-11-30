import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProjectsService } from './projects.service.js';

const OWNER = '00000000-0000-4000-8000-000000000001';
const row = (id: string) => ({
  id,
  ownerId: OWNER,
  name: `Project ${id}`,
  description: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
});

describe('ProjectsService', () => {
  let service: ProjectsService;
  const prisma = {
    project: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [ProjectsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(ProjectsService);
  });

  it('scopes list queries by owner and returns a next cursor when there are more rows', async () => {
    prisma.project.findMany.mockResolvedValue([row('c'), row('b'), row('a')]);

    const page = await service.list(OWNER, { limit: 2 });

    expect(prisma.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ownerId: OWNER }, take: 3 }),
    );
    expect(page.items.map((p) => p.id)).toEqual(['c', 'b']);
    expect(page.nextCursor).toBe('b');
  });

  it('returns no cursor on the last page', async () => {
    prisma.project.findMany.mockResolvedValue([row('a')]);
    const page = await service.list(OWNER, { limit: 2 });
    expect(page.nextCursor).toBeNull();
  });

  it('throws NotFound for a project the caller does not own', async () => {
    prisma.project.findFirst.mockResolvedValue(null);
    await expect(service.get(OWNER, 'x')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.project.findFirst).toHaveBeenCalledWith({ where: { id: 'x', ownerId: OWNER } });
  });

  it('maps rows to the public response shape (no ownerId leak)', async () => {
    prisma.project.create.mockResolvedValue(row('n'));
    const created = await service.create(OWNER, { name: 'n' });
    expect(created).not.toHaveProperty('ownerId');
    expect(created.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('updates and deletes with an owner-scoped where clause', async () => {
    prisma.project.update.mockResolvedValue(row('u'));
    await service.update(OWNER, 'u', { name: 'new' });
    expect(prisma.project.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u', ownerId: OWNER } }),
    );

    await service.remove(OWNER, 'u');
    expect(prisma.project.delete).toHaveBeenCalledWith({ where: { id: 'u', ownerId: OWNER } });
  });
});
