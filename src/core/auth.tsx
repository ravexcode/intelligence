import { computed, signal, type ReadonlySignal } from "@preact/signals";
import { createContext, type ComponentChildren } from "preact";
import { useContext, useEffect, useMemo } from "preact/hooks";
import { route } from "preact-router";
import { apiRequest } from "@/core/api";
import { ApiError } from "@/core/errors";
import { saveLoginIntent, takeLoginIntent } from "@/core/login-intent";
import { createPkce } from "@/core/pkce";
import { clearStashedDrafts, restoreDrafts, stashDrafts, takeStashedDrafts } from "@/core/drafts";
import { activeOrgId, availableOrgs, setActiveOrg, setAvailableOrgs } from "@/core/org";
import { clearCache } from "@/core/query";
import {
  endSession,
  peekReturnTo,
  sanitizeReturnTo,
  sessionStatus,
  sessionTransport,
  setReturnTo,
  setSessionStatus,
  takeReturnTo,
  type SessionStatus,
} from "@/core/session-store";
import type { AuthStartResponse, Me, OrgWithRole, Page, TokenResponse } from "@/core/types";

/**
 * Session lifecycle over the API auth endpoints (backend auth/router.ts):
 * - POST /v1/auth/github/start    -> { authorizationUrl, state }
 * - POST /v1/auth/github/exchange -> TokenResponse (tokens in JSON body)
 * - POST /v1/auth/refresh         -> TokenResponse (handled in core/api.ts)
 * - POST /v1/auth/logout          -> { revoked: true }
 * - GET  /v1/me                   -> Me
 */

const meSignal = signal<Me | null>(null);
export const currentUser: ReadonlySignal<Me | null> = computed(() => meSignal.value);

export interface SessionApi {
  me: Me | null;
  status: SessionStatus;
  /** Starts GitHub OAuth and leaves the page. `returnTo` defaults to the stored one. */
  login: (returnTo?: string | null) => Promise<void>;
  logout: () => Promise<void>;
  /** Finishes the OAuth callback. Resolves to the path to go to next. */
  completeCallback: (code: string, state: string) => Promise<string>;
}

const DEFAULT_AFTER_LOGIN = "/projects";

/** authorizationUrl must point to GitHub over https, or to this origin (mock mode). */
export function isAllowedAuthorizationUrl(raw: string, origin = location.origin): boolean {
  try {
    const url = new URL(raw);
    if (url.origin === origin) return true;
    return url.protocol === "https:" && url.hostname === "github.com";
  } catch {
    return false;
  }
}

/** Client-side navigation that also works before a Router has mounted. */
export function navigate(url: string, replace = false): void {
  if (route(url, replace)) return;
  if (typeof history !== "undefined") {
    history[replace ? "replaceState" : "pushState"](null, "", url);
    dispatchEvent(new PopStateEvent("popstate"));
  }
}

async function loadUserAndOrgs(): Promise<void> {
  const me = await apiRequest<Me>("GET", "/me");
  meSignal.value = me;
  // Roles come from GET /orgs (OrgWithRole). The first page is enough for the switcher.
  const orgs = await apiRequest<Page<OrgWithRole>>("GET", "/orgs", { query: { limit: 100 } });
  setAvailableOrgs(orgs.items);
  setSessionStatus("authenticated");
}

/** Confirms the session on boot. Without in-memory credentials the tab is anonymous. */
export async function bootstrapSession(): Promise<void> {
  if (sessionStatus.peek() !== "unknown") return;
  if (!sessionTransport.hasCredentials()) {
    endSession();
    return;
  }
  try {
    await loadUserAndOrgs();
  } catch {
    if (sessionStatus.peek() === "unknown") endSession();
  }
}

