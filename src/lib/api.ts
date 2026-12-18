/**
 * Thin API client for the Intelligence backend (Express + JWT).
 * Base URL comes from PUBLIC_API_URL; auth pages use the mock fallback
 * until the backend is reachable from the browser.
 */
export const API_URL =
  (import.meta.env?.PUBLIC_API_URL as string | undefined) ?? 'http://localhost:3000/api/v1';

export type ApiError = { message: string; status: number; code?: string };

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (typeof localStorage !== 'undefined') {
    if (token) localStorage.setItem('subq_access_token', token);
    else localStorage.removeItem('subq_access_token');
  }
}

export function getAccessToken(): string | null {
  if (accessToken) return accessToken;
  if (typeof localStorage !== 'undefined') accessToken = localStorage.getItem('subq_access_token');
  return accessToken;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    let body: { error?: string; message?: string } = {};
    try {
      body = await res.json();
    } catch {
      /* non-JSON error */
    }
    const error: ApiError = {
      status: res.status,
      message: body.error ?? body.message ?? res.statusText,
    };
    throw error;
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export type User = { id: string; email: string; role: 'USER' | 'ADMIN' };
export type AuthResponse = { accessToken: string; user?: User };

export const api = {
  health: () => request<{ status: string }>('/health'),
  register: (email: string, password: string) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) }),
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request<User>('/auth/me'),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
};
