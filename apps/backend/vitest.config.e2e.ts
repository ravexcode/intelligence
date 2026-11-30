import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // ConfigModule.forRoot() validates process.env when app.module is imported,
    // so test variables must exist before any test file loads.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://unused:unused@127.0.0.1:1/unused',
      SUPABASE_JWT_SECRET: 'test-secret-test-secret-test-secret-123',
      SUPABASE_URL: '',
      SWAGGER_ENABLED: 'false',
    },
  },
});
