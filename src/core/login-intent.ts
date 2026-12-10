import { sanitizeReturnTo } from "@/core/session-store";

/**
 * The GitHub round trip is a full page navigation, so memory does not survive
 * it. Two non-secret values are kept in sessionStorage for that one trip and
 * removed on return:
 * - `state`: the signed OAuth state the API issued. GitHub echoes it in the
 *   callback URL anyway; keeping it lets this tab reject a callback it did not
 *   start (login CSRF). The backend validates only its signature and expiry,
 *   not that the browser started the flow.
 * - `returnTo`: a same-origin path.
 * No token or credential is ever written here.
 */

const KEY = "intelligence.login-intent";

export interface LoginIntent {
  state: string;
  returnTo: string | null;
}

export function saveLoginIntent(intent: LoginIntent): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ state: intent.state, returnTo: sanitizeReturnTo(intent.returnTo) }));
  } catch {
    // Storage blocked: the callback will be rejected as state_mismatch and the user can retry.
  }
}

/** Reads and removes the intent. */
export function takeLoginIntent(): LoginIntent | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LoginIntent>;
    if (typeof v.state !== "string") return null;
    return { state: v.state, returnTo: sanitizeReturnTo(typeof v.returnTo === "string" ? v.returnTo : null) };
  } catch {
    return null;
  }
}
