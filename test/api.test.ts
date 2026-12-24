import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  API_URL,
  ERROR_TEXT,
  LEGACY_TOKEN_KEY,
  SIGN_OUT_PENDING_KEY,
  api,
  dropLegacyToken,
  errorMessage,
  getAccessToken,
  refreshAccessToken,
  resolveApiUrl,
  resolveBackendUrl,
  setAccessToken,
  setUnauthorizedHandler,
  signOutPending,
} from '../src/lib/api';
import { describeUserAgent } from '../src/lib/user-agent';
import { sortSessions } from '../src/components/islands/app/sessions';

type Call = { url: string; init: RequestInit };
const calls: Call[] = [];

/** jsdom has no fetch API, so responses are plain objects with the parts the client reads. */
const json = (status: number, body: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    json: async () => {
      if (status === 204) throw new SyntaxError('No body');
      return body;
    },
  }) as unknown as Response;

/** Answers each request with the first handler whose path matches. */
function mockFetch(handlers: Record<string, (call: Call) => Response | Promise<Response>>) {
  globalThis.fetch = jest.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const call = { url: String(input), init };
    calls.push(call);
    const path = call.url.replace(API_URL, '');
    const handler = Object.entries(handlers).find(([key]) => path === key || path.startsWith(`${key}?`))?.[1];
    if (!handler) throw new TypeError('Failed to fetch');
    return handler(call);
  }) as typeof fetch;
}

const authHeader = (call: Call) => (call.init.headers as Record<string, string>).authorization;

