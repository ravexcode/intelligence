import { localeFromPath, localizePath, stripLocale } from '../i18n/core';
import { api, getAccessToken, setUnauthorizedHandler, type ApiError, type User, type Workspace } from './api';

const WORKSPACE_KEY = 'workspace_id';

export interface Session {
  user: User;
  workspaces: Workspace[];
  /** The selected workspace, or null when the account has none yet. */
  workspace: Workspace | null;
}

const localized = (path: string) => localizePath(path, localeFromPath(window.location.pathname));

/** Sends the visitor to sign in and remembers where they were. */
export function goToSignIn() {
  const here = window.location.pathname + window.location.search;
  window.location.replace(`${localized('/auth/signin')}?next=${encodeURIComponent(here)}`);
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
  if (url.origin !== origin || !/^\/(dashboard|user|get-started)(\/|$)/.test(stripLocale(url.pathname))) return null;
  return url.pathname + url.search + url.hash;
}

export function goToApp() {
  const next = safeNext(new URLSearchParams(window.location.search).get('next'));
  window.location.replace(next ?? localized('/dashboard'));
}

let pending: Promise<Session> | undefined;

/** Every island on the page shares one request for the user and their workspaces. */
export function loadSession(): Promise<Session> {
  setUnauthorizedHandler(goToSignIn);
  if (!getAccessToken()) {
    goToSignIn();
    return new Promise(() => {}); // The page is being replaced.
  }
  pending ??= Promise.all([api.me(), api.workspaces()])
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

export function signOut() {
  api.logout();
  localStorage.removeItem(WORKSPACE_KEY);
  window.location.replace(localized('/auth/signin'));
}
