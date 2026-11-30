import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

export * from './generated/prisma/client.js';

export interface CreatePrismaClientOptions {
  /** Runtime connection string. Supabase Cloud: transaction pooler (port 6543). */
  connectionString: string;
  /** Prisma log levels, e.g. ['warn', 'error']. */
  log?: Array<'query' | 'info' | 'warn' | 'error'>;
}

/**
 * Builds a PrismaClient backed by the `pg` driver adapter (Prisma 7+).
 * Works the same against local Supabase Postgres (Docker) and Supabase Cloud.
 */
export function createPrismaClient({
  connectionString,
  log = ['warn', 'error'],
}: CreatePrismaClientOptions) {
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter, log });
}

/** Driver adapter for consumers that extend PrismaClient themselves (e.g. a NestJS service). */
export function createPrismaAdapter(connectionString: string) {
  return new PrismaPg({ connectionString });
}
