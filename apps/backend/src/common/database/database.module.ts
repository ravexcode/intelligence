import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';
import { TenantService } from './tenant.service.js';

/** Infrastructure (the one allowed @Global): a single connection pool app-wide. */
@Global()
@Module({
  providers: [PrismaService, TenantService],
  exports: [PrismaService, TenantService],
})
export class DatabaseModule {}
