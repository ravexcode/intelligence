import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';

export interface GithubIdentity {
  id: string;
  login: string;
  avatarUrl: string | null;
  /** Primary verified email, if the user granted `user:email`. */
  email: string | null;
}

const AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const TOKEN_URL = 'https://github.com/login/oauth/access_token';
const API = 'https://api.github.com';
/** Minimal scopes: identity + verified email. Repo access comes from the GitHub App (installations). */
const SCOPES = 'read:user user:email';
const TIMEOUT_MS = 10_000;

/**
 * GitHub OAuth (sign-in) for `modules/auth`. The user's GitHub token is used once to read
 * the identity and then discarded: it is never stored.
 */
@Injectable()
export class GithubOAuthClient {
  private readonly logger = new Logger(GithubOAuthClient.name);
  private readonly clientId?: string;
  private readonly clientSecret?: string;

  constructor(config: ConfigService<Env, true>) {
    this.clientId = config.get('GITHUB_CLIENT_ID', { infer: true });
    this.clientSecret = config.get('GITHUB_CLIENT_SECRET', { infer: true });
  }

  get configured(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  authorizeUrl(params: { redirectUri: string; state: string; codeChallenge: string }): string {
    this.assertConfigured();
    const url = new URL(AUTHORIZE_URL);
    url.search = new URLSearchParams({
      client_id: this.clientId!,
      redirect_uri: params.redirectUri,
      scope: SCOPES,
      state: params.state,
      code_challenge: params.codeChallenge,
      code_challenge_method: 'S256',
      allow_signup: 'true',
    }).toString();
    return url.toString();
  }

  async exchange(params: {
    code: string;
    redirectUri: string;
    codeVerifier: string;
  }): Promise<GithubIdentity> {
    this.assertConfigured();
    const tokenResponse = await this.fetchJson<{ access_token?: string; error?: string }>(
      TOKEN_URL,
      {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: this.clientId,
          client_secret: this.clientSecret,
          code: params.code,
          redirect_uri: params.redirectUri,
          code_verifier: params.codeVerifier,
        }),
      },
    );
    if (!tokenResponse.access_token) {
      this.logger.warn(`GitHub token exchange failed: ${tokenResponse.error ?? 'no token'}`);
      throw new UnauthorizedException('GitHub sign-in was not completed. Please try again.');
    }

    const auth = {
      Authorization: `Bearer ${tokenResponse.access_token}`,
      Accept: 'application/vnd.github+json',
    };
    const user = await this.fetchJson<{ id: number; login: string; avatar_url?: string }>(
      `${API}/user`,
      {
        headers: auth,
      },
    );
    const emails = await this.fetchJson<
      Array<{ email: string; primary: boolean; verified: boolean }>
    >(`${API}/user/emails`, { headers: auth }).catch(() => []);
    const primary = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);

    return {
      id: String(user.id),
      login: user.login,
      avatarUrl: user.avatar_url ?? null,
      email: primary?.email ?? null,
    };
  }

  private assertConfigured(): void {
    if (!this.configured) {
      throw new ServiceUnavailableException('GitHub sign-in is not configured on this server yet.');
    }
  }

  private async fetchJson<T>(url: string, init: RequestInit): Promise<T> {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) {
      this.logger.warn(`GitHub ${new URL(url).pathname} answered ${response.status}`);
      throw new UnauthorizedException('GitHub sign-in was not completed. Please try again.');
    }
    return (await response.json()) as T;
  }
}
