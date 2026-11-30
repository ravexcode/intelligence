import { describe, expect, it } from 'vitest';
import { cookieSecure, envSchema } from './env.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  COOKIE_SECRET: 'b'.repeat(40),
  ENCRYPTION_KEKS: 'kek-v1:AAAA',
  BLIND_INDEX_KEY: 'AAAA',
};

describe('envSchema', () => {
  it('has no default for secrets', () => {
    const result = envSchema.safeParse({ DATABASE_URL: base.DATABASE_URL });
    expect(result.success).toBe(false);
    const paths = result.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(
      expect.arrayContaining([
        'JWT_ACCESS_SECRET',
        'COOKIE_SECRET',
        'ENCRYPTION_KEKS',
        'BLIND_INDEX_KEY',
      ]),
    );
  });

  it('refuses dev login in production', () => {
    const result = envSchema.safeParse({ ...base, NODE_ENV: 'production', AUTH_DEV_LOGIN: 'true' });
    expect(result.success).toBe(false);
  });

  it('refuses reusing the JWT secret as cookie secret', () => {
    const result = envSchema.safeParse({ ...base, COOKIE_SECRET: base.JWT_ACCESS_SECRET });
    expect(result.success).toBe(false);
  });

  it('marks cookies secure on https unless overridden', () => {
    expect(cookieSecure({ APP_URL: 'https://app.example.com', COOKIE_SECURE: undefined })).toBe(
      true,
    );
    expect(cookieSecure({ APP_URL: 'http://localhost:4200', COOKIE_SECURE: undefined })).toBe(
      false,
    );
    expect(cookieSecure({ APP_URL: 'https://app.example.com', COOKIE_SECURE: false })).toBe(false);
  });
});
