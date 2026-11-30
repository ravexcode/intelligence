import { httpResource } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AppConfigStore } from '../../core/config/app-config';
import type { OrgRole } from '../api-page';

/** Mirror of apps/backend/src/modules/users/users.schemas.ts — keep in sync. */
export interface Me {
  id: string;
  username: string;
  avatarUrl: string | null;
  /** Decrypted by the API for the owner only. Never stored or logged by the front. */
  email: string | null;
  organizations: Array<{ id: string; slug: string; name: string; role: OrgRole }>;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly config = inject(AppConfigStore);

  me() {
    return httpResource<Me>(() => this.config.api('/api/v1/me'));
  }
}
