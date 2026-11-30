import 'dotenv/config';
import { defineConfig } from 'prisma/config';

/**
 * Prisma CLI config (migrate, studio, seed).
 *
 * - The CLI uses DIRECT_URL (session connection, port 5432) because migrations
 *   need a session-level connection. On Supabase Cloud that is the
 *   "Session pooler" or "Direct connection" string, never the 6543 transaction pooler.
 * - Runtime queries use DATABASE_URL through the pg driver adapter (src/index.ts).
 * - `prisma generate` needs no database, so a missing URL is allowed at build time.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '',
  },
});
