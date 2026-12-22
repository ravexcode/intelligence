import { localeFromPath, localizePath, stripLocale } from '../i18n/core';
import {
  api,
  forget,
  getAccessToken,
  refreshAccessToken,
  setSignedOutHandler,
  setUnauthorizedHandler,
  type ApiError,
  type EndReason,
  type User,
  type Workspace,
} from './api';

const WORKSPACE_KEY = 'workspace_id';

export interface Session {
  user: User;
  workspaces: Workspace[];
  /** The selected workspace, or null when the account has none yet. */
  workspace: Workspace | null;
}

const localized = (path: string) => localizePath(path, localeFromPath(window.location.pathname));

let leaving = false;

/**
 * Sends the visitor to sign in once and remembers where they were. `reason`
 * explains a session that ended on its own; voluntary and anonymous visits pass none.
 */
export function goToSignIn(reason: EndReason | null = null) {
  if (leaving) return;
  leaving = true;
  const here = window.location.pathname + window.location.search;
  const params = new URLSearchParams({ next: here, ...(reason ? { reason } : {}) });
  window.location.replace(`${localized('/auth/signin')}?${params}`);
}

/** The notice the sign-in page shows for `?reason=`, or null. */
export function endReason(search = window.location.search): EndReason | null {
  const reason = new URLSearchParams(search).get('reason');
  return reason === 'expired' || reason === 'ended' ? reason : null;
}

/** Only same-site paths inside the app are accepted, so `next` cannot send anyone elsewhere. */
export function safeNext(next: string | null, origin = window.location.origin): string | null {
  if (!next?.startsWith('/')) return null;
  let url: URL;
  try {
    url = new URL(next, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin || !/^\/(dashboard|user|get-started|invite)(\/|$)/.test(stripLocale(url.pathname))) return null;
  return url.pathname + url.search + url.hash;
}

const INVITATION_KEY = 'pending_invitation';

/**
 * The invitation token from an email link waits here (this tab only) while the
 * person signs in, so it never sits in an address bar, history or `next`.
 */
export function keepInvitation(token: string) {
  try {
    sessionStorage.setItem(INVITATION_KEY, token);
  } catch {
    /* Storage blocked: the person opens the email link again after signing in. */
  }
}

export function pendingInvitation(): string | null {
  try {
    return sessionStorage.getItem(INVITATION_KEY);
  } catch {
    return null;
  }
}

export function dropInvitation() {
  try {
    sessionStorage.removeItem(INVITATION_KEY);
  } catch {
    /* Nothing stored. */
  }
}

export function goToApp() {
  const next = safeNext(new URLSearchParams(window.location.search).get('next'));
  // OAuth comes back without `next`; an invitation waiting in this tab still wins.
  window.location.replace(next ?? localized(pendingInvitation() ? '/invite' : '/dashboard'));
}

let pending: Promise<Session> | undefined;

/**
 * The access token lives in memory, so every page load renews it from the
 * refresh cookie. A revoked or reused session explains itself on the sign-in
 * page; no cookie, an expired one or a pending sign-out show nothing, because
 * on a page load they look the same as an anonymous visit.
 */
async function ensureToken(): Promise<boolean> {
  if (getAccessToken()) return true;
  const result = await refreshAccessToken();
  if (result === 'ok') return true;
  goToSignIn(result === 'ended' ? 'ended' : null);
  return false;
}

/** Every island on the page shares one request for the user and their workspaces. */
export function loadSession(): Promise<Session> {
  setUnauthorizedHandler(goToSignIn);
  setSignedOutHandler(() => {
    localStorage.removeItem(WORKSPACE_KEY);
    goToSignIn();
  });
  pending ??= ensureToken()
    .then((signedIn) => {
      if (!signedIn) return new Promise<never>(() => {}); // The page is being replaced.
      return Promise.all([api.me(), api.workspaces()]);
    })
    .then(([{ user }, { data }]) => {
      const saved = localStorage.getItem(WORKSPACE_KEY);
      return { user, workspaces: data, workspace: data.find((item) => item.id === saved) ?? data[0] ?? null };
    })
    .catch((error: unknown) => {
      pending = undefined; // Allow a retry.
      throw error;
    });
  return pending;
}

const CHANGED = 'session-change';

/** Call after editing the account or a workspace, so the menus show the new names. */
export function refreshSession() {
  pending = undefined;
  window.dispatchEvent(new Event(CHANGED));
}

export function onSessionChange(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
}

/** Records belong to one workspace, so switching lands on the overview unless a path in it is given. */
export function selectWorkspace(id: string, path = '/dashboard') {
  localStorage.setItem(WORKSPACE_KEY, id);
  window.location.assign(localized(path));
}

/** Creates a workspace without opening it. */
export async function addWorkspace(name: string): Promise<Workspace> {
  try {
    return await api.createWorkspace(name);
  } catch (error) {
    // Slugs are unique across every account, and the person never sees them.
    if ((error as ApiError).code !== 'WORKSPACE_SLUG_TAKEN') throw error;
    const base = name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    return api.createWorkspace(name, `${base || 'workspace'}-${crypto.randomUUID().slice(0, 6)}`);
  }
}

export async function createWorkspace(name: string) {
  selectWorkspace((await addWorkspace(name)).id);
}

/** After leaving the selected workspace: open whichever one is left. */
export function leftWorkspace() {
  localStorage.removeItem(WORKSPACE_KEY);
  pending = undefined;
  window.location.assign(localized('/dashboard'));
}

/** Runs a sign-out; if the server did not confirm it, the page stays and the error goes to the caller. */
async function logoutHere() {
  leaving = true;
  try {
    await api.logout();
  } catch (error) {
    leaving = false;
    throw error;
  }
  localStorage.removeItem(WORKSPACE_KEY);
}

/** Signs out but keeps a pending invitation, so the person can sign in with the invited account. */
export async function switchAccount() {
  await logoutHere();
  window.location.replace(`${localized('/auth/signin')}?${new URLSearchParams({ next: localized('/invite') })}`);
}

/**
 * Voluntary sign-out: the server ends the session, and the sign-in page shows
 * no notice. Rejects with SIGN_OUT_FAILED when the server did not confirm it.
 */
export async function signOut() {
  await logoutHere();
  window.location.replace(localized('/auth/signin'));
}

/** After this device's session was revoked from the sessions list. */
export function signedOutHere() {
  forget();
  localStorage.removeItem(WORKSPACE_KEY);
  leaving = true;
  window.location.replace(localized('/auth/signin'));
}
