import { readConfig } from "@/config";
import { ApiError, codeForStatus, isBackendCode } from "@/core/errors";
import { expireSession, sessionStatus, sessionTransport, setReturnTo } from "@/core/session-store";
import type { ClientSurface, ErrorDetail, TokenResponse } from "@/core/types";

/**
 * The only place that talks to the API. Views never call this directly; they
 * use their domain hooks, which use core/query.ts, which uses this.
 *
 * Never logs request or response bodies.
 */

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  body?: unknown;
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
  /** Sent as Idempotency-Key. Use one key per user attempt (useMutation does this). */
  idempotencyKey?: string;
  /** false for the public auth endpoints: no Authorization header and no refresh on 401. */
  auth?: boolean;
}

/**
 * Value for X-Intelligence-Surface. The backend only accepts "api" | "zed" |
 * "agent" (common/actor.ts CLIENT_SURFACES); any other value, including "web",
 * is silently recorded as "api". The web client therefore declares "api".
 */
export const CLIENT_SURFACE: ClientSurface = "api";

/** Retry tuning for GET requests. Mutable only so tests can shorten waits. */
export const retryPolicy = {
  maxRetries: 3,
  baseDelayMs: 300,
  maxDelayMs: 8000,
  /** A Retry-After longer than this is not waited for: the error surfaces instead. */
  maxRetryAfterMs: 30_000,
};

const RETRYABLE_STATUS = new Set([429, 503]);

export function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const base = readConfig().apiBase;
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

function abortedError(): ApiError {
  return new ApiError({ status: 0, code: "aborted" });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortedError());
    const id = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(id);
      reject(abortedError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Retry-After as seconds or HTTP date, in ms. null when absent or invalid. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (!value) return null;
  const secs = Number(value);
  if (Number.isFinite(secs) && secs >= 0) return secs * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

function backoff(attempt: number): number {
  return Math.min(retryPolicy.maxDelayMs, retryPolicy.baseDelayMs * 2 ** attempt);
}

function isDetail(v: unknown): v is ErrorDetail {
  return !!v && typeof v === "object" && typeof (v as ErrorDetail).path === "string" && typeof (v as ErrorDetail).issue === "string";
}

/** Builds an ApiError from a failed response. The server message is dropped on purpose. */
export async function toApiError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const err = body && typeof body === "object" ? (body as { error?: unknown }).error : undefined;
  const e = err && typeof err === "object" ? (err as Record<string, unknown>) : {};
  const code = isBackendCode(e.code) ? e.code : codeForStatus(res.status);
  const details = Array.isArray(e.details) ? e.details.filter(isDetail).map((d) => ({ path: d.path, issue: d.issue })) : [];
  const requestId = typeof e.requestId === "string" ? e.requestId : res.headers.get("X-Request-Id");
  return new ApiError({ status: res.status, code, details, requestId });
}

async function send(method: HttpMethod, url: string, opts: RequestOptions): Promise<Response> {
  const headers = new Headers({ Accept: "application/json", "X-Intelligence-Surface": CLIENT_SURFACE });
  if (opts.body !== undefined) headers.set("Content-Type", "application/json");
  if (opts.idempotencyKey) headers.set("Idempotency-Key", opts.idempotencyKey);
  if (opts.auth !== false) sessionTransport.applyAuth(headers);
  try {
    return await fetch(url, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal,
      credentials: sessionTransport.credentials,
    });
  } catch (err) {
    if (opts.signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) throw abortedError();
    throw new ApiError({ status: 0, code: "network_error" });
  }
}

// ---------------------------------------------------------------- refresh

let refreshInFlight: Promise<boolean> | null = null;

/**
 * One refresh at a time: concurrent 401s share the same promise. Resolves
 * true when new tokens were accepted. Never throws.
 */
export function refreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  const body = sessionTransport.refreshBody();
  if (!body) return Promise.resolve(false);
  refreshInFlight = (async () => {
    try {
      const res = await send("POST", buildUrl("/auth/refresh"), { body, auth: false });
      if (!res.ok) return false;
      sessionTransport.accept((await res.json()) as TokenResponse);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

function currentPath(): string | null {
  return typeof location === "undefined" ? null : `${location.pathname}${location.search}`;
}

function onSessionLost(): void {
  if (sessionStatus.peek() === "authenticated") {
    setReturnTo(currentPath());
    expireSession();
  }
}

// ---------------------------------------------------------------- request

async function parseBody<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/**
 * Single API request.
 * - Errors become ApiError { status, code, details, requestId }.
 * - 401 on an authenticated call: one shared refresh, then the original call
 *   is retried once. If that fails the session becomes "expired".
 * - GET only: retried up to `retryPolicy.maxRetries` times on network error,
 *   429 and 503, with exponential backoff and Retry-After. Mutations never retry.
 */
export async function apiRequest<T>(method: HttpMethod, path: string, opts: RequestOptions = {}): Promise<T> {
  const url = buildUrl(path, opts.query);
  const canRetry = method === "GET";
  let refreshed = false;
  let attempt = 0;

  for (;;) {
    if (opts.signal?.aborted) throw abortedError();
    let res: Response;
    try {
      res = await send(method, url, opts);
    } catch (err) {
      if (canRetry && err instanceof ApiError && err.code === "network_error" && attempt < retryPolicy.maxRetries) {
        await sleep(backoff(attempt++), opts.signal);
        continue;
      }
      throw err;
    }

    if (res.ok) return parseBody<T>(res);

    if (res.status === 401 && opts.auth !== false) {
      if (!refreshed && sessionTransport.hasCredentials()) {
        refreshed = true;
        if (await refreshSession()) continue;
      }
      const err = await toApiError(res);
      onSessionLost();
      throw err;
    }

    if (canRetry && RETRYABLE_STATUS.has(res.status) && attempt < retryPolicy.maxRetries) {
      const retryAfter = parseRetryAfter(res.headers.get("Retry-After"));
      if (retryAfter === null || retryAfter <= retryPolicy.maxRetryAfterMs) {
        const wait = retryAfter ?? backoff(attempt);
        attempt++;
        await sleep(wait, opts.signal);
        continue;
      }
    }

    throw await toApiError(res);
  }
}

/** Test helper. */
export function resetApiState(): void {
  refreshInFlight = null;
}
