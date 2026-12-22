/**
 * Thin API client for the Intelligence backend (Express + JWT).
 * The endpoint is injected by BaseLayout.astro from the server-side API_URL
 * env var (see .env.example).
 *
 * Sessions: the access token (15 min) lives in memory only. The refresh token
 * is an httpOnly cookie scoped to /api/v1/auth that this code never sees; a
 * page load or an expired token asks `/auth/refresh` for a new access token.
 * Nothing auth-related is written to localStorage or sessionStorage.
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
/** Where older versions kept the JWT. Removed on load; never written again. */
export const LEGACY_TOKEN_KEY = 'subq_access_token';
const REFRESH_LOCK = 'intelligence-auth-refresh';
const AUTH_CHANNEL = 'intelligence-auth';

export type CompileProblem = { sourceElementId: string; code: string; message: string };
export type ApiError = { message: string; status: number; code?: string; details?: CompileProblem[] };

let accessToken: string | null = null;
/** When the token in memory was set, so a tab waiting for the lock can reuse a fresh one. */
let tokenSetAt = 0;

/** Deletes the token earlier versions stored in the browser. */
export function dropLegacyToken() {
  for (const store of ['localStorage', 'sessionStorage'] as const) {
    try {
      globalThis[store]?.removeItem(LEGACY_TOKEN_KEY);
    } catch {
      /* Storage can be blocked; then there is nothing to delete. */
    }
  }
}
dropLegacyToken();

export function setAccessToken(token: string | null) {
  accessToken = token;
  tokenSetAt = Date.now();
}

export function getAccessToken(): string | null {
  return accessToken;
}

/** Why the session ended without the person asking; the sign-in page explains it once. */
export type EndReason = 'expired' | 'ended';
type AuthMessage = { type: 'token'; token: string } | { type: 'signed-out' };

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(AUTH_CHANNEL);
let onSignedOutElsewhere: (() => void) | undefined;
channel?.addEventListener('message', (event: MessageEvent<AuthMessage>) => {
  if (event.data?.type === 'token') setAccessToken(event.data.token);
  if (event.data?.type === 'signed-out') {
    setAccessToken(null);
    onSignedOutElsewhere?.();
  }
});

/** Another tab signed out: the app shell uses it to leave the workspace too. */
export function setSignedOutHandler(handler: () => void) {
  onSignedOutElsewhere = handler;
}

/** Drops this session locally and signs out the other tabs. */
export function forget() {
  setAccessToken(null);
  channel?.postMessage({ type: 'signed-out' } satisfies AuthMessage);
}

/** English text for known error codes; exported so the i18n test checks the Spanish copy. */
export const ERROR_TEXT: Record<string, string> = {
  EMAIL_TAKEN: 'That email is already registered. Try signing in instead.',
  INVALID_PASSWORD: 'Your current password isn’t right.',
  INVALID_CREDENTIALS: 'That email and password don’t match.',
  UNAUTHORIZED: 'Your session expired. Sign in again.',
  SESSION_INVALID: 'Your session expired. Sign in again.',
  SESSION_REUSED: 'This session was ended. Sign in again.',
  FORBIDDEN: 'You don’t have access to this action.',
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
  AGENT_NAME_TAKEN: 'There is already an agent with that name.',
  LLM_NOT_CONFIGURED: 'Add a model provider key in your settings to run tests.',
  NO_TEST_CASES: 'Write an input to test.',
  CARD_CONFLICT: 'This card changed. Review it and try again.',
  COLUMN_NOT_EMPTY: 'Move or delete the cards before deleting the column.',
  GITHUB_NOT_CONFIGURED: 'GitHub is unavailable',
  GITHUB_NOT_CONNECTED: 'GitHub isn’t connected to this workspace.',
};

/** Field names a VALIDATION_ERROR points at (`config.model` becomes `model`). */
export function invalidFields(error: unknown): string[] {
  const { code, message } = (error ?? {}) as ApiError;
  if (code !== 'VALIDATION_ERROR' || !message) return [];
  try {
    const details = JSON.parse(message) as { path?: string }[];
    return details.map((item) => item.path?.split('.').pop() ?? '').filter(Boolean);
  } catch {
    return [];
  }
}

