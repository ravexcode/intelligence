import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Injectable, type Signal } from '@angular/core';
import { AppConfigStore } from '../../core/config/app-config';
import type { Origin, Page } from '../api-page';

/** Mirror of apps/backend/src/modules/issues/issues.schemas.ts — keep in sync. */
export const ISSUE_STATUSES = ['open', 'in_progress', 'in_review', 'done', 'closed'] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export interface IssueUserRef {
  id: string;
  username: string;
  avatarUrl: string | null;
}

export interface Issue {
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

export interface IssueFilters {
  repoId?: string;
  status?: IssueStatus;
  /** A user id, or `none` for unassigned. */
  assigneeId?: string;
}

export interface CreateIssueInput {
  repoId: string;
  title: string;
  body?: string | null;
  assigneeId?: string | null;
}

export type UpdateIssueInput = Partial<{
  status: IssueStatus;
  assigneeId: string | null;
  title: string;
  body: string | null;
}>;

@Injectable({ providedIn: 'root' })
export class IssuesService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigStore);
  private readonly org = (orgId: string) =>
    this.config.api(`/api/v1/organizations/${encodeURIComponent(orgId)}`);

  list(orgId: Signal<string>, projectId: Signal<string>, filters: Signal<IssueFilters>) {
    return httpResource<Page<Issue>>(() => {
      const params: Record<string, string | number> = { limit: 100 };
      for (const [key, value] of Object.entries(filters())) if (value) params[key] = value;
      return {
        url: `${this.org(orgId())}/projects/${encodeURIComponent(projectId())}/issues`,
        params,
      };
    });
  }

  get(orgId: Signal<string>, issueId: Signal<string>) {
    return httpResource<Issue>(
      () => `${this.org(orgId())}/issues/${encodeURIComponent(issueId())}`,
    );
  }

  create(orgId: string, projectId: string, input: CreateIssueInput) {
    return this.http.post<Issue>(
      `${this.org(orgId)}/projects/${encodeURIComponent(projectId)}/issues`,
      input,
    );
  }

  update(orgId: string, issueId: string, input: UpdateIssueInput) {
    return this.http.patch<Issue>(
      `${this.org(orgId)}/issues/${encodeURIComponent(issueId)}`,
      input,
    );
  }
}
