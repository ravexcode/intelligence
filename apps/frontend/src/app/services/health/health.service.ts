import { httpResource } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AppConfigStore } from '../../core/config/app-config';

export interface ReadyResponse {
  status: 'ok' | 'error' | 'shutting_down';
}

/** Consumer of the backend `health` module (GET /health, GET /ready). */
@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly config = inject(AppConfigStore);

  /** Reactive readiness check. Call `.reload()` to poll again. */
  ready() {
    return httpResource<ReadyResponse>(() => this.config.api('/ready'));
  }
}