export async function login(returnTo?: string | null): Promise<void> {
  const target = sanitizeReturnTo(returnTo === undefined ? peekReturnTo() : returnTo);
  const { verifier, challenge } = await createPkce();
  const res = await apiRequest<AuthStartResponse>("POST", "/auth/github/start", {
    body: { codeChallenge: challenge, codeChallengeMethod: "S256" },
    auth: false,
  });
  if (!isAllowedAuthorizationUrl(res.authorizationUrl)) throw new ApiError({ status: 0, code: "internal_error" });
  saveLoginIntent({ state: res.state, codeVerifier: verifier, returnTo: target });
  const userId = meSignal.peek()?.id;
  const orgId = activeOrgId.peek();
  if (sessionStatus.peek() === "expired" && userId && orgId) stashDrafts(userId, orgId);
  else clearStashedDrafts();
  location.assign(res.authorizationUrl);
}

export async function completeCallback(code: string, state: string): Promise<string> {
  const intent = takeLoginIntent();
  if (!intent || intent.state !== state) throw new ApiError({ status: 0, code: "state_mismatch" });
  const tokens = await apiRequest<TokenResponse>("POST", "/auth/github/exchange", {
    body: { code, state, codeVerifier: intent.codeVerifier },
    auth: false,
  });
  sessionTransport.accept(tokens);
  try {
    await loadUserAndOrgs();
  } catch (err) {
    endSession();
    meSignal.value = null;
    throw err;
  }
  recoverDrafts();
  return intent.returnTo ?? takeReturnTo() ?? DEFAULT_AFTER_LOGIN;
}

/** Back from an expired session: same user and organization, same drafts. */
function recoverDrafts(): void {
  const userId = meSignal.peek()?.id;
  const stash = userId ? takeStashedDrafts(userId) : null;
  if (!stash) return;
  const org = availableOrgs.peek().find((o) => o.id === stash.orgId);
  if (!org) return;
  setActiveOrg(org); // clears every store first, so drafts go after
  restoreDrafts(stash.drafts);
}

/** Revokes the session in the API (best effort), then clears memory, cache and org state. */
export async function logout(): Promise<void> {
  if (sessionTransport.hasCredentials()) {
    try {
      await apiRequest("POST", "/auth/logout", { body: {} });
    } catch {
      // The local session is cleared anyway.
    }
  }
  clearLocalSession();
  navigate("/login", true);
}

export function clearLocalSession(): void {
  endSession();
  meSignal.value = null;
  setReturnTo(null);
  clearStashedDrafts();
  clearCache();
  setAvailableOrgs([]);
  setActiveOrg(null);
}

// ---------------------------------------------------------------- components

const SessionContext = createContext<boolean>(false);

/** Confirms the session on mount. Wrap the app once. */
export function SessionProvider({ children }: { children: ComponentChildren }) {
  useEffect(() => {
    void bootstrapSession();
  }, []);
  return <SessionContext.Provider value={true}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionApi {
  const inProvider = useContext(SessionContext);
  if (!inProvider && import.meta.env.DEV) throw new Error("useSession must be used inside <SessionProvider>");
  const me = meSignal.value;
  const status = sessionStatus.value;
  return useMemo(() => ({ me, status, login, logout, completeCallback }), [me, status]);
}

export interface RequireSessionProps {
  children: ComponentChildren;
  /** Rendered while the session is unconfirmed or while redirecting (e.g. a Skeleton). */
  fallback?: () => ComponentChildren;
}

/** Route guard: nothing protected renders until the session is confirmed. */
export function RequireSession({ children, fallback }: RequireSessionProps) {
  const status = sessionStatus.value;
  useEffect(() => {
    if (status !== "anonymous" && status !== "expired") return;
    if (!peekReturnTo()) setReturnTo(`${location.pathname}${location.search}`);
    navigate("/login", true);
  }, [status]);
  if (status === "authenticated") return <>{children}</>;
  return <>{fallback ? fallback() : null}</>;
}

/** Test helper. */
export function resetAuthState(): void {
  meSignal.value = null;
}
