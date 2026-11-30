import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPrismaAdapter, PrismaClient } from '@intelligence/database';
import type { Env } from '../../config/env.js';

/**
 * SYSTEM connection (table owner: bypasses RLS).
 * Allowed ONLY in: modules/auth (sign-in, sessions), common/crypto (key registry), health.
 * Every user-facing query goes through `TenantService.run()` instead.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService<Env, true>) {
    super({
      adapter: createPrismaAdapter(config.get('DATABASE_URL', { infer: true })),
      log: ['warn', 'error'],
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
