import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  blindIndex,
  decrypt,
  encrypt,
  ENVELOPE_ALGORITHM,
  keyVersion,
  parseKeyring,
  parseSecretKey,
  rewrap,
  type Envelope,
  type Keyring,
} from '@intelligence/crypto';
import type { Env } from '../../config/env.js';
import { PrismaService } from '../database/prisma.service.js';

/**
 * Field-level encryption (envelope AES-256-GCM, one DEK per value) and blind indexes.
 * `context` must identify where the value lives, e.g. `users.email:<userId>`.
 * Never log plaintext or ciphertext.
 */
@Injectable()
export class FieldCryptoService implements OnModuleInit {
  private readonly logger = new Logger(FieldCryptoService.name);
  private readonly keyring: Keyring;
  private readonly indexKey: Buffer;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {
    this.keyring = parseKeyring(
      config.get('ENCRYPTION_KEKS', { infer: true }),
      config.get('ENCRYPTION_ACTIVE_KEK_ID', { infer: true }),
    );
    this.indexKey = parseSecretKey(
      config.get('BLIND_INDEX_KEY', { infer: true }),
      'BLIND_INDEX_KEY',
    );
  }

  get activeKeyId(): string {
    return this.keyring.activeKeyId;
  }

  encrypt(plaintext: string, context: string): Envelope {
    return encrypt(this.keyring, plaintext, context);
  }

  decrypt(bytes: Uint8Array, context: string): string {
    return decrypt(this.keyring, bytes, context);
  }

  rewrap(bytes: Uint8Array): Envelope {
    return rewrap(this.keyring, bytes);
  }

  blindIndex(purpose: string, value: string): Uint8Array<ArrayBuffer> {
    return new Uint8Array(blindIndex(this.indexKey, purpose, value));
  }

  /** Registers configured KEK ids (never the key material) so records can reference them. */
  async onModuleInit(): Promise<void> {
    for (const keyId of this.keyring.keys.keys()) {
      const status = keyId === this.keyring.activeKeyId ? 'active' : 'decrypt_only';
      await this.prisma.encryptionKey.upsert({
        where: { keyId },
        update: { status },
        create: { keyId, version: keyVersion(keyId), algorithm: ENVELOPE_ALGORITHM, status },
      });
    }
    this.logger.log(`Encryption keyring ready (active: ${this.keyring.activeKeyId})`);
  }
}
