import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { AuthCoreModule } from './common/auth/auth-core.module.js';
import { CryptoModule } from './common/crypto/crypto.module.js';
import { DatabaseModule } from './common/database/database.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { RateLimitModule } from './common/rate-limit/rate-limit.module.js';
import { envSchema } from './config/env.js';
import { HealthModule } from './health/health.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { IssuesModule } from './modules/issues/issues.module.js';
import { OrganizationsModule } from './modules/organizations/organizations.module.js';
import { ProjectsModule } from './modules/projects/projects.module.js';
import { ReposModule } from './modules/repos/repos.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { ServicesModule } from './services/services.module.js';

@Module({
  imports: [
    // .env is loaded by main.ts (process.loadEnvFile) so main.ts and ConfigService see the same values.
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      ignoreEnvFile: true,
      validationSchema: envSchema,
    }),
    // Infrastructure
    DatabaseModule,
    CryptoModule,
    // Order matters: global guards run in module order -> access token first, then rate limit (per user).
    AuthCoreModule,
    RateLimitModule,
    HealthModule,
    // Domain (src/modules): the product itself.
    AuthModule,
    UsersModule,
    OrganizationsModule,
    ProjectsModule,
    ReposModule,
    IssuesModule,
    // Connected services (src/services): third-party integrations only.
    ServicesModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class AppModule {}
