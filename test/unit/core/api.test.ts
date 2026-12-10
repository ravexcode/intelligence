import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest, buildUrl, CLIENT_SURFACE, parseRetryAfter, retryPolicy } from "@/core/api";
import { ApiError, userMessage } from "@/core/errors";
import { peekReturnTo, sessionStatus, sessionTransport, startSession } from "@/core/session-store";
import { API, apiError, fakeFetch, json, resetCore, setupEnv, tokens } from "./helpers";

beforeEach(() => {
  setupEnv();
  resetCore();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function catchErr(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error("expected rejection");
}

describe("config usage", () => {
  it("builds URLs from readConfig().apiBase and drops empty query values", () => {
    expect(buildUrl("/orgs", { limit: 25, cursor: undefined, status: "" })).toBe(`${API}/orgs?limit=25`);
    vi.stubEnv("VITE_API_URL", "https://other.test/");
    expect(buildUrl("me")).toBe("https://other.test/v1/me");
  });
});

describe("headers", () => {
  it("sends surface, bearer, json content type and idempotency key", async () => {
    startSession(tokens(1));
    const { calls } = fakeFetch([json(201, { id: "x" })]);
    await apiRequest("POST", "/orgs/o/projects/p/issues", { body: { title: "t" }, idempotencyKey: "key-1" });
    const h = calls[0]!.headers;
    expect(h.get("X-Intelligence-Surface")).toBe(CLIENT_SURFACE);
    expect(["api", "zed", "agent"]).toContain(h.get("X-Intelligence-Surface"));
    expect(h.get("Authorization")).toBe("Bearer access-1");
    expect(h.get("Content-Type")).toBe("application/json");
    expect(h.get("Idempotency-Key")).toBe("key-1");
    expect(calls[0]!.body).toEqual({ title: "t" });
  });

  it("omits Authorization on public auth calls and Idempotency-Key when not given", async () => {
    startSession(tokens(1));
    const { calls } = fakeFetch([json(200, { authorizationUrl: "https://github.com/x", state: "s" })]);
    await apiRequest("POST", "/auth/github/start", { body: {}, auth: false });
    expect(calls[0]!.headers.get("Authorization")).toBeNull();
    expect(calls[0]!.headers.get("Idempotency-Key")).toBeNull();
  });
});

describe("error normalization", () => {
  it("keeps code, details and requestId but never the server message", async () => {
    fakeFetch([
      apiError(400, "validation_failed", { details: [{ path: "body.title", issue: "Too small" }], requestId: "req-1" }),
    ]);
    const err = await catchErr(apiRequest("POST", "/x", { body: {} }));
    expect(err).toMatchObject({ status: 400, code: "validation_failed", requestId: "req-1" });
    expect(err.details).toEqual([{ path: "body.title", issue: "Too small" }]);
    expect(err.message).not.toContain("internal server text");
    expect(JSON.stringify(err)).not.toContain("internal server text");
    expect(userMessage(err.code)).toMatch(/Revisa/);
  });

  it("falls back to a code by status and X-Request-Id for non JSON bodies", async () => {
    fakeFetch([new Response("<html>oops</html>", { status: 502, headers: { "X-Request-Id": "rid-9" } })]);
    const err = await catchErr(apiRequest("POST", "/x"));
    expect(err).toMatchObject({ status: 502, code: "service_unavailable", requestId: "rid-9" });
  });

  it("maps fetch failures to network_error", async () => {
    fakeFetch([new TypeError("Failed to fetch")]);
    const err = await catchErr(apiRequest("POST", "/x"));
    expect(err).toMatchObject({ status: 0, code: "network_error" });
  });

  it("ignores unknown codes from the body", async () => {
    fakeFetch([apiError(403, "something_new")]);
    expect((await catchErr(apiRequest("GET", "/x"))).code).toBe("forbidden");
  });
});

describe("401 refresh", () => {
  it("refreshes once and retries the original request", async () => {
    startSession(tokens(1));
    const { calls } = fakeFetch([apiError(401, "unauthenticated"), json(200, tokens(2)), json(200, { ok: true })]);
    await expect(apiRequest("GET", "/me")).resolves.toEqual({ ok: true });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      `GET ${API}/me`,
      `POST ${API}/auth/refresh`,
      `GET ${API}/me`,
    ]);
    expect(calls[1]!.body).toEqual({ refreshToken: "int_rt_1" });
    expect(calls[1]!.headers.get("Authorization")).toBeNull();
    expect(calls[2]!.headers.get("Authorization")).toBe("Bearer access-2");
  });

  it("shares a single refresh between concurrent 401s", async () => {
    startSession(tokens(1));
    let refreshes = 0;
    fakeFetch([], (call) => {
      if (call.url.endsWith("/auth/refresh")) {
        refreshes++;
        return new Promise((r) => setTimeout(() => r(json(200, tokens(2))), 5));
      }
      return call.headers.get("Authorization") === "Bearer access-2"
        ? json(200, { url: call.url })
        : apiError(401, "unauthenticated");
    });
    const results = await Promise.all([apiRequest("GET", "/a"), apiRequest("GET", "/b"), apiRequest("POST", "/c")]);
    expect(refreshes).toBe(1);
    expect(results).toHaveLength(3);
  });

  it("marks the session expired and remembers the path when refresh fails", async () => {
    history.replaceState(null, "", "/projects/p1/issues?status=open");
    startSession(tokens(1));
    const { calls } = fakeFetch([apiError(401, "unauthenticated"), apiError(401, "unauthenticated")]);
    const err = await catchErr(apiRequest("GET", "/me"));
    expect(err.code).toBe("unauthenticated");
    expect(calls).toHaveLength(2);
    expect(sessionStatus.value).toBe("expired");
    expect(sessionTransport.hasCredentials()).toBe(false);
    expect(peekReturnTo()).toBe("/projects/p1/issues?status=open");
  });

  it("does not loop when the retried request is 401 again", async () => {
    startSession(tokens(1));
    const { calls } = fakeFetch([apiError(401, "unauthenticated"), json(200, tokens(2)), apiError(401, "unauthenticated")]);
    await catchErr(apiRequest("GET", "/me"));
    expect(calls).toHaveLength(3);
    expect(sessionStatus.value).toBe("expired");
  });

  it("does not refresh for public auth calls", async () => {
    startSession(tokens(1));
    const { calls } = fakeFetch([apiError(401, "unauthenticated")]);
    await catchErr(apiRequest("GET", "/auth/github/callback", { auth: false, query: { code: "c", state: "s" } }));
    expect(calls).toHaveLength(1);
    expect(sessionStatus.value).toBe("authenticated");
  });
});

