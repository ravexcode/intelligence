import { randomBytes } from 'node:crypto';
import {
  blindIndex,
  decrypt,
  encrypt,
  envelopeKeyId,
  keyVersion,
  normalizeEmail,
  parseKeyring,
  rewrap,
  uuidv7,
} from './index.js';

const k1 = randomBytes(32).toString('base64');
const k2 = randomBytes(32).toString('base64');
const ctx = 'users.email:0197c0de-0000-7000-8000-000000000001';

describe('envelope encryption', () => {
  const keyring = parseKeyring(`kek-v1:${k1}`, 'kek-v1');

  it('round-trips and never contains the plaintext', () => {
    const env = encrypt(keyring, 'dev@example.com', ctx);
    expect(env.keyId).toBe('kek-v1');
    expect(env.bytes.includes(Buffer.from('dev@example.com'))).toBe(false);
    expect(decrypt(keyring, env.bytes, ctx)).toBe('dev@example.com');
  });

  it('uses a fresh DEK/IV per value (same input -> different ciphertext)', () => {
    const a = encrypt(keyring, 'same', ctx).bytes;
    const b = encrypt(keyring, 'same', ctx).bytes;
    expect(a.equals(b)).toBe(false);
  });

  it('rejects tampering and a different context (row swap)', () => {
    const env = encrypt(keyring, 'secret', ctx);
    const tampered = Buffer.from(env.bytes);
    tampered[tampered.length - 1]! ^= 0xff;
    expect(() => decrypt(keyring, tampered, ctx)).toThrow();
    expect(() => decrypt(keyring, env.bytes, 'users.email:other')).toThrow();
  });

  it('rotates without touching data: v1 and v2 coexist, rewrap moves records to v2', () => {
    const old = encrypt(keyring, 'rotate-me', ctx);
    const both = parseKeyring(`kek-v1:${k1},kek-v2:${k2}`, 'kek-v2');

    expect(decrypt(both, old.bytes, ctx)).toBe('rotate-me'); // old data still readable
    const moved = rewrap(both, old.bytes);
    expect(moved.keyId).toBe('kek-v2');
    expect(envelopeKeyId(moved.bytes)).toBe('kek-v2');

    const onlyV2 = parseKeyring(`kek-v2:${k2}`, 'kek-v2');
    expect(decrypt(onlyV2, moved.bytes, ctx)).toBe('rotate-me');
    expect(() => decrypt(onlyV2, old.bytes, ctx)).toThrow(/Unknown KEK/);
  });

  it('validates the keyring', () => {
    expect(() => parseKeyring(`kek-v1:${k1}`, 'kek-v9')).toThrow();
    expect(() => parseKeyring('kek-v1:short', 'kek-v1')).toThrow();
    expect(keyVersion('kek-v12')).toBe(12);
  });
});

describe('blind index', () => {
  const key = randomBytes(32);

  it('is deterministic over normalized emails and separated by purpose', () => {
    const a = blindIndex(key, 'users.email', normalizeEmail(' Dev@Example.com '));
    const b = blindIndex(key, 'users.email', normalizeEmail('dev@example.com'));
    expect(a.equals(b)).toBe(true);
    expect(blindIndex(key, 'other', 'dev@example.com').equals(a)).toBe(false);
  });
});

describe('uuidv7', () => {
  it('is a time-ordered v7 uuid', () => {
    const a = uuidv7(1_000);
    const b = uuidv7(2_000);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
  });
});