/** Text for a failed request. Backend messages are in Spanish, so known codes are mapped here. */
export function errorMessage(error: unknown, t: Translate = (text) => text): string {
  if (error && typeof error === 'object' && 'status' in error) {
    const { code, status } = error as ApiError;
    if (code && ERROR_TEXT[code]) return t(ERROR_TEXT[code]);
    if (status === 403) return t('You don’t have access to this action.');
    if (status === 429) return t('Too many requests. Wait a few minutes and try again.');
    if (status === 404) return t('We couldn’t find that. It may have been removed.');
    return t('Something went wrong ({code}). Try again.', { code: code ?? status });
  }
  return t('Can’t reach the Intelligence API. Check your connection and try again.');
}

let onUnauthorized: ((reason: EndReason | null) => void) | undefined;

/**
 * Called once renewing the session failed for good. `reason` is null when
 * there was no session to begin with (an anonymous visit).
 */
export function setUnauthorizedHandler(handler: (reason: EndReason | null) => void) {
  onUnauthorized = handler;
}

async function toError(res: Response): Promise<ApiError> {
  let body: { error?: string | { code?: string; message?: string; details?: CompileProblem[] }; message?: string } = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON error */
  }
  const nested = typeof body.error === 'object' && body.error !== null ? body.error : undefined;
  return {
    status: res.status,
    message:
      nested?.message ?? (typeof body.error === 'string' ? body.error : undefined) ?? body.message ?? res.statusText,
    ...(nested?.code ? { code: nested.code } : {}),
    ...(nested?.details ? { details: nested.details } : {}),
  };
}

/** The refresh cookie is scoped to /auth, so only those calls send credentials. */
const isAuthPath = (url: string) => url.startsWith(`${API_URL}/auth/`);

/** Runs `task` while no other tab of this site renews the session. */
function withLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? (locks.request(REFRESH_LOCK, task) as Promise<T>) : task();
}

export type RefreshResult = 'ok' | EndReason;
let refreshing: Promise<RefreshResult> | null = null;

/**
 * Trades the refresh cookie for a new access token. Calls that overlap share
 * one request, and a lock keeps two tabs from rotating the same refresh token.
 * Resolves 'expired' or 'ended' when the server rejects the session; network
 * and server errors reject, because they say nothing about the session.
 */