describe('api client', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setAccessToken(null);
    calls.length = 0;
  });
  afterEach(() => {
    setUnauthorizedHandler(() => {});
    Reflect.deleteProperty(navigator, 'locks');
  });

  it('falls back to the local backend when no endpoint was injected', () => {
    expect(API_URL).toBe('http://localhost:3000/api/v1');
  });

  it('reads the endpoint injected by the layout', () => {
    const meta = document.createElement('meta');
    meta.name = 'api-url';
    meta.content = 'https://api.example.com/api/v1';
    document.head.appendChild(meta);

    try {
      expect(resolveApiUrl()).toBe('https://api.example.com/api/v1');
    } finally {
      meta.remove();
    }
  });

  it('production: relative API_URL behind the Netlify proxy, OAuth on the absolute backend', () => {
    const api = document.createElement('meta');
    api.name = 'api-url';
    api.content = '/api/v1';
    document.head.appendChild(api);
    try {
      expect(resolveApiUrl()).toBe('/api/v1');
      // Without BACKEND_API_URL the backend is the same URL (local development).
      expect(resolveBackendUrl()).toBe('/api/v1');
      const backend = document.createElement('meta');
      backend.name = 'backend-api-url';
      backend.content = 'https://intelligence-backend.vercel.app/api/v1';
      document.head.appendChild(backend);
      try {
        expect(resolveBackendUrl()).toBe('https://intelligence-backend.vercel.app/api/v1');
      } finally {
        backend.remove();
      }
    } finally {
      api.remove();
    }
  });

  it('keeps the access token in memory only and deletes the old stored one', async () => {
    localStorage.setItem(LEGACY_TOKEN_KEY, 'old');
    sessionStorage.setItem(LEGACY_TOKEN_KEY, 'old');
    dropLegacyToken();
    expect(localStorage.getItem(LEGACY_TOKEN_KEY)).toBeNull();
    expect(sessionStorage.getItem(LEGACY_TOKEN_KEY)).toBeNull();

    mockFetch({ '/auth/login': () => json(200, { accessToken: 'token-1', expiresIn: 900 }) });
    await api.login('ana@example.com', 'password-1', false);

    expect(getAccessToken()).toBe('token-1');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(calls[0]!.init.credentials).toBe('include');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ email: 'ana@example.com', password: 'password-1', remember: false });
  });

  it('renews an expired token once and repeats the request', async () => {
    setAccessToken('stale');
    mockFetch({
      '/auth/refresh': () => json(200, { accessToken: 'fresh', expiresIn: 900 }),
      '/workspaces': (call) =>
        authHeader(call) === 'Bearer fresh' ? json(200, { data: [] }) : json(401, { error: { code: 'UNAUTHORIZED' } }),
    });

    await expect(api.workspaces()).resolves.toEqual({ data: [] });
    expect(calls.map((call) => call.url.replace(API_URL, ''))).toEqual(['/workspaces', '/auth/refresh', '/workspaces']);
    expect(calls[1]!.init.credentials).toBe('include');
    // Data routes do not need the cookie.
    expect(calls[0]!.init.credentials).toBeUndefined();
  });

  it('shares one refresh between requests that fail together', async () => {
    setAccessToken('stale');
    let finish = () => {};
    const gate = new Promise<void>((resolve) => (finish = resolve));
    mockFetch({
      '/auth/refresh': async () => {
        await gate;
        return json(200, { accessToken: 'fresh' });
      },
      '/workspaces': (call) =>
        authHeader(call) === 'Bearer fresh' ? json(200, { data: [] }) : json(401, { error: { code: 'UNAUTHORIZED' } }),
      '/auth/me': (call) =>
        authHeader(call) === 'Bearer fresh' ? json(200, { user: { sub: 'u1' } }) : json(401, { error: { code: 'UNAUTHORIZED' } }),
    });

    const both = Promise.all([api.workspaces(), api.me()]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    finish();
    await both;
    expect(calls.filter((call) => call.url.endsWith('/auth/refresh'))).toHaveLength(1);
  });

  it('renews inside the cross-tab lock', async () => {
    const names: string[] = [];
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: (name: string, task: () => Promise<unknown>) => (names.push(name), task()) },
    });
    mockFetch({ '/auth/refresh': () => json(200, { accessToken: 'fresh' }) });

    await expect(refreshAccessToken()).resolves.toBe('ok');
    expect(names).toEqual(['intelligence-auth-refresh']);
  });

  it('reports why a session ended and does not retry forever', async () => {
    const reasons: unknown[] = [];
    setUnauthorizedHandler((reason) => reasons.push(reason));
    setAccessToken('stale');
    mockFetch({
      '/auth/refresh': () => json(401, { error: { code: 'SESSION_REUSED' } }),
      '/workspaces': () => json(401, { error: { code: 'UNAUTHORIZED' } }),
    });

    await expect(api.workspaces()).rejects.toMatchObject({ status: 401 });
    expect(reasons).toEqual(['ended']);
    expect(getAccessToken()).toBeNull();
  });

  it('gives no reason when there was no session to begin with', async () => {
    const reasons: unknown[] = [];
    setUnauthorizedHandler((reason) => reasons.push(reason));
    mockFetch({
      '/auth/refresh': () => json(401, { error: { code: 'SESSION_INVALID' } }),
      '/auth/me': () => json(401, { error: { code: 'UNAUTHORIZED' } }),
    });

    await expect(api.me()).rejects.toMatchObject({ status: 401 });
    expect(reasons).toEqual([null]);
  });

  it('treats a network failure while renewing as an error, not a sign-out', async () => {
    const reasons: unknown[] = [];
    setUnauthorizedHandler((reason) => reasons.push(reason));
    setAccessToken('stale');
    mockFetch({ '/workspaces': () => json(401, { error: { code: 'UNAUTHORIZED' } }) });

    await expect(api.workspaces()).rejects.toThrow('Failed to fetch');
    expect(reasons).toEqual([]);
  });

  it('SESSION_REVOKED ends the session like SESSION_REUSED', async () => {
    setAccessToken('stale');
    mockFetch({ '/auth/refresh': () => json(401, { error: { code: 'SESSION_REVOKED' } }) });
    await expect(refreshAccessToken()).resolves.toBe('ended');
  });

  it('a refused origin is a deployment error, not a sign-out', async () => {
    const reasons: unknown[] = [];
    setUnauthorizedHandler((reason) => reasons.push(reason));
    setAccessToken('kept');
    mockFetch({ '/auth/refresh': () => json(403, { error: { code: 'ORIGIN_NOT_ALLOWED' } }) });
    await expect(refreshAccessToken()).rejects.toMatchObject({ status: 403, code: 'ORIGIN_NOT_ALLOWED' });
    expect(getAccessToken()).toBe('kept');
    expect(reasons).toEqual([]);
  });

  it('signs out on the server and forgets the token', async () => {
    setAccessToken('token');
    mockFetch({ '/auth/logout': () => json(204, null) });
    await api.logout();
    expect(calls[0]!.url).toBe(`${API_URL}/auth/logout`);
    expect(calls[0]!.init).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(getAccessToken()).toBeNull();
    expect(signOutPending()).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it('a session the server already ended counts as signed out', async () => {
    setAccessToken('token');
    mockFetch({ '/auth/logout': () => json(401, { error: { code: 'SESSION_REVOKED' } }) });
    await api.logout();
    expect(getAccessToken()).toBeNull();
    expect(signOutPending()).toBe(false);
  });

  it.each([
    ['offline', () => mockFetch({}), 0],
    ['a server error', () => mockFetch({ '/auth/logout': () => json(500, { error: { code: 'INTERNAL' } }) }), 500],
  ])('a sign-out that fails (%s) is reported and blocks the next renewal', async (_case, setup, status) => {
    setAccessToken('token');
    setup();
    const failure = await api.logout().then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(failure).toMatchObject({ status, code: 'SIGN_OUT_FAILED' });
    expect(errorMessage(failure)).toBe(ERROR_TEXT.SIGN_OUT_FAILED);
    // Still signed in here, and nothing secret was stored: only the flag.
    expect(getAccessToken()).toBe('token');
    expect(signOutPending()).toBe(true);
    expect(Object.keys(localStorage)).toEqual([SIGN_OUT_PENDING_KEY]);
    expect(localStorage.getItem(SIGN_OUT_PENDING_KEY)).toBe('1');
    expect(sessionStorage.length).toBe(0);

    // The next page load must not renew from the cookie: it retries the sign-out instead.
    setAccessToken(null);
    calls.length = 0;
    mockFetch({ '/auth/refresh': () => json(200, { accessToken: 'silent' }) });
    await expect(refreshAccessToken()).resolves.toBe('expired');
    expect(calls.map((call) => call.url.replace(API_URL, ''))).toEqual(['/auth/logout']);
    expect(getAccessToken()).toBeNull();
    expect(signOutPending()).toBe(true);

    // Once the server confirms, the flag goes and the session is still not renewed.
    calls.length = 0;
    mockFetch({ '/auth/logout': () => json(204, null), '/auth/refresh': () => json(200, { accessToken: 'silent' }) });
    await expect(refreshAccessToken()).resolves.toBe('expired');
    expect(calls.map((call) => call.url.replace(API_URL, ''))).toEqual(['/auth/logout']);
    expect(signOutPending()).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it('a request that hits 401 during a pending sign-out does not renew the session', async () => {
    const reasons: unknown[] = [];
    setUnauthorizedHandler((reason) => reasons.push(reason));
    setAccessToken('token');
    localStorage.setItem(SIGN_OUT_PENDING_KEY, '1');
    mockFetch({
      '/auth/me': () => json(401, { error: { code: 'UNAUTHORIZED' } }),
      '/auth/refresh': () => json(200, { accessToken: 'silent' }),
    });
    await expect(api.me()).rejects.toMatchObject({ status: 401 });
    expect(calls.some((call) => call.url.endsWith('/auth/refresh'))).toBe(false);
    expect(getAccessToken()).toBeNull();
    expect(reasons).toEqual(['expired']);
  });

  it('signing in again clears a pending sign-out', async () => {
    localStorage.setItem(SIGN_OUT_PENDING_KEY, '1');
    mockFetch({ '/auth/login': () => json(200, { accessToken: 'new' }) });
    await api.login('ana@example.com', 'password-1');
    expect(signOutPending()).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it('trades the OAuth code for a session', async () => {
    mockFetch({ '/auth/session/exchange': () => json(200, { accessToken: 'oauth-token' }) });
    await api.exchangeCode('code-1');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ code: 'code-1' });
    expect(getAccessToken()).toBe('oauth-token');
  });

  it('revoking every session drops the local one', async () => {
    setAccessToken('token');
    mockFetch({ '/auth/sessions': () => json(204, null) });
    await api.revokeAllSessions();
    expect(calls[0]!.init.method).toBe('DELETE');
    expect(getAccessToken()).toBeNull();
  });

  it('points GitHub sign-in at the backend', () => {
    expect(api.githubAuthUrl()).toBe(`${API_URL}/auth/oauth/github`);
  });

  it('OWNER/ADMIN switch for the own-key fallback after the AI credits', async () => {
    mockFetch({ '/workspaces/ws/billing/llm-fallback': () => json(200, { enabled: false }) });
    await expect(api.setLlmFallback('ws', false)).resolves.toEqual({ enabled: false });
    expect(calls[0]!.init.method).toBe('PUT');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ enabled: false });
  });
});

describe('sessions list', () => {
  it('names browsers and systems', () => {
    expect(
      describeUserAgent('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0'),
    ).toBe('Firefox · Linux');
    expect(
      describeUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
      ),
    ).toBe('Edge · Windows');
    expect(
      describeUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('Safari · iOS');
    expect(describeUserAgent('curl/8.5.0')).toBeNull();
    expect(describeUserAgent(null)).toBeNull();
  });

  it('puts this device first, then the most recent', () => {
    const row = (id: string, current: boolean, lastUsedAt: string) => ({
      id,
      current,
      lastUsedAt,
      createdAt: lastUsedAt,
      expiresAt: lastUsedAt,
      userAgent: null,
    });
    const sorted = sortSessions([
      row('old', false, '2026-12-01T00:00:00Z'),
      row('new', false, '2026-12-20T00:00:00Z'),
      row('me', true, '2026-11-01T00:00:00Z'),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(['me', 'new', 'old']);
  });
});
