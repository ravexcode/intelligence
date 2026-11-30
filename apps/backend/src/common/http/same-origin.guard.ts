import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FastifyRequest } from 'fastify';
import { parseCorsOrigins, type Env } from '../../config/env.js';

/**
 * CSRF defence for endpoints authenticated by COOKIE (refresh, logout, dev-login):
 * the browser must send an `Origin` from the allow-list. Combined with SameSite=Strict cookies.
 */
@Injectable()
export class SameOriginGuard implements CanActivate {
  private readonly allowed: Set<string>;

  constructor(config: ConfigService<Env, true>) {
    this.allowed = new Set([
      ...parseCorsOrigins(config.get('CORS_ORIGINS', { infer: true })),
      new URL(config.get('APP_URL', { infer: true })).origin,
    ]);
  }

  canActivate(context: ExecutionContext): boolean {
    const origin = context.switchToHttp().getRequest<FastifyRequest>().headers.origin;
    if (typeof origin === 'string' && this.allowed.has(origin)) return true;
    throw new ForbiddenException('This request must come from the Intelligence web app.');
  }
}
