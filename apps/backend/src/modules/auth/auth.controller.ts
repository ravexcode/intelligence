import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  NotFoundException,
  Post,
  Query,
  Redirect,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AccessTokenService } from '../../common/auth/access-token.service.js';
import { Public } from '../../common/auth/decorators.js';
import { SameOriginGuard } from '../../common/http/same-origin.guard.js';
import { cookieSecure, type Env } from '../../config/env.js';
import { GithubOAuthClient } from '../../services/github/github-oauth.client.js';
import { AuthService } from './auth.service.js';
import { SessionsService } from './sessions.service.js';

const REFRESH_COOKIE = 'intelligence_rt';
const OAUTH_COOKIE = 'intelligence_oauth';
const AUTH_PATH = '/api/v1/auth';

const nextSchema = z
  .string()
  .max(512)
  .regex(/^\/(?!\/)/, 'next must be an internal path')
  .optional()
  .catch(undefined);
const devLoginSchema = z.strictObject({
  username: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{3,39}$/, 'username: 3-39 chars, a-z 0-9 -')
    .default('dev-user'),
});

export interface AccessTokenResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

/**
 * Sessions: GitHub OAuth (PKCE + state) -> refresh token in an httpOnly, SameSite=Strict cookie
 * scoped to /api/v1/auth -> short-lived access JWT returned by /refresh and kept in memory.
 */
@ApiTags('auth')
@Public()
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);
  private readonly appUrl: string;
  private readonly secure: boolean;
  private readonly devLogin: boolean;

  constructor(
    config: ConfigService<Env, true>,
    private readonly github: GithubOAuthClient,
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly tokens: AccessTokenService,
  ) {
    this.appUrl = config.get('APP_URL', { infer: true }).replace(/\/+$/, '');
    this.secure = cookieSecure({
      COOKIE_SECURE: config.get('COOKIE_SECURE', { infer: true }),
      APP_URL: this.appUrl,
    });
    this.devLogin =
      config.get('AUTH_DEV_LOGIN', { infer: true }) &&
      config.get('NODE_ENV', { infer: true }) !== 'production';
  }

  /** What the login screen can offer. */
  @Get('providers')
  providers() {
    return { github: this.github.configured, devLogin: this.devLogin };
  }

  /** Starts GitHub sign-in. */
  @Get('github')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Redirect()
  startGithub(@Query('next') next: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    const state = randomBytes(32).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const payload = JSON.stringify({ state, verifier, next: nextSchema.parse(next) ?? '/' });

    void reply.setCookie(OAUTH_COOKIE, payload, {
      signed: true,
      httpOnly: true,
      secure: this.secure,
      sameSite: 'lax', // must survive the top-level redirect back from github.com
      path: `${AUTH_PATH}/github`,
      maxAge: 600,
    });
    return {
      url: this.github.authorizeUrl({
        redirectUri: this.callbackUrl,
        state,
        codeChallenge: challenge,
      }),
      statusCode: 302,
    };
  }

  /** GitHub redirects here. Always ends in a redirect to the web app (never a JSON error page). */
  @Get('github/callback')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Redirect()
  async githubCallback(
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    void reply.clearCookie(OAUTH_COOKIE, { path: `${AUTH_PATH}/github` });
    try {
      const raw = request.cookies[OAUTH_COOKIE];
      const unsigned = raw ? request.unsignCookie(raw) : undefined;
      if (!unsigned?.valid || typeof code !== 'string' || typeof state !== 'string') {
        throw new Error('missing or tampered OAuth state');
      }
      const saved = JSON.parse(unsigned.value!) as {
        state: string;
        verifier: string;
        next: string;
      };
      if (!safeEqual(saved.state, state)) throw new Error('OAuth state mismatch');

      const identity = await this.github.exchange({
        code,
        redirectUri: this.callbackUrl,
        codeVerifier: saved.verifier,
      });
      const { userId } = await this.auth.signIn(
        {
          provider: 'github',
          providerUserId: identity.id,
          username: identity.login,
          avatarUrl: identity.avatarUrl,
          email: identity.email,
        },
        'web',
      );
      this.setRefreshCookie(reply, await this.sessions.create(userId));
      return {
        url: `${this.appUrl}/auth/callback?next=${encodeURIComponent(saved.next)}`,
        statusCode: 302,
      };
    } catch (error) {
      this.logger.warn(`GitHub sign-in failed: ${(error as Error).message}`);
      return { url: `${this.appUrl}/login?error=github`, statusCode: 302 };
    }
  }

  /** Exchanges the refresh cookie for a new access token (and rotates the cookie). */
  @Post('refresh')
  @HttpCode(200)
  @UseGuards(SameOriginGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AccessTokenResponse> {
    const token = request.cookies[REFRESH_COOKIE];
    if (!token) {
      return this.unauthenticated(reply);
    }
    try {
      const { userId, refreshToken } = await this.sessions.rotate(token);
      if (refreshToken) this.setRefreshCookie(reply, refreshToken);
      return this.accessToken(userId);
    } catch (error) {
      this.clearRefreshCookie(reply);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(SameOriginGuard)
  async logout(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const token = request.cookies[REFRESH_COOKIE];
    if (token) await this.sessions.revoke(token);
    this.clearRefreshCookie(reply);
  }

  /** LOCAL ONLY: signs in a fictitious user. 404 unless AUTH_DEV_LOGIN=true outside production. */
  @Post('dev-login')
  @HttpCode(200)
  @UseGuards(SameOriginGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async devLoginHandler(
    @Body({ schema: devLoginSchema }) body: z.infer<typeof devLoginSchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AccessTokenResponse> {
    if (!this.devLogin) throw new NotFoundException('Not found.');
    const { userId } = await this.auth.signIn(
      {
        provider: 'github',
        providerUserId: `dev:${body.username}`,
        username: body.username,
        avatarUrl: null,
        email: `${body.username}@dev.intelligence.local`,
      },
      'web',
    );
    this.setRefreshCookie(reply, await this.sessions.create(userId));
    return this.accessToken(userId);
  }

  private get callbackUrl(): string {
    return `${this.appUrl}${AUTH_PATH}/github/callback`;
  }

  private async accessToken(userId: string): Promise<AccessTokenResponse> {
    return {
      accessToken: await this.tokens.sign(userId),
      tokenType: 'Bearer',
      expiresIn: this.tokens.ttlSeconds,
    };
  }

  private setRefreshCookie(reply: FastifyReply, token: string): void {
    void reply.setCookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      secure: this.secure,
      sameSite: 'strict',
      path: AUTH_PATH,
      maxAge: this.sessions.maxAgeSeconds,
    });
  }

  private clearRefreshCookie(reply: FastifyReply): void {
    void reply.clearCookie(REFRESH_COOKIE, { path: AUTH_PATH });
  }

  private unauthenticated(reply: FastifyReply): never {
    this.clearRefreshCookie(reply);
    throw new UnauthorizedException(
      'Your session is missing or has expired. Please sign in again.',
    );
  }
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
