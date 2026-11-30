import { computed, inject, Injectable, signal } from '@angular/core';
import { AppConfigStore } from '../config/app-config';

interface AccessTokenResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface AuthProviders {
  github: boolean;
  devLogin: boolean;
}

/**
 * Session handling (docs/front.md: no token in localStorage, code or logs).
 * - The ACCESS token lives only in memory (this signal). A reload loses it on purpose.
 * - The REFRESH token is an httpOnly, SameSite=Strict cookie the browser sends to
 *   `/api/v1/auth/*` only; JavaScript can never read it.
 * - On start and before expiry, `refresh()` trades the cookie for a new access token.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly config = inject(AppConfigStore);
  private readonly accessToken = signal<string | null>(null);
  private refreshTimer?: ReturnType<typeof setTimeout>;
  private inflight?: Promise<boolean>;

  readonly token = this.accessToken.asReadonly();
  readonly isAuthenticated = computed(() => this.accessToken() !== null);
  readonly providers = signal<AuthProviders>({ github: false, devLogin: false });

  /** App start: restore the session from the refresh cookie (if any). */
  async init(): Promise<void> {
    await Promise.all([this.refresh(), this.loadProviders()]);
  }

  /** Single-flight: concurrent 401s share one refresh request. */
  refresh(): Promise<boolean> {
    this.inflight ??= this.doRefresh().finally(() => (this.inflight = undefined));
    return this.inflight;
  }

  signInWithGithub(next = '/'): void {
    location.assign(this.config.api(`/api/v1/auth/github?next=${encodeURIComponent(next)}`));
  }

  /** Local only (fictitious user). The API answers 404 unless AUTH_DEV_LOGIN is on. */
  async devLogin(username: string): Promise<void> {
    const response = await this.post('/api/v1/auth/dev-login', { username });
    if (!response.ok) throw new Error(`dev-login failed (${response.status})`);
    this.accept((await response.json()) as AccessTokenResponse);
  }

  async signOut(): Promise<void> {
    try {
      await this.post('/api/v1/auth/logout');
    } finally {
      this.clear();
    }
  }

  /** Forget the session locally (after the server rejected it). */
  clear(): void {
    clearTimeout(this.refreshTimer);
    this.accessToken.set(null);
  }

  private async doRefresh(): Promise<boolean> {
    try {
      const response = await this.post('/api/v1/auth/refresh');
      if (!response.ok) {
        this.clear();
        return false;
      }
      this.accept((await response.json()) as AccessTokenResponse);
      return true;
    } catch {
      this.clear();
      return false;
    }
  }

  private accept(token: AccessTokenResponse): void {
    this.accessToken.set(token.accessToken);
    clearTimeout(this.refreshTimer);
    // Renew one minute before expiry (at least 10s from now).
    const inMs = Math.max(10, token.expiresIn - 60) * 1000;
    this.refreshTimer = setTimeout(() => void this.refresh(), inMs);
  }

  private async loadProviders(): Promise<void> {
    try {
      const response = await fetch(this.config.api('/api/v1/auth/providers'));
      if (response.ok) this.providers.set((await response.json()) as AuthProviders);
    } catch {
      // Login screen explains that the API is unreachable.
    }
  }

  /** Cookie-authenticated call: same-origin credentials, JSON body. */
  private post(path: string, body?: unknown): Promise<Response> {
    return fetch(this.config.api(path), {
      method: 'POST',
      credentials: 'include',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }
}
