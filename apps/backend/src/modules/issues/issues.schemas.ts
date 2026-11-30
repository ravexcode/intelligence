import type { IssueStatus, Origin } from '@intelligence/database';
import { z } from 'zod';
import { pageQuery } from '../../common/http/params.js';

export const ISSUE_STATUSES = ['open', 'in_progress', 'in_review', 'done', 'closed'] as const;

export const createIssueSchema = z.strictObject({
  repoId: z.uuid(),
  title: z.string().trim().min(1, 'title is required').max(256),
  body: z.string().max(20_000).nullish(),
  assigneeId: z.uuid().nullish(),
});
export type CreateIssueInput = z.infer<typeof createIssueSchema>;

export const updateIssueSchema = z
  .strictObject({
    status: z.enum(ISSUE_STATUSES),
    assigneeId: z.uuid().nullable(),
    title: z.string().trim().min(1).max(256),
    body: z.string().max(20_000).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'send at least one field to update');
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;

export const listIssuesQuerySchema = z.strictObject({
  ...pageQuery,
  repoId: z.uuid().optional(),
  status: z.enum(ISSUE_STATUSES).optional(),
  /** A user id, or `none` for unassigned issues. */
  assigneeId: z.union([z.uuid(), z.literal('none')]).optional(),
});
export type ListIssuesQuery = z.infer<typeof listIssuesQuerySchema>;

export interface IssueUserRef {
  id: string;
  username: string;
  avatarUrl: string | null;
}

export interface IssueResponse {
  id: string;
  organizationId: string;
  projectId: string;
  repo: { id: string; fullName: string };
  title: string;
  body: string | null;
  status: IssueStatus;
  origin: Origin;
  externalNumber: number | null;
  createdBy: IssueUserRef;
  assignee: IssueUserRef | null;
  createdAt: string;
  updatedAt: string;
}
