import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Injectable, type Signal } from '@angular/core';
import { AppConfigStore } from '../../core/config/app-config';
import type { OrgRole } from '../api-page';

/** Mirror of apps/backend/src/modules/organizations/organizations.schemas.ts — keep in sync. */
export interface Organization {
  id: string;
  slug: string;
  name: string;
  plan: 'free' | 'team';
  role: OrgRole;
  createdAt: string;
}

export interface Member {
  userId: string;
  username: string;
  avatarUrl: string | null;
  role: OrgRole;
  joinedAt: string;
}

@Injectable({ providedIn: 'root' })
export class OrganizationsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigStore);
  private readonly base = () => this.config.api('/api/v1/organizations');

  /** `enabled` = false skips the request (e.g. no session yet). */
  list(enabled: () => boolean = () => true) {
    return httpResource<Organization[]>(() => (enabled() ? this.base() : undefined));
  }

  get(orgId: Signal<string>) {
    return httpResource<Organization>(() => `${this.base()}/${encodeURIComponent(orgId())}`);
  }

  members(orgId: Signal<string>) {
    return httpResource<Member[]>(() => `${this.base()}/${encodeURIComponent(orgId())}/members`);
  }

  create(input: { name: string; slug: string }) {
    return this.http.post<Organization>(this.base(), input);
  }
}
