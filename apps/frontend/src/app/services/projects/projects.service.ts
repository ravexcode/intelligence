import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Injectable, type Signal } from '@angular/core';
import { AppConfigStore } from '../../core/config/app-config';
import type {
  CreateProjectInput,
  Project,
  ProjectPage,
  UpdateProjectInput,
} from './projects.models';

/**
 * Consumer of the backend `projects` service (Module/Service/Controller).
 * Reads are reactive resources; writes return Observables the caller subscribes to.
 * Errors arrive as `ApiError` (see core/http/error.interceptor.ts).
 */
@Injectable({ providedIn: 'root' })
export class ProjectsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigStore);
  private readonly base = () => this.config.api('/api/v1/projects');

  list(params: Signal<{ limit: number; cursor?: string }>) {
    return httpResource<ProjectPage>(() => {
      const { limit, cursor } = params();
      const query: Record<string, string | number> = { limit };
      if (cursor) query['cursor'] = cursor;
      return { url: this.base(), params: query };
    });
  }

  create(input: CreateProjectInput) {
    return this.http.post<Project>(this.base(), input);
  }

  update(id: string, input: UpdateProjectInput) {
    return this.http.patch<Project>(`${this.base()}/${encodeURIComponent(id)}`, input);
  }

  remove(id: string) {
    return this.http.delete<void>(`${this.base()}/${encodeURIComponent(id)}`);
  }
}
