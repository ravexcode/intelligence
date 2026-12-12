import { readConfig } from "@/config";

/**
 * Mock mode (`bun run dev:mock`): answers the early-access form without an API.
 * Addresses that start with one of these words get that failure.
 * Installed only in development, so it never ships in a production build.
 */
const FAILURES: Record<string, number> = { invalido: 400, limite: 429, caido: 503 };
const LATENCY_MS = 400;

export function installMocks(): void {
  const { interestUrl } = readConfig();
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== interestUrl) return original(input, init);
    await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
    init?.signal?.throwIfAborted();
    const { email } = JSON.parse(String(init?.body)) as { email: string };
    if (email.startsWith("sinred")) throw new TypeError("mock network failure");
    const failure = Object.entries(FAILURES).find(([word]) => email.startsWith(word));
    return new Response(null, { status: failure ? failure[1] : 204 });
  };
}
