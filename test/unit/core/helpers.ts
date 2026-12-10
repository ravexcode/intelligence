import { vi } from "vitest";
import { resetApiState, retryPolicy } from "@/core/api";
import { resetAuthState } from "@/core/auth";
import { resetOrgStore } from "@/core/org";
import { clearCache } from "@/core/query";
import { resetSessionStore } from "@/core/session-store";

export const API = "http://api.test/v1";

export function setupEnv(): void {
  vi.stubEnv("VITE_API_URL", "http://api.test");
  vi.stubEnv("VITE_API_VERSION", "v1");
  retryPolicy.baseDelayMs = 1;
  retryPolicy.maxDelayMs = 5;
}

export function resetCore(): void {
  resetSessionStore();
  resetApiState();
  resetOrgStore();
  resetAuthState();
  clearCache();
}

export interface Call {
  url: string;
  method: string;
  headers: Headers;
  body: unknown;
  signal: AbortSignal | undefined;
}

export type Reply = Response | Error | ((call: Call) => Response | Promise<Response>);

/** Fake fetch: replies are consumed in order; `route` replies by matcher first. */
export function fakeFetch(replies: Reply[] = [], route?: (call: Call) => Response | Promise<Response> | undefined) {
  const calls: Call[] = [];
  const queue = [...replies];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const call: Call = {
      url,
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      signal: init?.signal ?? undefined,
    };
    calls.push(call);
    if (call.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const routed = route?.(call);
    if (routed) return routed;
    const next = queue.shift();
    if (!next) throw new Error(`unexpected fetch ${call.method} ${url}`);
    if (next instanceof Error) throw next;
    return typeof next === "function" ? next(call) : next;
  });
  vi.stubGlobal("fetch", fn);
  return { fn, calls };
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}

export function apiError(status: number, code: string, extra: Record<string, unknown> = {}): Response {
  return json(status, { error: { code, message: "internal server text that must not leak", ...extra } });
}

export const tokens = (n = 1) => ({
  accessToken: `access-${n}`,
  refreshToken: `int_rt_${n}`,
  expiresIn: 900,
  tokenType: "Bearer" as const,
});
