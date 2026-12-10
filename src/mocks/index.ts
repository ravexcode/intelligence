import { readConfig } from "@/config";
import { createMockState, handleMockRequest, type MockState } from "@/mocks/handlers";

/**
 * Mock mode (`bun run dev:mock`, VITE_USE_MOCKS=true). Replaces `fetch` for
 * requests under readConfig().apiBase with an in-memory fictional API; other
 * requests pass through. Installed from main.tsx only when
 * `import.meta.env.DEV && useMocks`, so it never ships in a production build.
 */

const LATENCY_MS = 150;

let state: MockState | null = null;

function delay(ms: number, signal: AbortSignal | null | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const id = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(id);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

export interface InstallMocksOptions {
  /** Simulated latency in ms (0 in tests). */
  latencyMs?: number;
}

/** Installs the interceptor. Returns a function that restores the original fetch. */
export function installMocks(options: InstallMocksOptions = {}): () => void {
  const base = readConfig().apiBase;
  const latency = options.latencyMs ?? LATENCY_MS;
  const original = globalThis.fetch;
  state = createMockState();
  const s = state;

  const mockFetch: typeof fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(base)) return original(input, init);

    const parsed = new URL(url);
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    const headers = new Headers(init?.headers ?? request?.headers);
    const raw = typeof init?.body === "string" ? init.body : null;
    let body: unknown = undefined;
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        return new Response(JSON.stringify({ error: { code: "validation_failed", message: "Malformed JSON body" } }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    if (latency > 0) await delay(latency, init?.signal ?? request?.signal);
    return handleMockRequest(s, {
      method,
      path: parsed.pathname.slice(new URL(base).pathname.length) || "/",
      query: parsed.searchParams,
      headers,
      body,
    });
  };

  globalThis.fetch = mockFetch;
  return () => {
    if (globalThis.fetch === mockFetch) globalThis.fetch = original;
    state = null;
  };
}

/** Current mock state (tests and debugging). */
export function mockState(): MockState | null {
  return state;
}
