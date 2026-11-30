import { httpResource } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AppConfigStore } from '../../core/config/app-config';

/** Mirror of apps/backend/src/services/services.controller.ts (`ServiceDescriptor`). */
export interface ConnectedService {
  id: string;
  name: string;
  stage: 'Q1-Q2' | 'Q3' | 'Q4+';
  required: boolean;
  status: 'configured' | 'not_configured' | 'planned';
  capabilities: string[];
}

/** Consumer of the backend `services` section (`/api/v1/services`): third-party integrations. */
@Injectable({ providedIn: 'root' })
export class IntegrationsService {
  private readonly config = inject(AppConfigStore);

  list() {
    return httpResource<ConnectedService[]>(() => this.config.api('/api/v1/services'));
  }
}
