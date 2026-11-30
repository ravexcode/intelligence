import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from './generated/prisma/client.js';

export * from './generated/prisma/client.js';

/** Non-owner role the API switches to per transaction, so RLS applies (see tenant_security migration). */
export const APP_DB_ROLE = 'intelligence_app';

export type TransactionClient = Prisma.TransactionClient;

export interface TenantContext {
  /** Authenticated user id. RLS resolves organization access from memberships. */
  userId: string;
}

export interface CreatePrismaClientOptions {
  /** Runtime connection string. Supabase: transaction pooler (6543); Neon: pooled endpoint. */
  connectionString: string;
  log?: Array<'query' | 'info' | 'warn' | 'error'>;
}

export function createPrismaAdapter(connectionString: string) {
  return new PrismaPg({ connectionString });
}

export function createPrismaClient({
  connectionString,
  log = ['warn', 'error'],
}: CreatePrismaClientOptions) {
  return new PrismaClient({ adapter: createPrismaAdapter(connectionString), log });
}

/**
 * Runs `fn` inside a transaction as the restricted app role with the caller's identity set.
 * Every query in `fn` is filtered by RLS: even a query that forgets `organizationId`
 * cannot read or write another organization's rows.
 *
 * Uses `SET LOCAL` / `set_config(..., true)`: scoped to the transaction, safe with
 * transaction-mode poolers (Supabase 6543, Neon pooled endpoints).
 */
export async function withTenant<T>(
  prisma: PrismaClient,
  context: TenantContext,
  fn: (tx: TransactionClient) => Promise<T>,
  options?: { timeout?: number; maxWait?: number },
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL ROLE ${APP_DB_ROLE}`);
    await tx.$queryRaw`SELECT set_config('app.user_id', ${context.userId}, true)`;
    return fn(tx);
  }, options);
}
