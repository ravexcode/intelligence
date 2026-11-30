import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Injectable, type Signal } from '@angular/core';
import { AppConfigStore } from '../../core/config/app-config';
import type { Page } from '../api-page';

/** Mirror of apps/backend/src/modules/projects/projects.schemas.ts — keep in sync. */
export interface Project {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  repoCount: number;
  openIssueCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectInput {
  name: string;
  description?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ProjectsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigStore);
  private readonly base = (orgId: string) =>
    this.config.api(`/api/v1/organizations/${encodeURIComponent(orgId)}/projects`);

  list(orgId: Signal<string>) {
    return httpResource<Page<Project>>(() => ({ url: this.base(orgId()), params: { limit: 100 } }));
  }

  get(orgId: Signal<string>, projectId: Signal<string>) {
    return httpResource<Project>(() => `${this.base(orgId())}/${encodeURIComponent(projectId())}`);
  }

  create(orgId: string, input: CreateProjectInput) {
    return this.http.post<Project>(this.base(orgId), input);
  }

  remove(orgId: string, projectId: string) {
    return this.http.delete<void>(`${this.base(orgId)}/${encodeURIComponent(projectId)}`);
  }
}