export function refreshAccessToken(): Promise<RefreshResult> {
  const asked = Date.now();
  refreshing ??= withLock(async (): Promise<RefreshResult> => {
    // Another tab renewed the session while this one waited for the lock.
    if (accessToken && tokenSetAt > asked) return 'ok';
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    if (res.ok) {
      const { accessToken: token } = (await res.json()) as AuthResponse;
      setAccessToken(token);
      channel?.postMessage({ type: 'token', token } satisfies AuthMessage);
      return 'ok';
    }
    const error = await toError(res);
    if (res.status !== 401 && res.status !== 403) throw error;
    setAccessToken(null);
    return error.code === 'SESSION_REUSED' || error.code === 'SESSION_REVOKED' ? 'ended' : 'expired';
  }).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const token = accessToken;
  const url = path.startsWith('http') ? path : `${API_URL}${path}`;
  const res = await fetch(url, {
    ...init,
    ...(isAuthPath(url) ? { credentials: 'include' as const } : {}),
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    const error = await toError(res);
    // The middleware answers 401 before the route runs, so retrying is safe for writes too.
    if (error.code === 'UNAUTHORIZED') {
      const result: RefreshResult = retried ? 'expired' : await refreshAccessToken();
      if (result === 'ok') return request<T>(path, init, true);
      onUnauthorized?.(token ? result : null);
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
/** The refresh token never appears here: the server sets it as an httpOnly cookie. */
export type AuthResponse = { accessToken: string; expiresIn?: number };
/** One signed-in device. The server masks `ip`; the app does not show it. */
export type SessionInfo = {
  id: string;
  current: boolean;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  userAgent: string | null;
  ip?: string | null;
};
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

// Agents: backend/src/routes/agents.ts
export type AgentConfig = {
  instructions: string;
  model: string;
  fallbackModel?: string | null;
  tools: string[];
  maxSteps: number;
  timeoutMs: number;
  maxCost?: number | null;
  temperature?: number | null;
  note?: string;
};
export type AgentVersion = Required<Omit<AgentConfig, 'note'>> & {
  id: string;
  version: number;
  note: string | null;
  createdAt: string;
};
export type Agent = {
  id: string;
  projectId: string | null;
  name: string;
  description: string | null;
  updatedAt: string;
  latestVersion: AgentVersion | null;
};
export type AgentDetail = Agent & { versionCount: number; testCaseCount: number };
export type AgentTool = { id: string; label: string; description: string; writes: boolean };
export type AgentTestResult = {
  id: string;
  version: number;
  status: 'SUCCEEDED' | 'FAILED';
  input: string;
  output: string | null;
  error: string | null;
  model: string | null;
  cost: number;
  durationMs: number;
  promptTokens: number;
  completionTokens: number;
};
export type AgentTestResponse = { version: number; data: AgentTestResult[] };

// Kanban: backend/src/routes/kanban.ts
export type CardPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type BoardSummary = { id: string; name: string; description: string | null; updatedAt: string; cardCount: number };
export type BoardColumn = { id: string; name: string; position: number };
export type Card = {
  id: string;
  columnId: string;
  title: string;
  description: string | null;
  position: number;
  priority: CardPriority;
  labels: string[];
  version: number;
  updatedAt: string;
  commentCount?: number;
};
export type Board = { id: string; name: string; description: string | null; columns: BoardColumn[]; cards: Card[] };
export type CardInput = { title?: string; description?: string | null; priority?: CardPriority };

// GitHub: backend/src/routes/github.ts
export type GitHubStatus = {
  configured: boolean;
  installation: { id: string; accountLogin: string; accountType: string; suspendedAt: string | null } | null;
  repositoryCount: number;
};
export type Repository = {
  id: string;
  fullName: string;
  private: boolean;
  defaultBranch: string | null;
  htmlUrl: string;
  issueCount: number;
};
export type Issue = {
  id: string;
  repositoryId: string;
  repository: string | null;
  number: number;
  title: string;
  state: string;
  isPullRequest: boolean;
  merged: boolean | null;
  authorLogin: string | null;
  labels: string[];
  htmlUrl: string;
  githubUpdatedAt: string | null;
};
export type IssueQuery = { repositoryId?: string; state?: 'open' | 'closed' | 'all'; type?: 'issue' | 'pull_request' | 'all' };

const query = (values: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== '') params.set(key, String(value));
  const text = params.toString();
  return text ? `?${text}` : '';
};

/** Keeps the access token of a new session in memory. */
function keep(response: AuthResponse): AuthResponse {
  setAccessToken(response.accessToken);
  return response;
}

export const api = {
  // The health router lives at the server root, not under /api/v1.
  health: () => request<{ status: string }>(`${API_ORIGIN}/health`),

  // The backend owns the OAuth flow and redirects back to /auth/callback.
  oauthUrl: (provider: string) => `${API_URL}/auth/oauth/${provider}`,
  githubAuthUrl: () => `${API_URL}/auth/oauth/github`,
  oauthProviders: () => request<{ providers: { id: string; label: string }[] }>('/auth/oauth/providers'),
  register: (email: string, password: string) => send<RegisterResponse>('POST', '/auth/register', { email, password }),
  /** `remember` asks for a persistent refresh cookie; otherwise it ends with the browser session. */
  login: async (email: string, password: string, remember = true) =>
    keep(await send<AuthResponse>('POST', '/auth/login', { email, password, remember })),
  me: () => request<{ user: User }>('/auth/me'),
  updateMe: (name: string) => send<{ user: User }>('PATCH', '/auth/me', { name: name || null }),
  /** The change closes every other session; this one continues with the token that comes back. */
  changePassword: async (currentPassword: string, newPassword: string) => {
    keep(await send<AuthResponse>('POST', '/auth/change-password', { currentPassword, newPassword }));
  },
  verifyEmail: (token: string) => send<{ ok: boolean }>('POST', '/auth/verify-email', { token }),
  magicLink: async (token: string) => keep(await send<AuthResponse>('POST', '/auth/magic-link/verify', { token })),
  /** OAuth sends back a one-time code in the URL fragment; this trades it for a session. */
  exchangeCode: async (code: string) => keep(await send<AuthResponse>('POST', '/auth/session/exchange', { code })),
  resendVerification: () => send<{ ok: boolean }>('POST', '/auth/resend-verification'),
  forgotPassword: (email: string) => send<{ ok: boolean }>('POST', '/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) =>
    send<{ ok: boolean }>('POST', '/auth/reset-password', { token, password }),
  /** Ends this session on the server, then forgets it here even when the network fails. */
  logout: async () => {
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
    } catch {
      /* Offline: the cookie lives until it expires, but this browser is signed out. */
    }
    forget();
  },
  sessions: () => request<List<SessionInfo>>('/auth/sessions'),
  revokeSession: (id: string) => send<void>('DELETE', `/auth/sessions/${encodeURIComponent(id)}`),
  /** Includes this device, so the local session goes too. */
  revokeAllSessions: async () => {
    await send<void>('DELETE', '/auth/sessions');
    forget();
  },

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

  agents: (workspaceId: string) => request<List<Agent>>(`/workspaces/${workspaceId}/agents`),
  createAgent: (workspaceId: string, body: { name: string; description?: string; projectId?: string; config: AgentConfig }) =>
    send<Agent>('POST', `/workspaces/${workspaceId}/agents`, body),
  agent: (id: string) => request<AgentDetail>(`/agents/${id}`),
  agentTools: () => request<List<AgentTool>>('/agents/tools'),
  agentVersions: (id: string) => request<List<AgentVersion>>(`/agents/${id}/versions`),
  /** Versions are immutable: a configuration change is always a new one. */
  saveAgentVersion: (id: string, config: AgentConfig) => send<AgentVersion>('POST', `/agents/${id}/versions`, config),
  testAgent: (id: string, version: number, input: string) =>
    send<AgentTestResponse>('POST', `/agents/${id}/playground`, { version, input }),

  boards: (workspaceId: string) => request<List<BoardSummary>>(`/workspaces/${workspaceId}/boards`),
  /** Without `columns` the server creates its default ones. */
  createBoard: (workspaceId: string, name: string) => send<Board>('POST', `/workspaces/${workspaceId}/boards`, { name }),
  board: (id: string) => request<Board>(`/boards/${id}`),
  createCard: (boardId: string, body: CardInput & { title: string; columnId: string }) =>
    send<Card>('POST', `/boards/${boardId}/cards`, body),
  /** `version` is the one the person saw; the server answers 409 CARD_CONFLICT if it changed. */
  updateCard: (boardId: string, cardId: string, version: number, body: CardInput) =>
    send<Card>('PATCH', `/boards/${boardId}/cards/${cardId}`, { ...body, version }),
  moveCard: (boardId: string, cardId: string, body: { columnId: string; position: number; version: number }) =>
    send<Card>('POST', `/boards/${boardId}/cards/${cardId}/move`, body),

  github: (workspaceId: string) => request<GitHubStatus>(`/workspaces/${workspaceId}/github`),
  installGitHub: (workspaceId: string) => send<{ url: string }>('POST', `/workspaces/${workspaceId}/github/install`),
  syncGitHub: (workspaceId: string) =>
    send<{ repositories: number; issues: number }>('POST', `/workspaces/${workspaceId}/github/sync`),
  repositories: (workspaceId: string) => request<List<Repository>>(`/workspaces/${workspaceId}/repositories`),
  issues: (workspaceId: string, filters: IssueQuery = {}) =>
    request<List<Issue>>(`/workspaces/${workspaceId}/issues${query(filters)}`),
};