describe("retry rules", () => {
  it("retries GET on network error, 503 and 429 up to 3 times", async () => {
    const { calls } = fakeFetch([
      new TypeError("down"),
      apiError(503, "service_unavailable"),
      apiError(429, "rate_limited"),
      json(200, { ok: 1 }),
    ]);
    await expect(apiRequest("GET", "/x")).resolves.toEqual({ ok: 1 });
    expect(calls).toHaveLength(4);
  });

  it("gives up after 3 retries", async () => {
    const { calls } = fakeFetch(Array.from({ length: 5 }, () => apiError(503, "service_unavailable")));
    expect((await catchErr(apiRequest("GET", "/x"))).code).toBe("service_unavailable");
    expect(calls).toHaveLength(1 + retryPolicy.maxRetries);
  });

  it("does not retry other errors", async () => {
    const { calls } = fakeFetch([apiError(500, "internal_error")]);
    await catchErr(apiRequest("GET", "/x"));
    expect(calls).toHaveLength(1);
  });

  it.each(["POST", "PATCH", "PUT", "DELETE"] as const)("never retries %s", async (method) => {
    const { calls } = fakeFetch([apiError(503, "service_unavailable"), json(200, {})]);
    expect((await catchErr(apiRequest(method, "/x", { body: {} }))).code).toBe("service_unavailable");
    const net = fakeFetch([new TypeError("down"), json(200, {})]);
    expect((await catchErr(apiRequest(method, "/x", { body: {} }))).code).toBe("network_error");
    expect(calls).toHaveLength(1);
    expect(net.calls).toHaveLength(1);
  });

  it("waits Retry-After before retrying", async () => {
    vi.useFakeTimers();
    const replies = [
      new Response(JSON.stringify({ error: { code: "rate_limited", message: "x" } }), {
        status: 429,
        headers: { "Retry-After": "2" },
      }),
      json(200, { ok: 1 }),
    ];
    const f = fakeFetch(replies);
    const p = apiRequest("GET", "/x");
    await vi.advanceTimersByTimeAsync(1900);
    expect(f.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(200);
    await expect(p).resolves.toEqual({ ok: 1 });
    expect(f.calls).toHaveLength(2);
  });

  it("parses Retry-After seconds and dates", () => {
    expect(parseRetryAfter("3")).toBe(3000);
    expect(parseRetryAfter(new Date(10_000).toUTCString(), 4_000)).toBe(6000);
    expect(parseRetryAfter("soon")).toBeNull();
    expect(parseRetryAfter(null)).toBeNull();
  });
});

describe("abort", () => {
  it("rejects with code aborted when the signal is already aborted", async () => {
    const { calls } = fakeFetch([json(200, {})]);
    const ctl = new AbortController();
    ctl.abort();
    expect((await catchErr(apiRequest("GET", "/x", { signal: ctl.signal }))).code).toBe("aborted");
    expect(calls).toHaveLength(0);
  });

  it("passes the signal to fetch and maps AbortError", async () => {
    const ctl = new AbortController();
    const { calls } = fakeFetch([
      (call) =>
        new Promise<Response>((_, reject) =>
          call.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))),
        ),
    ]);
    const p = apiRequest("GET", "/x", { signal: ctl.signal });
    await Promise.resolve();
    ctl.abort();
    expect((await catchErr(p)).code).toBe("aborted");
    expect(calls[0]!.signal).toBe(ctl.signal);
  });

  it("stops a pending retry wait on abort", async () => {
    retryPolicy.baseDelayMs = 10_000;
    retryPolicy.maxDelayMs = 10_000;
    const { calls } = fakeFetch([apiError(503, "service_unavailable"), json(200, {})]);
    const ctl = new AbortController();
    const p = apiRequest("GET", "/x", { signal: ctl.signal });
    await new Promise((r) => setTimeout(r, 5));
    ctl.abort();
    expect((await catchErr(p)).code).toBe("aborted");
    expect(calls).toHaveLength(1);
  });
});

describe("responses", () => {
  it("returns undefined for 204", async () => {
    fakeFetch([new Response(null, { status: 204 })]);
    await expect(apiRequest("DELETE", "/x")).resolves.toBeUndefined();
  });
});
