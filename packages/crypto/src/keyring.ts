/**
 * KEK (key-encryption key) registry. KEKs live OUTSIDE the database
 * (env / secret manager) and are never persisted. Each has a stable `keyId`
 * ("kek-v1", "kek-v2", ...) that is stored next to every encrypted value.
 *
 *   ENCRYPTION_KEKS="kek-v1:<base64 32 bytes>,kek-v2:<base64 32 bytes>"
 *   ENCRYPTION_ACTIVE_KEK_ID="kek-v2"
 *
 * Rotation: add v2, make it active, re-wrap DEKs in the background (`rewrap`),
 * and remove v1 only when no record references it anymore. Never replace a key in place.
 */
export interface Keyring {
  activeKeyId: string;
  keys: ReadonlyMap<string, Buffer>;
}

const KEY_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function parseKeyring(keksRaw: string, activeKeyId: string): Keyring {
  const keys = new Map<string, Buffer>();
  for (const entry of keksRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)) {
    const separator = entry.indexOf(':');
    if (separator <= 0)
      throw new Error('ENCRYPTION_KEKS entries must look like "<keyId>:<base64>"');
    const keyId = entry.slice(0, separator);
    const key = Buffer.from(entry.slice(separator + 1), 'base64');
    if (!KEY_ID.test(keyId)) throw new Error(`Invalid KEK id "${keyId}"`);
    if (key.length !== 32)
      throw new Error(`KEK "${keyId}" must be 32 bytes (base64 of 32 random bytes)`);
    if (keys.has(keyId)) throw new Error(`Duplicated KEK id "${keyId}"`);
    keys.set(keyId, key);
  }
  if (!keys.has(activeKeyId)) {
    throw new Error(`ENCRYPTION_ACTIVE_KEK_ID "${activeKeyId}" is not present in ENCRYPTION_KEKS`);
  }
  return { activeKeyId, keys };
}

/** Numeric version derived from ids like "kek-v3" (0 when not versioned). */
export function keyVersion(keyId: string): number {
  const match = /v(\d+)$/.exec(keyId);
  return match ? Number(match[1]) : 0;
}

export function parseSecretKey(raw: string, name: string): Buffer {
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new Error(`${name} must be 32 bytes (base64 of 32 random bytes)`);
  return key;
}
