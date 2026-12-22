/**
 * Server-Sent Events over `fetch`. `EventSource` cannot send the
 * `Authorization` header and the access token must never go in a URL, so
 * the stream is read by hand and resumed with `Last-Event-ID`.
 */
import { API_URL, getAccessToken, refreshAccessToken } from './api';

export type StreamEvent = { id: number | null; event: string; data: string };
export type StreamStatus = 'connecting' | 'live' | 'reconnecting' | 'stopped';

/** Splits complete events off `buffer`; `rest` is the unfinished tail. */
export function parseSse(buffer: string): { events: StreamEvent[]; rest: string } {
  const text = buffer.replace(/\r\n?/g, '\n');
  const blocks = text.split('\n\n');
  const rest = blocks.pop() ?? '';
  const events: StreamEvent[] = [];
  for (const block of blocks) {
    let id: number | null = null;
    let event = 'message';
    const data: string[] = [];
    for (const line of block.split('\n')) {
      if (!line || line.startsWith(':')) continue; // Comment or keep-alive.
      const colon = line.indexOf(':');
      const field = colon === -1 ? line : line.slice(0, colon);
      const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
      if (field === 'id' && /^\d+$/.test(value)) id = Number(value);
      else if (field === 'event') event = value;
      else if (field === 'data') data.push(value);
    }
    if (data.length > 0 || id !== null) events.push({ id, event, data: data.join('\n') });
  }
  return { events, rest };
}

export type StreamOptions = {
  /** Resume after this sequence (0 replays everything the server keeps). */
  lastEventId?: number;
  onEvent: (event: StreamEvent) => void;
  onStatus?: (status: StreamStatus) => void;
  /** Waits between attempts; tests pass a fake. */
  sleep?: (ms: number) => Promise<void>;
};

const MAX_BACKOFF_MS = 30_000;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Opens `path` (relative to the API) and keeps it open: a dropped connection
 * reconnects with backoff from the last event received, and an expired access
 * token is renewed once. Stops for good when the session ended or `close()`.
 */
export function openEventStream(path: string, options: StreamOptions): () => void {
  const controller = new AbortController();
  const sleep = options.sleep ?? wait;
  let lastId = options.lastEventId ?? 0;
  let backoff = 1000;
  const status = (value: StreamStatus) => {
    if (!controller.signal.aborted || value === 'stopped') options.onStatus?.(value);
  };

  const connect = async (): Promise<'retry' | 'stop'> => {
    const token = getAccessToken();
    const res = await fetch(`${API_URL}${path}`, {
      signal: controller.signal,
      headers: {
        accept: 'text/event-stream',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(lastId > 0 ? { 'last-event-id': String(lastId) } : {}),
      },
    });
    if (res.status === 401) return (await refreshAccessToken()) === 'ok' ? 'retry' : 'stop';
    // 403 and 404: no access or the board is gone; retrying will not change it.
    if (res.status === 403 || res.status === 404) return 'stop';
    if (!res.ok || !res.body) return 'retry';

    status('live');
    backoff = 1000;
    const reader = res.body.getReader();
    // `close()` must also end a read that is waiting for the next event.
    const aborted = new Promise<never>((_, reject) =>
      controller.signal.addEventListener('abort', () => {
        void reader.cancel?.().catch(() => {});
        reject(new DOMException('Aborted', 'AbortError'));
      }, { once: true }),
    );
    aborted.catch(() => {});
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), aborted]);
      if (done) return 'retry';
      const parsed = parseSse(buffer + decoder.decode(value, { stream: true }));
      buffer = parsed.rest;
      for (const event of parsed.events) {
        if (event.id !== null) {
          if (event.id <= lastId) continue; // Already seen before a reconnect.
          lastId = event.id;
        }
        options.onEvent(event);
      }
    }
  };

  void (async () => {
    status('connecting');
    while (!controller.signal.aborted) {
      let next: 'retry' | 'stop';
      try {
        next = await connect();
      } catch {
        next = 'retry'; // Network error or the connection dropped.
      }
      if (controller.signal.aborted || next === 'stop') break;
      status('reconnecting');
      await sleep(backoff);
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
    }
    status('stopped');
  })();

  return () => controller.abort();
}
