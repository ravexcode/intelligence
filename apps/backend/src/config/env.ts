import { z } from 'zod';

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

/**
 * Single source of truth for environment variables. A missing or invalid
 * variable stops the app at boot. Secrets have NO defaults: generate local
 * ones with `pnpm setup:local`.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),

    // Runtime connection (Supabase transaction pooler / Neon pooled endpoint in the cloud).
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

    // Public URL of the web app (OAuth redirects, cookie security).
    APP_URL: z.url().default('http://localhost:4200'),
    CORS_ORIGINS: z.string().default('http://localhost:4200'),

    // Sessions: short-lived access JWT + rotating refresh token in an httpOnly cookie.
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(14),
    COOKIE_SECRET: z.string().min(32, 'COOKIE_SECRET must be at least 32 characters'),
    /** Defaults to true when APP_URL is https. */
    COOKIE_SECURE: z.stringbool().optional(),

    // Field encryption (KEKs live outside the database).
    ENCRYPTION_KEKS: z.string().min(1, 'ENCRYPTION_KEKS is required'),
    ENCRYPTION_ACTIVE_KEK_ID: z.string().default('kek-v1'),
    BLIND_INDEX_KEY: z.string().min(1, 'BLIND_INDEX_KEY is required'),

    // Fictitious local login. Refused in production.
    AUTH_DEV_LOGIN: z.stringbool().default(false),

    // services/github
    GITHUB_CLIENT_ID: optionalString,
    GITHUB_CLIENT_SECRET: optionalString,
    GITHUB_WEBHOOK_SECRET: optionalString,

    TRUST_PROXY: z.stringbool().default(false),
    SWAGGER_ENABLED: z.stringbool().default(true),
    THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.AUTH_DEV_LOGIN) {
      ctx.addIssue({
        code: 'custom',
        path: ['AUTH_DEV_LOGIN'],
        message: 'AUTH_DEV_LOGIN must be false in production',
      });
    }
    if (env.JWT_ACCESS_SECRET === env.COOKIE_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECRET'],
        message: 'COOKIE_SECRET must differ from JWT_ACCESS_SECRET',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function parseCorsOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function cookieSecure(env: Pick<Env, 'COOKIE_SECURE' | 'APP_URL'>): boolean {
  return env.COOKIE_SECURE ?? env.APP_URL.startsWith('https://');
}
