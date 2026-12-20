/**
 * Thin API client for the Intelligence backend (Express + JWT).
 * The endpoint is injected by BaseLayout.astro from the server-side API_URL
 * env var (see .env.example); the access token is kept in browser storage so a
 * reload keeps the session ("remember me" uses localStorage, otherwise
 * sessionStorage).
 */
import type { Translate } from '../i18n/core';

const API_URL_META = 'api-url';
// Only used when no endpoint is configured (unit tests, local development).
const LOCAL_API_URL = 'http://localhost:3000/api/v1';

/**
 * Reads the endpoint from the meta tag the layout renders. Islands are also
 * rendered at build time, where there is no document: links in that HTML must
 * use the same API_URL, because hydration does not correct attributes.
 */
export function resolveApiUrl(doc?: Document): string {
  const root = doc ?? (typeof document === 'undefined' ? undefined : document);
  if (!root) return import.meta.env?.API_URL || LOCAL_API_URL;
  return root.querySelector(`meta[name="${API_URL_META}"]`)?.getAttribute('content') || LOCAL_API_URL;
}

export const API_URL = resolveApiUrl();

const API_ORIGIN = API_URL.replace(/\/api\/v1\/?$/, '');
const TOKEN_KEY = 'subq_access_token';

export type CompileProblem = { sourceElementId: string; code: string; message: string };
export type ApiError = { message: string; status: number; code?: string; details?: CompileProblem[] };

let accessToken: string | null = null;

/**
 * Stores the access token. `persist` maps to "remember me": when false the
 * token lives in sessionStorage and dies with the browser session.
 */
export function setAccessToken(token: string | null, persist = true) {
  accessToken = token;
  if (typeof localStorage === 'undefined') return;
  if (!token) {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    return;
  }
  if (persist) {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.setItem(TOKEN_KEY, token);
  }
}

export function getAccessToken(): string | null {
  if (accessToken) return accessToken;
  if (typeof localStorage !== 'undefined') {
    accessToken = localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
  }
  return accessToken;
}

const ERROR_TEXT: Record<string, string> = {
  EMAIL_TAKEN: 'That email is already registered. Try signing in instead.',
  INVALID_PASSWORD: 'Your current password isn’t right.',
  INVALID_CREDENTIALS: 'That email and password don’t match.',
  UNAUTHORIZED: 'Your session expired. Sign in again.',
  FORBIDDEN: 'Your role doesn’t allow this action.',
  INVALID_EMAIL_TOKEN: 'This link is invalid, expired or already used.',
  EMAIL_ALREADY_VERIFIED: 'Your email is already verified.',
  WORKSPACE_SLUG_TAKEN: 'That workspace name is taken. Try another one.',
  WORKFLOW_INVALID: 'The workflow has problems. Fix them and try again.',
  WORKFLOW_DRAFT_EMPTY: 'Save the workflow before publishing it.',
  WORKFLOW_NOT_PUBLISHED: 'Publish the workflow before running it.',
  RUN_NOT_CANCELLABLE: 'This run already finished.',
  RUN_NOT_WAITING_APPROVAL: 'This run already finished.',
  APPROVAL_ALREADY_DECIDED: 'Someone already decided this approval.',
  PROVIDER_CREDENTIAL_EXISTS: 'You already have a key with that name.',
  CONNECTION_STRING_EXISTS: 'You already have a connection with that name.',
  INVALID_PROVIDER_CONFIG: 'This provider needs an API key or a base URL.',
  VALIDATION_ERROR: 'Check the form. Some values aren’t valid.',
};

/** Text for a failed request. Backend messages are in Spanish, so known codes are mapped here. */
export function errorMessage(error: unknown, t: Translate = (text) => text): string {
  if (error && typeof error === 'object' && 'status' in error) {
    const { code, status } = error as ApiError;
    if (code && ERROR_TEXT[code]) return t(ERROR_TEXT[code]);
    if (status === 429) return t('Too many requests. Wait a few minutes and try again.');
    if (status === 404) return t('We couldn’t find that. It may have been removed.');
    return t('Something went wrong ({code}). Try again.', { code: code ?? status });
  }
  return t('Can’t reach the Intelligence API. Check your connection and try again.');
}

let onUnauthorized: (() => void) | undefined;

