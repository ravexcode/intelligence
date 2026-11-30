import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { Keyring } from './keyring.js';

/**
 * Envelope encryption, AES-256-GCM, one fresh DEK per value.
 *
 * Binary layout (v1), stored as `bytea`:
 *   [0]      format version (0x01)
 *   [1]      keyId length (n)
 *   [2..n+1] keyId (utf8)                       -> which KEK wrapped the DEK
 *   12 B     wrap IV  | 16 B wrap tag | 32 B wrapped DEK   (AAD = keyId)
 *   12 B     data IV  | 16 B data tag | ciphertext          (AAD = context)
 *
 * `context` binds a ciphertext to where it lives (e.g. "users.email:<userId>"),
 * so a value copied to another row/column fails to decrypt.
 */
const FORMAT_V1 = 0x01;
const IV = 12;
const TAG = 16;
const DEK = 32;
const ALGORITHM = 'aes-256-gcm';

export const ENVELOPE_ALGORITHM = 'AES-256-GCM/envelope-v1';

export interface Envelope {
  keyId: string;
  bytes: Buffer;
}

export function encrypt(keyring: Keyring, plaintext: string, context: string): Envelope {
  const keyId = keyring.activeKeyId;
  const kek = keyring.keys.get(keyId)!;
  const dek = randomBytes(DEK);
  try {
    const wrapped = seal(kek, dek, Buffer.from(keyId, 'utf8'));
    const data = seal(dek, Buffer.from(plaintext, 'utf8'), Buffer.from(context, 'utf8'));
    return { keyId, bytes: Buffer.concat([header(keyId), wrapped, data]) };
  } finally {
    dek.fill(0);
  }
}

export function decrypt(keyring: Keyring, bytes: Uint8Array, context: string): string {
  const { keyId, wrapped, data } = parse(bytes);
  const dek = unwrapDek(keyring, keyId, wrapped);
  try {
    return open(dek, data, Buffer.from(context, 'utf8')).toString('utf8');
  } finally {
    dek.fill(0);
  }
}

/** Re-wraps the DEK with the active KEK. The data ciphertext is untouched. */
export function rewrap(keyring: Keyring, bytes: Uint8Array): Envelope {
  const { keyId, wrapped, data } = parse(bytes);
  if (keyId === keyring.activeKeyId) return { keyId, bytes: Buffer.from(bytes) };
  const dek = unwrapDek(keyring, keyId, wrapped);
  try {
    const activeId = keyring.activeKeyId;
    const rewrapped = seal(keyring.keys.get(activeId)!, dek, Buffer.from(activeId, 'utf8'));
    return { keyId: activeId, bytes: Buffer.concat([header(activeId), rewrapped, data]) };
  } finally {
    dek.fill(0);
  }
}

export function envelopeKeyId(bytes: Uint8Array): string {
  return parse(bytes).keyId;
}

function unwrapDek(keyring: Keyring, keyId: string, wrapped: Buffer): Buffer {
  const kek = keyring.keys.get(keyId);
  if (!kek)
    throw new Error(`Unknown KEK "${keyId}": it was removed before every record was re-wrapped`);
  return open(kek, wrapped, Buffer.from(keyId, 'utf8'));
}

function header(keyId: string): Buffer {
  const id = Buffer.from(keyId, 'utf8');
  return Buffer.concat([Buffer.from([FORMAT_V1, id.length]), id]);
}

function parse(input: Uint8Array) {
  const bytes = Buffer.from(input);
  if (bytes.length < 2 || bytes[0] !== FORMAT_V1) throw new Error('Unsupported envelope format');
  const idLength = bytes[1]!;
  const idEnd = 2 + idLength;
  const wrapEnd = idEnd + IV + TAG + DEK;
  if (bytes.length < wrapEnd + IV + TAG) throw new Error('Truncated envelope');
  return {
    keyId: bytes.subarray(2, idEnd).toString('utf8'),
    wrapped: bytes.subarray(idEnd, wrapEnd),
    data: bytes.subarray(wrapEnd),
  };
}

/** iv | tag | ciphertext */
function seal(key: Buffer, plaintext: Buffer, aad: Buffer): Buffer {
  const iv = randomBytes(IV);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

function open(key: Buffer, sealed: Buffer, aad: Buffer): Buffer {
  const iv = sealed.subarray(0, IV);
  const tag = sealed.subarray(IV, IV + TAG);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(sealed.subarray(IV + TAG)), decipher.final()]);
}
