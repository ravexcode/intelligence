import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { uuidv7 } from '@intelligence/crypto';
import type { Env } from '../../config/env.js';
import { PrismaService } from '../../common/database/prisma.service.js';

/** A rotated token presented again within this window is a benign race (two tabs), not theft. */
const REUSE_GRACE_MS = 30_000;

export interface RotationResult {
  userId: string;
  /** New refresh token to set as cookie. Undefined inside the grace window (cookie already updated). */
  refreshToken?: string;
}

/**
 * Refresh-token sessions (system connection: no tenant yet).
 * - Only SHA-256 hashes are stored; the raw token lives in an httpOnly cookie.
 * - Every refresh rotates the token inside the same family.
 * - Presenting an already-rotated token (after the grace window) or a revoked one
 *   revokes the WHOLE family: whoever stole a token loses access too.
 */
@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);
  private readonly ttlMs: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.ttlMs = config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }) * 24 * 60 * 60 * 1000;
  }

  get maxAgeSeconds(): number {
    return Math.floor(this.ttlMs / 1000);
  }

  async create(userId: string, familyId: string = uuidv7()): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.authSession.create({
      data: {
        userId,
        familyId,
        tokenHash: hash(token),
        expiresAt: new Date(Date.now() + this.ttlMs),
      },
    });
    return token;
  }

  async rotate(token: string): Promise<RotationResult> {
    const session = await this.prisma.authSession.findUnique({ where: { tokenHash: hash(token) } });
    if (!session) throw expired();

    const now = Date.now();
    if (session.revokedAt) {
      await this.revokeFamily(session.familyId, 'revoked token reused');
      throw expired();
    }
    if (session.rotatedAt) {
      if (now - session.rotatedAt.getTime() <= REUSE_GRACE_MS) return { userId: session.userId };
      await this.revokeFamily(session.familyId, 'rotated token reused');
      throw expired();
    }
    if (session.expiresAt.getTime() <= now) throw expired();

    // Conditional update: two concurrent refreshes can't both rotate the same token.
    const claimed = await this.prisma.authSession.updateMany({
      where: { id: session.id, rotatedAt: null, revokedAt: null },
      data: { rotatedAt: new Date(now) },
    });
    if (claimed.count === 0) return { userId: session.userId };

    return {
      userId: session.userId,
      refreshToken: await this.create(session.userId, session.familyId),
    };
  }

  async revoke(token: string): Promise<void> {
    const session = await this.prisma.authSession.findUnique({ where: { tokenHash: hash(token) } });
    if (session) await this.revokeFamily(session.familyId, 'logout');
  }

  private async revokeFamily(familyId: string, reason: string): Promise<void> {
    const { count } = await this.prisma.authSession.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    this.logger.warn({ familyId, count }, `Session family revoked: ${reason}`);
  }
}

function hash(token: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(createHash('sha256').update(token).digest());
}

function expired(): UnauthorizedException {
  return new UnauthorizedException('Your session is missing or has expired. Please sign in again.');
}
