import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { API_URL, api, detailList, errorMessage, invalidFields, rateLimitScope, type ApiError } from '../src/lib/api';
import { erdIssuesFromError } from '../src/components/islands/app/erd';
import { createTranslate } from '../src/i18n/core';
import { publishedTriggerText } from '../src/components/islands/app/triggers';

/** F8 backend contract: error.details, error.requestId, 429 scope, publish trigger. */

const reply = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, statusText: String(status), headers: { get: () => null }, json: async () => body }) as unknown as Response;

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

async function failure(status: number, error: unknown): Promise<ApiError> {
  globalThis.fetch = jest.fn(async () => reply(status, { error })) as unknown as typeof fetch;
  try {
    await api.plan('00000000-0000-0000-0000-000000000000');
  } catch (reason) {
    return reason as ApiError;
  }
  throw new Error('expected a failure');
}

describe('error shape', () => {
  it('keeps details and requestId', async () => {
    const error = await failure(500, { code: 'INTERNAL_ERROR', message: 'Error interno', requestId: 'req-1' });
    expect(error).toMatchObject({ status: 500, code: 'INTERNAL_ERROR', requestId: 'req-1' });
    expect(errorMessage(error, createTranslate('en', {}))).toBe('Something went wrong (INTERNAL_ERROR). Try again. Reference: req-1');
  });

  it('known codes do not show the reference', async () => {
    const error = await failure(404, { code: 'PLAN_NOT_FOUND', message: 'Plan no encontrado', requestId: 'req-2' });
    expect(errorMessage(error)).toBe('That plan was deleted.');
  });

  it('reads VALIDATION_ERROR fields from details, and from the message of older servers', () => {
    const details = [{ path: 'config.model', message: 'Requerido' }];
    expect(invalidFields({ status: 422, code: 'VALIDATION_ERROR', message: 'x', details })).toEqual(['model']);
    expect(invalidFields({ status: 422, code: 'VALIDATION_ERROR', message: JSON.stringify(details) })).toEqual(['model']);
    expect(detailList({ status: 422, code: 'OTHER', message: '[]', details: [] }, 'VALIDATION_ERROR')).toBeNull();
  });

  it('reads ERD_INVALID problems from details', () => {
    const issues = [{ path: 'tables.0', message: 'Nombre repetido' }];
    expect(erdIssuesFromError({ status: 422, code: 'ERD_INVALID', message: 'x', details: issues })).toEqual(issues);
  });

  it('tells a personal rate limit from a workspace one', async () => {
    const mine = await failure(429, { code: 'RATE_LIMITED', message: 'x', details: { scope: 'user', action: 'planner', limit: 10, windowSeconds: 60 } });
    const team = await failure(429, { code: 'RATE_LIMITED', message: 'x', details: { scope: 'workspace' } });
    expect(rateLimitScope(mine)).toBe('user');
    expect(rateLimitScope(team)).toBe('workspace');
    expect(errorMessage(mine)).toBe('You’re going too fast. Wait a minute and try again.');
    expect(errorMessage(team)).toBe('This workspace reached its requests per minute. Wait a minute and try again.');
    expect(errorMessage({ status: 429, message: 'x' })).toBe('Too many requests. Wait a few minutes and try again.');
  });
});

describe('F8 endpoints', () => {
  it('says what publishing did to the trigger', () => {
    const t = createTranslate('en', {});
    expect(publishedTriggerText(t, 'en', { kind: 'MANUAL' })).toBe('');
    expect(publishedTriggerText(t, 'en', { kind: 'WEBHOOK', webhook: { id: 't', url: 'u' } })).toBe('The webhook is live.');
    expect(publishedTriggerText(t, 'en', { kind: 'SCHEDULE', nextRunAt: null })).toBe('Scheduled.');
    expect(publishedTriggerText(t, 'en', undefined)).toBe('');
  });
  it('publish returns the trigger with the one-time webhook secret', async () => {
    const body = { id: 'v', version: 2, publishedAt: '2026-12-01T00:00:00Z', trigger: { kind: 'WEBHOOK', webhook: { id: 't', url: 'https://api/hooks/t', secret: 's' } } };
    globalThis.fetch = jest.fn(async () => reply(201, body)) as unknown as typeof fetch;
    const result = await api.publish('w');
    expect(result.trigger?.webhook?.secret).toBe('s');
  });

  it('sends the confirmation in the body of destructive deletes', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    globalThis.fetch = jest.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
      seen.push({ url: String(url), init });
      return reply(202, { id: 'ws', deletionScheduledAt: '2026-12-30T00:00:00Z' });
    }) as unknown as typeof fetch;
    await api.deleteWorkspace('ws', 'acme');
    expect(seen[0]?.url).toBe(`${API_URL}/workspaces/ws`);
    expect(seen[0]?.init.method).toBe('DELETE');
    expect(JSON.parse(String(seen[0]?.init.body))).toEqual({ confirm: 'acme' });
  });

  it('approving a destructive migration sends the checksum and the confirmed names', async () => {
    const seen: RequestInit[] = [];
    globalThis.fetch = jest.fn(async (_url: string | URL | Request, init: RequestInit = {}) => {
      seen.push(init);
      return reply(200, {});
    }) as unknown as typeof fetch;
    await api.approveMigration('s', 'm', { checksum: 'a'.repeat(64), confirmDestructive: ['User'] });
    expect(JSON.parse(String(seen[0]?.body))).toEqual({ checksum: 'a'.repeat(64), confirmDestructive: ['User'] });
  });
});
