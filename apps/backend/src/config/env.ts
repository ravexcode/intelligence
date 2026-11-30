import { z } from 'zod';

/**
 * Single source of truth for environment variables.
 * Parsed once in main.ts (adapter options) and by ConfigModule (ConfigService).
 * A missing or invalid variable stops the app at boot.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),

    // Runtime connection. Supabase Cloud: transaction pooler (6543) + ?pgbouncer=true.
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

    // Auth: Supabase Cloud with asymmetric keys -> SUPABASE_URL (JWKS).
    // Local Docker / legacy projects -> SUPABASE_JWT_SECRET (HS256). Both may be set.
    SUPABASE_URL: z
      .url()
      .optional()
      .or(z.literal('').transform(() => undefined)),
    SUPABASE_JWT_SECRET: z
      .string()
      .min(32, 'SUPABASE_JWT_SECRET must be at least 32 characters')
      .optional()
      .or(z.literal('').transform(() => undefined)),

    CORS_ORIGINS: z.string().default('http://localhost:4200'),
    TRUST_PROXY: z.stringbool().default(false),
    SWAGGER_ENABLED: z.stringbool().default(true),

    THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),
  })
  .refine((env) => env.SUPABASE_URL || env.SUPABASE_JWT_SECRET, {
    message: 'Set SUPABASE_URL (JWKS) and/or SUPABASE_JWT_SECRET (HS256) to verify Supabase tokens',
    path: ['SUPABASE_URL'],
  });

export type Env = z.infer<typeof envSchema>;

export function parseCorsOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}
