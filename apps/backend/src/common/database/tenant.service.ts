import { Injectable } from '@nestjs/common';
import { withTenant, type TransactionClient } from '@intelligence/database';
import type { AuthUser } from '../auth/auth-user.js';
import { PrismaService } from './prisma.service.js';

export type Tx = TransactionClient;

/**
 * The ONLY way services read or write tenant data.
 * Runs `fn` in a transaction as the restricted `intelligence_app` role with the caller's
 * identity set, so Postgres RLS isolates organizations even if a query forgets a filter.
 */
@Injectable()
export class TenantService {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(user: AuthUser, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withTenant(this.prisma, { userId: user.id }, fn, { timeout: 10_000 });
  }
}
