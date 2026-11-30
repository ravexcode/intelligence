import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessTokenGuard } from './access-token.guard.js';
import { AccessTokenService } from './access-token.service.js';

/**
 * Registers the global access-token guard.
 * Must be imported BEFORE RateLimitModule so the throttler can key by user id.
 */
@Global()
@Module({
  providers: [AccessTokenService, { provide: APP_GUARD, useClass: AccessTokenGuard }],
  exports: [AccessTokenService],
})
export class AuthCoreModule {}
