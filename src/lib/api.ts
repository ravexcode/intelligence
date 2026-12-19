/**
 * Thin API client for the Intelligence backend (Express + JWT).
 * The endpoint is injected by BaseLayout.astro from the server-side API_URL
 * env var (see .env.example); the access token is kept in browser storage so a
 * reload keeps the session ("remember me" uses localStorage, otherwise
 * sessionStorage).
 */
const API_URL_META = 'api-url';
// Only used when the layout did not inject an endpoint (unit tests, bare docs).
const LOCAL_API_URL = 'http://localhost:3000/api/v1';

/** Reads the endpoint from the meta tag the layout renders. */
export function resolveApiUrl(doc?: Document): string {
  const root = doc ?? (typeof document === 'undefined' ? undefined : document);
  return root?.querySelector(`meta[name="${API_URL_META}"]`)?.getAttribute('content') || LOCAL_API_URL;
}

export const API_URL = resolveApiUrl();

const API_ORIGIN = API_URL.replace(/\/api\/v1\/?$/, '');
const TOKEN_KEY = 'subq_access_token';

export type ApiError = { message: string; status: number; code?: string };

let accessToken: string | null = null;

/**
 * Stores the access token. `persist` maps to "remember me": when false the
 * token lives in sessionStorage and dies with the browser session.
 */
export function setAccessToken(token: string | null, persist = true) {
  accessToken = token;
  if (typeof localStorage === 'undefined') return;
  if (!token) {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    return;
  }
  if (persist) {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.setItem(TOKEN_KEY, token);
  }
}

export function getAccessToken(): string | null {
  if (accessToken) return accessToken;
  if (typeof localStorage !== 'undefined') {
    accessToken = localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
  }
  return accessToken;
}

/** The backend errors are `{ error: { code, message } }`; this unwraps them. */
export function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'status' in error) {
    const apiError = error as ApiError;
    if (apiError.code === 'EMAIL_TAKEN') return 'That email is already registered. Try signing in instead.';
    if (apiError.code === 'INVALID_CREDENTIALS') return 'That email and password don’t match.';
    if (apiError.code === 'UNAUTHORIZED') return 'Your session expired. Sign in again.';
    return apiError.message;
  }
  return 'Can’t reach the Intelligence API. Check that the backend is running.';
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const url = path.startsWith('http') ? path : `${API_URL}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    let body: { error?: string | { code?: string; message?: string }; message?: string } = {};
    try {
      body = await res.json();
    } catch {
      /* non-JSON error */
    }
    const nested = typeof body.error === 'object' && body.error !== null ? body.error : undefined;
    const error: ApiError = {
      status: res.status,
      message:
        nested?.message ??
        (typeof body.error === 'string' ? body.error : undefined) ??
        body.message ??
        res.statusText,
      ...(nested?.code ? { code: nested.code } : {}),
    };
    throw error;
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Shape of `req.user` in the backend: the decoded JWT payload. */
export type User = { sub: string; role?: string };
export type AuthResponse = { accessToken: string };
export type RegisterResponse = { id: string; email: string };

export const api = {
  // The health router lives at the server root, not under /api/v1.
  health: () => request<{ status: string }>(`${API_ORIGIN}/health`),
  // The backend owns the GitHub OAuth flow and redirects back to the app.
  githubAuthUrl: () => `${API_URL}/auth/oauth/github`,
  register: (email: string, password: string) =>
    request<RegisterResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<{ user: User }>('/auth/me'),
  // Stateless JWT: signing out just drops the token; the backend has no logout route.
  logout: () => setAccessToken(null),
};
