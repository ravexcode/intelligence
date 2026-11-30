import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AppConfigStore } from '../../core/config/app-config';

export interface Profile {
  id: string;
  email: string | null;
  displayName: string | null;
  avatarPath: string | null;
  createdAt: string;
}

/** Consumer of the backend `profiles` service (GET/PATCH /api/v1/me). */
@Injectable({ providedIn: 'root' })
export class ProfilesService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigStore);

  me() {
    return httpResource<Profile>(() => this.config.api('/api/v1/me'));
  }

  update(input: { displayName: string | null }) {
    return this.http.patch<Profile>(this.config.api('/api/v1/me'), input);
  }
}
