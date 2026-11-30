import type { RepoProvider } from '@intelligence/database';
import { z } from 'zod';

/**
 * Q1: link a GitHub repository by hand. With the GitHub App (services/github) the list
 * comes from the installation and `installationId` is filled automatically.
 */
export const linkRepoSchema = z.strictObject({
  fullName: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/, 'fullName must look like owner/repo'),
  externalId: z
    .string()
    .trim()
    .regex(/^\d{1,20}$/, 'externalId is the numeric GitHub repository id'),
  defaultBranch: z.string().trim().min(1).max(255).default('main'),
});
export type LinkRepoInput = z.infer<typeof linkRepoSchema>;

export interface RepoResponse {
  id: string;
  projectId: string;
  provider: RepoProvider;
  externalId: string;
  fullName: string;
  defaultBranch: string;
  connected: boolean;
  createdAt: string;
}
