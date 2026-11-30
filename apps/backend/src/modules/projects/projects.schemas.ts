import { z } from 'zod';
import { pageQuery } from '../../common/http/params.js';

export const createProjectSchema = z.strictObject({
  name: z.string().trim().min(1, 'name is required').max(120),
  description: z.string().trim().max(2000).nullish(),
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = createProjectSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'send at least one field to update');
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const listProjectsQuerySchema = z.strictObject({ ...pageQuery });
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;

export interface ProjectResponse {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  repoCount: number;
  openIssueCount: number;
  createdAt: string;
  updatedAt: string;
}
