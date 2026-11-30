import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { normalizeEmail, uuidv7 } from '@intelligence/crypto';
import type { AuthProvider, Origin } from '@intelligence/database';
import { FieldCryptoService } from '../../common/crypto/field-crypto.service.js';
import { PrismaService } from '../../common/database/prisma.service.js';

export interface ExternalIdentity {
  provider: AuthProvider;
  providerUserId: string;
  username: string;
  avatarUrl: string | null;
  email: string | null;
}

const EMAIL_PURPOSE = 'users.email';

/**
 * Sign-in: upserts the user (email encrypted + blind index) and, on first sign-in,
 * creates a personal organization owned by them. Runs on the SYSTEM connection because
 * there is no tenant identity yet; everything is audited in the same transaction.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: FieldCryptoService,
  ) {}

  async signIn(
    identity: ExternalIdentity,
    origin: Origin,
  ): Promise<{ userId: string; created: boolean }> {
    const email = identity.email ? normalizeEmail(identity.email) : null;
    const emailIndex = email ? this.crypto.blindIndex(EMAIL_PURPOSE, email) : null;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: {
          authProvider_providerUserId: {
            authProvider: identity.provider,
            providerUserId: identity.providerUserId,
          },
        },
      });

      // The same email on another account: keep accounts separate, don't store it twice.
      const emailOwner = emailIndex
        ? await tx.user.findUnique({ where: { emailBlindIndex: emailIndex }, select: { id: true } })
        : null;
      const userId = existing?.id ?? uuidv7();
      const storeEmail = email && (!emailOwner || emailOwner.id === userId);
      const emailChanged = storeEmail && !sameBytes(existing?.emailBlindIndex, emailIndex);
      const envelope = emailChanged
        ? this.crypto.encrypt(email, `${EMAIL_PURPOSE}:${userId}`)
        : null;
      const emailData = envelope
        ? {
            emailEncrypted: new Uint8Array(envelope.bytes),
            emailKeyId: envelope.keyId,
            emailBlindIndex: emailIndex,
          }
        : {};

      if (existing) {
        await tx.user.update({
          where: { id: userId },
          data: { username: identity.username, avatarUrl: identity.avatarUrl, ...emailData },
        });
      } else {
        await tx.user.create({
          data: {
            id: userId,
            authProvider: identity.provider,
            providerUserId: identity.providerUserId,
            username: identity.username,
            avatarUrl: identity.avatarUrl,
            ...emailData,
          },
        });
        const organization = await tx.organization.create({
          data: {
            slug: await this.freeSlug(tx, identity.username),
            name: identity.username,
            ownerId: userId,
            members: { create: { userId, role: 'owner' } },
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId: organization.id,
            actorId: userId,
            action: 'organization.created',
            entityType: 'organization',
            entityId: organization.id,
            origin,
            metadata: { personal: true },
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: existing ? 'auth.signed_in' : 'auth.signed_up',
          entityType: 'user',
          entityId: userId,
          origin,
          metadata: { provider: identity.provider, emailUpdated: Boolean(envelope) },
        },
      });
      return { userId, created: !existing };
    });
  }

  private async freeSlug(
    tx: Pick<PrismaService, 'organization'>,
    username: string,
  ): Promise<string> {
    const base =
      username
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'org';
    for (let attempt = 0; attempt < 5; attempt++) {
      const slug = attempt === 0 ? base : `${base}-${randomBytes(3).toString('hex')}`;
      if (!(await tx.organization.findUnique({ where: { slug }, select: { id: true } })))
        return slug;
    }
    return `${base}-${uuidv7().slice(-12)}`;
  }
}

function sameBytes(a: Uint8Array | null | undefined, b: Uint8Array | null): boolean {
  if (!a || !b) return a === b;
  return Buffer.from(a).equals(Buffer.from(b));
}
