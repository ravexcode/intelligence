import { computed, signal, type ReadonlySignal } from "@preact/signals";
import type { TokenResponse } from "@/core/types";

/**
 * Session state. Tokens live only in this module's memory: never in
 * localStorage, sessionStorage, IndexedDB or JS-written cookies. Reloading the
 * page ends the session (see docs/PLAN.md, "Hallazgos del contrato").
 *
 * The way credentials travel is isolated in `sessionTransport`. When the
 * backend moves to an httpOnly cookie, swap `bearerTransport` for a cookie
 * transport (credentials: "include", no Authorization header, empty refresh
 * body) and nothing else changes.
 */

export type SessionStatus = "unknown" | "authenticated" | "anonymous" | "expired";

export interface SessionTransport {
  /** fetch `credentials` mode for API calls. */
  readonly credentials: RequestCredentials;
  /** Adds whatever proves the session to an outgoing request. */
  applyAuth(headers: Headers): void;
  /** Body for POST /auth/refresh, or null when there is nothing to refresh with. */
  refreshBody(): { refreshToken: string } | null;
  /** Stores the tokens returned by callback/refresh. */
  accept(tokens: TokenResponse): void;
  /** Whether this tab may hold a session worth confirming with GET /me. */
  hasCredentials(): boolean;
  clear(): void;
}

interface MemoryTokens {
  accessToken: string;
  refreshToken: string;
  /** epoch ms */
  expiresAt: number;
}

// Private: not exported, not reachable from devtools globals.
const tokens = signal<MemoryTokens | null>(null);

const bearerTransport: SessionTransport = {
  credentials: "omit",
  applyAuth(headers) {
    const t = tokens.peek();
    if (t) headers.set("Authorization", `Bearer ${t.accessToken}`);
  },
  refreshBody() {
    const t = tokens.peek();
    return t ? { refreshToken: t.refreshToken } : null;
  },
  accept(res) {
    tokens.value = {
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
      expiresAt: Date.now() + res.expiresIn * 1000,
    };
  },
  hasCredentials() {
    return tokens.peek() !== null;
  },
  clear() {
    tokens.value = null;
  },
};

export const sessionTransport: SessionTransport = bearerTransport;

const status = signal<SessionStatus>("unknown");
export const sessionStatus: ReadonlySignal<SessionStatus> = computed(() => status.value);

export function setSessionStatus(next: SessionStatus): void {
  status.value = next;
}

/** Tokens accepted -> authenticated. */
export function startSession(res: TokenResponse): void {
  sessionTransport.accept(res);
  status.value = "authenticated";
}

/** Refresh failed or a token was revoked. */
export function expireSession(): void {
  sessionTransport.clear();
  status.value = "expired";
}

/** Explicit logout or no session at boot. */
export function endSession(): void {
  sessionTransport.clear();
  status.value = "anonymous";
}

// ---------------------------------------------------------------- returnTo

const returnTo = signal<string | null>(null);

/** Only same-origin absolute paths are accepted (no "//host", no scheme). */
export function sanitizeReturnTo(path: string | null | undefined): string | null {
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return null;
  if (path.startsWith("/login") || path.startsWith("/auth/callback")) return null;
  return path;
}

export function setReturnTo(path: string | null): void {
  returnTo.value = sanitizeReturnTo(path);
}

export function peekReturnTo(): string | null {
  return returnTo.peek();
}

/** Reads and clears the stored path. */
export function takeReturnTo(): string | null {
  const v = returnTo.peek();
  returnTo.value = null;
  return v;
}

/** Test helper: back to a fresh tab. */
export function resetSessionStore(): void {
  tokens.value = null;
  status.value = "unknown";
  returnTo.value = null;
}
