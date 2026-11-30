import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/** Infrastructure module (the one allowed @Global): one PrismaService instance app-wide. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
