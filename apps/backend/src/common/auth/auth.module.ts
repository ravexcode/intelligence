import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SupabaseAuthGuard } from './supabase-auth.guard.js';
import { SupabaseJwtVerifier } from './supabase-jwt.verifier.js';

/**
 * Registers the global authentication guard.
 * Must be imported BEFORE RateLimitModule so the throttler can key by user id.
 */
@Module({
  providers: [SupabaseJwtVerifier, { provide: APP_GUARD, useClass: SupabaseAuthGuard }],
  exports: [SupabaseJwtVerifier],
})
export class AuthModule {}