/** Called when the backend rejects the stored token. The app shell uses it to go to sign in. */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const url = path.startsWith('http') ? path : `${API_URL}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    let body: { error?: string | { code?: string; message?: string; details?: CompileProblem[] }; message?: string } = {};
    try {
      body = await res.json();
    } catch {
      /* non-JSON error */
    }
    const nested = typeof body.error === 'object' && body.error !== null ? body.error : undefined;
    const error: ApiError = {
      status: res.status,
      message:
        nested?.message ??
        (typeof body.error === 'string' ? body.error : undefined) ??
        body.message ??
        res.statusText,
      ...(nested?.code ? { code: nested.code } : {}),
      ...(nested?.details ? { details: nested.details } : {}),
    };
    if (token && error.code === 'UNAUTHORIZED') {
      setAccessToken(null);
      onUnauthorized?.();
    }
    throw error;
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const send = <T>(method: string, path: string, body?: unknown) =>
  request<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

/** `name` is undefined, not null, on backends that cannot edit the account yet. */
export type User = { sub: string; role?: string; email?: string; name?: string | null; emailVerified?: boolean };
export type AuthResponse = { accessToken: string };
export type RegisterResponse = { id: string; email: string };
export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
/** `description` is undefined, not null, on backends that cannot edit the workspace yet. */
export type Workspace = { id: string; name: string; slug: string; description?: string | null; role: WorkspaceRole };
export type Member = { id: string; email: string; role: WorkspaceRole; joinedAt: string };

export type NodeType = 'trigger' | 'agent' | 'condition' | 'http' | 'human_approval' | 'output';
export type SceneElement = {
  id: string;
  type: string;
  isDeleted?: boolean;
  text?: string;
  containerId?: string | null;
  startBinding?: { elementId: string; focus?: number; gap?: number } | null;
  endBinding?: { elementId: string; focus?: number; gap?: number } | null;
  customData?: Record<string, unknown> | null;
  [key: string]: unknown;
};
export type Scene = { type?: string; version?: number; elements: SceneElement[] };

export type Project = { id: string; name: string; description: string | null };
export type WorkflowSummary = {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  updatedAt: string;
  latestVersion: number | null;
};
export type WorkflowDetail = {
  id: string;
  name: string;
  description: string | null;
  draftScene: Scene | null;
  versions: { id: string; version: number; publishedAt: string }[];
};

export type RunStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'WAITING_APPROVAL';
export type WorkflowRef = { id: string; name: string; version?: number };
export type RunSummary = {
  id: string;
  status: RunStatus;
  budget: string | null;
  cost: string;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  workflow: WorkflowRef;
};
export type RunStep = {
  id: string;
  nodeId: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'SKIPPED' | 'CANCELLED';
  attempt: number;
  input: { type?: NodeType; message?: string } | null;
  output: unknown;
  error: { code?: string; message?: string } | null;
  startedAt: string | null;
  finishedAt: string | null;
};
export type RunDetail = RunSummary & {
  input: unknown;
  output: unknown;
  error: { code?: string; message?: string } | null;
  nodes: { id: string; type: NodeType; label: string | null }[];
  steps: RunStep[];
  events: { id: string; seq: number; type: string; createdAt: string }[];
  approvals: { id: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; stepId: string | null }[];
};
export type Approval = {
  id: string;
  runId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  message: string | null;
  createdAt: string;
  decidedAt: string | null;
  request: { message?: string } | null;
  runStatus: RunStatus;
  workflow: WorkflowRef;
};
export type Usage = {
  since: string;
  models: { provider: string; model: string; calls: number; promptTokens: number; completionTokens: number; cost: string }[];
  runs: { status: RunStatus; count: number }[];
};
export type ProviderInfo = {
  id: string;
  label: string;
  requiresApiKey: boolean;
  requiresBaseUrl: boolean;
  defaultBaseUrl?: string;
};
export type SavedSecret = { id: string; name: string; provider?: string | null; hint: string | null };
type List<T> = { data: T[]; nextCursor?: string | null };

export const api = {
  // The health router lives at the server root, not under /api/v1.
  health: () => request<{ status: string }>(`${API_ORIGIN}/health`),

  // The backend owns the OAuth flow and redirects back to /auth/callback.
  oauthUrl: (provider: string) => `${API_URL}/auth/oauth/${provider}`,
  githubAuthUrl: () => `${API_URL}/auth/oauth/github`,
  oauthProviders: () => request<{ providers: { id: string; label: string }[] }>('/auth/oauth/providers'),
  register: (email: string, password: string) => send<RegisterResponse>('POST', '/auth/register', { email, password }),
  login: (email: string, password: string) => send<AuthResponse>('POST', '/auth/login', { email, password }),
  me: () => request<{ user: User }>('/auth/me'),
  updateMe: (name: string) => send<{ user: User }>('PATCH', '/auth/me', { name: name || null }),
  /** The change closes every session, so this one continues with the token that comes back. */
  changePassword: async (currentPassword: string, newPassword: string) => {
    const { accessToken } = await send<AuthResponse>('POST', '/auth/change-password', { currentPassword, newPassword });
    setAccessToken(accessToken, localStorage.getItem(TOKEN_KEY) !== null);
  },
  verifyEmail: (token: string) => send<{ ok: boolean }>('POST', '/auth/verify-email', { token }),
  magicLink: (token: string) => send<AuthResponse>('POST', '/auth/magic-link/verify', { token }),
  resendVerification: () => send<{ ok: boolean }>('POST', '/auth/resend-verification'),
  forgotPassword: (email: string) => send<{ ok: boolean }>('POST', '/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) =>
    send<{ ok: boolean }>('POST', '/auth/reset-password', { token, password }),
  // Stateless JWT: signing out just drops the token; the backend has no logout route.
  logout: () => setAccessToken(null),

  workspaces: () => request<List<Workspace>>('/workspaces'),
  createWorkspace: (name: string, slug?: string) => send<Workspace>('POST', '/workspaces', { name, ...(slug ? { slug } : {}) }),
  updateWorkspace: (id: string, body: { name: string; description: string | null }) =>
    send<Workspace>('PATCH', `/workspaces/${id}`, body),
  members: (workspaceId: string) => request<List<Member>>(`/workspaces/${workspaceId}/members`),
  projects: (workspaceId: string) => request<List<Project>>(`/workspaces/${workspaceId}/projects`),
  createProject: (workspaceId: string, body: { name: string; description?: string }) =>
    send<Project>('POST', `/workspaces/${workspaceId}/projects`, body),
  usage: (workspaceId: string) => request<Usage>(`/workspaces/${workspaceId}/usage`),

  workflows: (workspaceId: string) => request<List<WorkflowSummary>>(`/workspaces/${workspaceId}/workflows`),
  createWorkflow: (workspaceId: string, name: string, projectId?: string) =>
    send<{ id: string }>('POST', `/workspaces/${workspaceId}/workflows`, { name, ...(projectId ? { projectId } : {}) }),
  workflow: (id: string) => request<WorkflowDetail>(`/workflows/${id}`),
  saveDraft: (id: string, scene: Scene) => send<{ id: string }>('PUT', `/workflows/${id}/draft`, { scene }),
  publish: (id: string) => send<{ id: string; version: number; publishedAt: string }>('POST', `/workflows/${id}/publish`),
  startRun: (id: string, body: { input?: Record<string, unknown>; budget?: number }) =>
    send<{ runId: string }>('POST', `/workflows/${id}/runs`, body),

  runs: (workspaceId: string, query: { limit?: number; cursor?: string; status?: string } = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value) params.set(key, String(value));
    return request<List<RunSummary>>(`/workspaces/${workspaceId}/runs?${params}`);
  },
  run: (id: string) => request<RunDetail>(`/runs/${id}?stepsLimit=100&eventsLimit=100`),
  cancelRun: (id: string) => send<unknown>('POST', `/runs/${id}/cancel`),

  approvals: (workspaceId: string, status?: string) =>
    request<List<Approval>>(`/workspaces/${workspaceId}/approvals${status ? `?status=${status}` : ''}`),
  decide: (approvalId: string, decision: 'approve' | 'reject', message?: string) =>
    send<unknown>('POST', `/approvals/${approvalId}/decision`, { decision, ...(message ? { message } : {}) }),

  providerCatalog: () => request<List<ProviderInfo>>('/providers/catalog'),
  providers: () => request<List<SavedSecret>>('/providers'),
  addProvider: (body: { provider: string; name: string; apiKey?: string; baseUrl?: string }) =>
    send<SavedSecret>('POST', '/providers', body),
  deleteProvider: (id: string) => send<void>('DELETE', `/providers/${id}`),
  connections: () => request<List<SavedSecret>>('/connection-strings'),
  addConnection: (name: string, connectionString: string) =>
    send<SavedSecret>('POST', '/connection-strings', { name, connectionString }),
  deleteConnection: (id: string) => send<void>('DELETE', `/connection-strings/${id}`),
};
