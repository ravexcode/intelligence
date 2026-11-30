import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { jwtVerify, SignJWT } from 'jose';
import type { Env } from '../../config/env.js';
import type { AuthUser } from './auth-user.js';

const ISSUER = 'intelligence-api';
const AUDIENCE = 'intelligence';

/** Short-lived access tokens (HS256). Kept in memory by clients, never in storage. */
@Injectable()
export class AccessTokenService {
  private readonly secret: Uint8Array;
  readonly ttlSeconds: number;

  constructor(config: ConfigService<Env, true>) {
    this.secret = new TextEncoder().encode(config.get('JWT_ACCESS_SECRET', { infer: true }));
    this.ttlSeconds = config.get('ACCESS_TOKEN_TTL_SECONDS', { infer: true });
  }

  sign(userId: string): Promise<string> {
    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.ttlSeconds}s`)
      .sign(this.secret);
  }

  async verify(token: string): Promise<AuthUser> {
    const { payload } = await jwtVerify(token, this.secret, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: AUDIENCE,
      clockTolerance: 5,
    });
    if (!payload.sub) throw new Error('Token has no subject');
    return { id: payload.sub };
  }
}
