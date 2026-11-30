import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  jwtVerify,
  type JWTPayload,
  type JWTVerifyGetKey,
} from 'jose';
import type { Env } from '../../config/env.js';
import type { AuthUser } from './auth-user.js';

const AUDIENCE = 'authenticated';
const CLOCK_TOLERANCE_SECONDS = 5;

/**
 * Verifies Supabase Auth access tokens.
 * - Asymmetric (ES256/RS256): public keys from `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`.
 * - Symmetric (HS256): `SUPABASE_JWT_SECRET` (local Docker and legacy cloud projects).
 */
@Injectable()
export class SupabaseJwtVerifier {
  private readonly jwks?: JWTVerifyGetKey;
  private readonly secret?: Uint8Array;
  private readonly issuer?: string;

  constructor(config: ConfigService<Env, true>) {
    const supabaseUrl = config.get('SUPABASE_URL', { infer: true });
    const secret = config.get('SUPABASE_JWT_SECRET', { infer: true });

    if (supabaseUrl) {
      const base = supabaseUrl.replace(/\/+$/, '');
      this.issuer = `${base}/auth/v1`;
      this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`), {
        cooldownDuration: 30_000,
        cacheMaxAge: 10 * 60_000,
      });
    }
    if (secret) {
      this.secret = new TextEncoder().encode(secret);
    }
  }

  async verify(token: string): Promise<AuthUser> {
    const { alg } = decodeProtectedHeader(token);
    let payload: JWTPayload;

    if (alg === 'HS256') {
      if (!this.secret) throw new Error('HS256 token but SUPABASE_JWT_SECRET is not configured');
      ({ payload } = await jwtVerify(token, this.secret, {
        algorithms: ['HS256'],
        audience: AUDIENCE,
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
      }));
    } else {
      if (!this.jwks) throw new Error('Asymmetric token but SUPABASE_URL is not configured');
      ({ payload } = await jwtVerify(token, this.jwks, {
        algorithms: ['ES256', 'RS256'],
        audience: AUDIENCE,
        issuer: this.issuer,
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
      }));
    }

    if (!payload.sub) throw new Error('Token has no subject');
    return {
      id: payload.sub,
      email: typeof payload['email'] === 'string' ? payload['email'] : undefined,
      role: typeof payload['role'] === 'string' ? payload['role'] : AUDIENCE,
    };
  }
}
