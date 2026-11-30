import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Injectable, type Signal } from '@angular/core';
import { AppConfigStore } from '../../core/config/app-config';

/** Mirror of apps/backend/src/modules/repos/repos.schemas.ts — keep in sync. */
export interface Repo {
  id: string;
  projectId: string;
  provider: 'github';
  externalId: string;
  fullName: string;
  defaultBranch: string;
  /** True once the GitHub App installation is linked. */
  connected: boolean;
  createdAt: string;
}

export interface LinkRepoInput {
  fullName: string;
  externalId: string;
  defaultBranch?: string;
}

@Injectable({ providedIn: 'root' })
export class ReposService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigStore);
  private readonly base = (orgId: string, projectId: string) =>
    this.config.api(
      `/api/v1/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/repos`,
    );

  list(orgId: Signal<string>, projectId: Signal<string>) {
    return httpResource<Repo[]>(() => this.base(orgId(), projectId()));
  }

  link(orgId: string, projectId: string, input: LinkRepoInput) {
    return this.http.post<Repo>(this.base(orgId, projectId), input);
  }
}
