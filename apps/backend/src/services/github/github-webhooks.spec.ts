import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifySignature } from './github-webhooks.controller.js';

describe('verifySignature (GitHub X-Hub-Signature-256)', () => {
  const secret = 'webhook-secret';
  const body = Buffer.from('{"action":"opened"}');
  const valid = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

  it('accepts the exact HMAC of the raw body', () => {
    expect(verifySignature(secret, body, valid)).toBe(true);
  });

  it.each([
    ['missing header', undefined],
    ['wrong scheme', valid.replace('sha256=', 'sha1=')],
    ['truncated', valid.slice(0, -2)],
    ['other secret', `sha256=${createHmac('sha256', 'nope').update(body).digest('hex')}`],
  ])('rejects %s', (_, header) => {
    expect(verifySignature(secret, body, header)).toBe(false);
  });

  it('rejects a tampered body', () => {
    expect(verifySignature(secret, Buffer.from('{"action":"closed"}'), valid)).toBe(false);
  });
});
