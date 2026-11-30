import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';
import type { Env } from '../../config/env.js';

/**
 * Global rate limiting (429 + Retry-After).
 * - Authenticated callers are counted per user, anonymous ones per IP.
 * - Imported AFTER AuthCoreModule: global guards run in module order, so `req.user` is set here.
 * - Counters are in memory. With more than one instance, plug a shared storage (Redis).
 * - Tighten a route with @Throttle({ default: { limit, ttl } }); opt out with @SkipThrottle().
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        throttlers: [
          {
            ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
            limit: config.get('THROTTLE_LIMIT', { infer: true }),
          },
        ],
        getTracker: (req: Record<string, unknown>) => {
          const request = req as unknown as FastifyRequest;
          return request.user ? `user:${request.user.id}` : `ip:${request.ip}`;
        },
      }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class RateLimitModule {}
