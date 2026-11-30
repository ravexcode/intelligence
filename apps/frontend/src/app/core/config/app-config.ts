import { Injectable, signal } from '@angular/core';

/**
 * Runtime configuration, loaded from `/config.json` before the app starts.
 * The Docker image rewrites that file from env vars at container start, so one build serves
 * every environment. It holds NO secrets: only public, non-sensitive settings.
 */
export interface AppConfig {
  /** Base URL of the API. Empty = same origin (`/api` is proxied by ng serve / nginx). */
  apiBaseUrl: string;
}

const DEFAULTS: AppConfig = { apiBaseUrl: '' };

@Injectable({ providedIn: 'root' })
export class AppConfigStore {
  private readonly state = signal<AppConfig>(DEFAULTS);
  readonly config = this.state.asReadonly();

  async load(): Promise<void> {
    try {
      const response = await fetch('/config.json', { cache: 'no-store' });
      if (response.ok)
        this.state.set({ ...DEFAULTS, ...((await response.json()) as Partial<AppConfig>) });
    } catch {
      // Keep defaults: the app still renders.
    }
  }

  api(path: string): string {
    return `${this.state().apiBaseUrl.replace(/\/+$/, '')}${path}`;
  }
}
