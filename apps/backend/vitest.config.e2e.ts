import { defineConfig } from 'vitest/config';

/**
 * API e2e against a REAL PostgreSQL with migrations applied (RLS included).
 * Local: `pnpm docker:db && pnpm db:deploy` at the repo root (uses apps/backend/.env).
 * CI: the `database` job provides the database and generated secrets.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    setupFiles: ['./test/setup-env.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
