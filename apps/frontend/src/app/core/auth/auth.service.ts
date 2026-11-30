import { computed, inject, Injectable, signal } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AppConfigStore } from '../config/app-config';

const DEV_TOKEN_KEY = 'intelligence.devToken';
export type AuthMode = 'supabase' | 'dev' | 'disabled';

/**
 * Session state as signals.
 * - `supabase`: Supabase Auth (OAuth providers such as GitHub). supabase-js is lazy-loaded.
 * - `dev`: paste a token minted with `pnpm --filter backend token:dev` (local only).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly configStore = inject(AppConfigStore);
  private supabase?: SupabaseClient;

  private readonly accessToken = signal<string | null>(null);
  readonly token = this.accessToken.asReadonly();
  readonly isAuthenticated = computed(() => this.accessToken() !== null);
  readonly mode = computed<AuthMode>(() => {
    const config = this.configStore.config();
    if (config.supabaseUrl && config.supabaseAnonKey) return 'supabase';
    return config.devAuth ? 'dev' : 'disabled';
  });

  async init(): Promise<void> {
    if (this.mode() === 'supabase') {
      const { createClient } = await import('@supabase/supabase-js');
      const { supabaseUrl, supabaseAnonKey } = this.configStore.config();
      this.supabase = createClient(supabaseUrl, supabaseAnonKey);
      const { data } = await this.supabase.auth.getSession();
      this.accessToken.set(data.session?.access_token ?? null);
      this.supabase.auth.onAuthStateChange((_event, session) =>
        this.accessToken.set(session?.access_token ?? null),
      );
    } else if (this.mode() === 'dev') {
      this.accessToken.set(readSession(DEV_TOKEN_KEY));
    }
  }

  async signInWithOAuth(provider: 'github' | 'google' = 'github'): Promise<void> {
    if (!this.supabase) return;
    await this.supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${location.origin}/projects` },
    });
  }

  useDevToken(token: string): void {
    const value = token.trim();
    if (this.mode() !== 'dev' || !value) return;
    writeSession(DEV_TOKEN_KEY, value);
    this.accessToken.set(value);
  }

  async signOut(): Promise<void> {
    await this.supabase?.auth.signOut();
    writeSession(DEV_TOKEN_KEY, null);
    this.accessToken.set(null);
  }
}

function readSession(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key: string, value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // storage blocked: session lives in memory only
  }
}
