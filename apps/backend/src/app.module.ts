import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { AuthModule } from './common/auth/auth.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { RateLimitModule } from './common/rate-limit/rate-limit.module.js';
import { envSchema } from './config/env.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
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
    PrismaModule,
    // Order matters: global guards run in module order -> auth first, then rate limit (per user).
    AuthModule,
    RateLimitModule,
    HealthModule,
    ServicesModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class AppModule {}
