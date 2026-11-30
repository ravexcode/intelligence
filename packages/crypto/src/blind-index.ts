import { createHmac } from 'node:crypto';

/**
 * Blind index: deterministic HMAC-SHA256 to look a value up (e.g. by email)
 * without decrypting it. Uses its OWN key, never an encryption key.
 * `purpose` separates indexes so equal values in different columns don't match.
 */
export function blindIndex(key: Buffer, purpose: string, value: string): Buffer {
  return createHmac('sha256', key).update(`${purpose}\u0000${value}`, 'utf8').digest();
}

export function normalizeEmail(email: string): string {
  return email.trim().normalize('NFKC').toLowerCase();
}
