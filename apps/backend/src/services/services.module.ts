import { Module } from '@nestjs/common';
import { GithubModule } from './github/github.module.js';
import { ServicesController } from './services.controller.js';

/**
 * The single `services` section: every CONNECTED SERVICE (third-party integration) lives here,
 * under `/api/v1/services/*`, with the same contract (encrypted credentials with their own DEK,
 * minimal scopes, connection test, health, signed webhooks, audited).
 * Domain features (projects, issues...) live in `src/modules`, not here.
 */
@Module({
  imports: [GithubModule],
  controllers: [ServicesController],
  exports: [GithubModule],
})
export class ServicesModule {}
