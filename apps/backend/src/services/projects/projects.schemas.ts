import { z } from 'zod';

export const projectIdSchema = z.uuid({ error: 'id must be a valid UUID' });

export const createProjectSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, 'name is required')
    .max(120, 'name must be at most 120 characters'),
  description: z
    .string()
    .trim()
    .max(2000, 'description must be at most 2000 characters')
    .optional(),
});
export type CreateProject = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = createProjectSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, { error: 'send at least one field to update' });
export type UpdateProject = z.infer<typeof updateProjectSchema>;

export const listProjectsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.uuid({ error: 'cursor must be a valid UUID' }).optional(),
});
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;

/** Public response shape. Never return Prisma rows directly. */
export interface ProjectResponse {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectPage {
  items: ProjectResponse[];
  nextCursor: string | null;
}
