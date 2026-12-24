/**
 * @jest-environment node
 */
import { describe, expect, it, jest } from '@jest/globals';
import { API_URL, setAccessToken } from '../src/lib/api';
import { openEventStream, parseSse, type StreamEvent, type StreamStatus } from '../src/lib/stream';

/** A fetch body that yields `chunks` and then ends (or never ends with `hang`). */
function body(chunks: string[], hang = false) {
  const encoder = new TextEncoder();
  let index = 0;
  return {
    getReader: () => ({
      read: () =>
        index < chunks.length
          ? Promise.resolve({ done: false, value: encoder.encode(chunks[index++]) })
          : hang
            ? new Promise<never>(() => {})
            : Promise.resolve({ done: true, value: undefined }),
    }),
  };
}

const response = (status: number, chunks: string[] = [], hang = false) =>
  ({ ok: status >= 200 && status < 300, status, body: body(chunks, hang), json: async () => ({}) }) as unknown as Response;

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('parseSse', () => {
  it('splits complete events and keeps the unfinished tail', () => {
    const { events, rest } = parseSse('id: 3\nevent: card.moved\ndata: {"a":1}\n\n: keep-alive\n\nid: 4\ndata: x');
    expect(events).toEqual([{ id: 3, event: 'card.moved', data: '{"a":1}' }]);
    expect(rest).toBe('id: 4\ndata: x');
  });

  it('joins multi-line data, accepts CRLF and ignores comments', () => {
    const { events } = parseSse(':hi\r\ndata: one\r\ndata: two\r\n\r\n');
    expect(events).toEqual([{ id: null, event: 'message', data: 'one\ntwo' }]);
  });
});

describe('openEventStream', () => {
  it('sends the token and Last-Event-ID, and resumes from the last event after a drop', async () => {
    setAccessToken('token-1');
    const seen: StreamEvent[] = [];
    const statuses: StreamStatus[] = [];
    const requests: RequestInit[] = [];
    let attempt = 0;
    globalThis.fetch = jest.fn(async (_url: string | URL | Request, init: RequestInit = {}) => {
      requests.push(init);
      attempt++;
      // First connection: two events split across chunks, then the server drops it.
      if (attempt === 1) return response(200, ['id: 5\nevent: card.created\nda', 'ta: {}\n\nid: 6\nevent: card.moved\ndata: {}\n\n']);
      // The reconnect replays 6 (already seen) and sends 7; then stays open.
      return response(200, ['id: 6\nevent: card.moved\ndata: {}\n\nid: 7\nevent: comment.created\ndata: {}\n\n'], true);
    }) as typeof fetch;

    const close = openEventStream('/boards/b1/stream', {
      lastEventId: 4,
      onEvent: (event) => seen.push(event),
      onStatus: (status) => statuses.push(status),
      sleep: async () => {},
    });
    for (let i = 0; i < 10; i++) await flush();
    close();
    await flush();

    expect((globalThis.fetch as jest.Mock).mock.calls[0]?.[0]).toBe(`${API_URL}/boards/b1/stream`);
    const headers = requests.map((init) => init.headers as Record<string, string>);
    expect(headers[0]).toMatchObject({ authorization: 'Bearer token-1', 'last-event-id': '4' });
    expect(headers[1]).toMatchObject({ 'last-event-id': '6' });
    expect(seen.map((event) => event.id)).toEqual([5, 6, 7]);
    expect(statuses).toEqual(['connecting', 'live', 'reconnecting', 'live', 'stopped']);
  });

  it('renews an expired token once, then stops when the session is gone', async () => {
    setAccessToken('old');
    const paths: string[] = [];
    globalThis.fetch = jest.fn(async (url: string | URL | Request) => {
      paths.push(String(url).replace(API_URL, ''));
      return String(url).endsWith('/auth/refresh')
        ? ({ ok: false, status: 401, statusText: '401', json: async () => ({ error: { code: 'SESSION_REVOKED' } }) } as unknown as Response)
        : response(401);
    }) as typeof fetch;
    const statuses: StreamStatus[] = [];
    openEventStream('/boards/b1/stream', { onEvent: () => {}, onStatus: (status) => statuses.push(status), sleep: async () => {} });
    for (let i = 0; i < 10; i++) await flush();
    expect(paths).toEqual(['/boards/b1/stream', '/auth/refresh']);
    expect(statuses).toEqual(['connecting', 'stopped']);
  });

  it('behind the Netlify proxy (26 s cut, 504 on timeout) it keeps reconnecting; a live connection resets the backoff', async () => {
    let attempt = 0;
    const requests: RequestInit[] = [];
    globalThis.fetch = jest.fn(async (_url: string | URL | Request, init: RequestInit = {}) => {
      requests.push(init);
      attempt++;
      if (attempt === 1) return response(200, ['id: 1\ndata: {}\n\n']); // cut by the proxy
      if (attempt === 2) return response(504); // proxy timeout page
      if (attempt === 3) return response(200, ['id: 2\ndata: {}\n\n']); // cut again
      return response(200, [], true);
    }) as typeof fetch;
    const waits: number[] = [];
    const seen: (number | null)[] = [];
    const close = openEventStream('/boards/b1/stream', { onEvent: (event) => seen.push(event.id), sleep: async (ms) => void waits.push(ms) });
    for (let i = 0; i < 20; i++) await flush();
    close();
    expect(seen).toEqual([1, 2]);
    expect(waits).toEqual([1000, 2000, 1000]);
    expect((requests[3]?.headers as Record<string, string>)['last-event-id']).toBe('2');
  });

  it('does not retry a board it cannot read', async () => {
    globalThis.fetch = jest.fn(async () => response(404)) as typeof fetch;
    const statuses: StreamStatus[] = [];
    openEventStream('/boards/gone/stream', { onEvent: () => {}, onStatus: (status) => statuses.push(status), sleep: async () => {} });
    for (let i = 0; i < 5; i++) await flush();
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(statuses).toEqual(['connecting', 'stopped']);
  });
});
