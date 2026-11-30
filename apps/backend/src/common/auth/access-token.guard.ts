import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AccessTokenService } from './access-token.service.js';
import { IS_PUBLIC_KEY } from './decorators.js';

/**
 * Global guard: every route requires a valid access token unless marked @Public().
 * Failures always answer the same generic 401 so callers can't probe why a token failed.
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  private readonly logger = new Logger(AccessTokenGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AccessTokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const http = context.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const token = extractBearer(request.headers.authorization);
    if (!token) return this.reject(http.getResponse<FastifyReply>(), 'missing token');

    try {
      request.user = await this.tokens.verify(token);
      return true;
    } catch (error) {
      return this.reject(http.getResponse<FastifyReply>(), (error as Error).message);
    }
  }

  private reject(reply: FastifyReply, reason: string): never {
    this.logger.debug(`Rejected request: ${reason}`);
    void reply.header('WWW-Authenticate', 'Bearer realm="api"');
    throw new UnauthorizedException(
      'Your session is missing or has expired. Please sign in again.',
    );
  }
}

function extractBearer(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const [scheme, value] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !value || value.length > 4096) return undefined;
  return value;
}
