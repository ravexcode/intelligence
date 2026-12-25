/**
 * Thin API client for the Intelligence backend (Express + JWT).
 * The endpoint is injected by BaseLayout.astro from the server-side API_URL
 * env var (see .env.example).
 *
 * Sessions: the access token (15 min) lives in memory only. The refresh token
 * is an httpOnly cookie scoped to /api/v1/auth that this code never sees; a
 * page load or an expired token asks `/auth/refresh` for a new access token.
 * No token or secret is written to localStorage or sessionStorage. The only
 * auth-related entry is `sign_out_pending` = '1': a sign-out the server did
 * not confirm, which blocks renewing from the cookie until it does.
 */
import type { Locale, Translate } from '../i18n/core';
import type { SeatCounts, SeatTier } from '../data/plans';

const API_URL_META = 'api-url';
const BACKEND_URL_META = 'backend-api-url';
// Only used when no endpoint is configured (unit tests, local development).
const LOCAL_API_URL = 'http://localhost:3000/api/v1';

/**
 * Reads the endpoint from the meta tag the layout renders. Islands are also
 * rendered at build time, where there is no document: links in that HTML must
 * use the same API_URL, because hydration does not correct attributes.
 *
 * In production API_URL is relative (`/api/v1`): Netlify proxies `/api/*` to
 * the backend, so the refresh cookie lives on the frontend's own host.
 */
export function resolveApiUrl(doc?: Document): string {
  const root = doc ?? (typeof document === 'undefined' ? undefined : document);
  if (!root) return import.meta.env?.API_URL || LOCAL_API_URL;
  return root.querySelector(`meta[name="${API_URL_META}"]`)?.getAttribute('content') || LOCAL_API_URL;
}

/**
 * Absolute backend URL (BACKEND_API_URL) for what must not go through the
 * proxy: OAuth start and callback set and read the state cookie on ONE host,
 * the backend's. Falls back to API_URL (local development, one host).
 */
export function resolveBackendUrl(doc?: Document): string {
  const root = doc ?? (typeof document === 'undefined' ? undefined : document);
  if (!root) return import.meta.env?.BACKEND_API_URL || resolveApiUrl(doc);
  return root.querySelector(`meta[name="${BACKEND_URL_META}"]`)?.getAttribute('content') || resolveApiUrl(root);
}

export const API_URL = resolveApiUrl();
export const BACKEND_API_URL = resolveBackendUrl();

const API_ORIGIN = BACKEND_API_URL.replace(/\/api\/v1\/?$/, '');
/** Where older versions kept the JWT. Removed on load; never written again. */
export const LEGACY_TOKEN_KEY = 'subq_access_token';
const REFRESH_LOCK = 'intelligence-auth-refresh';
const AUTH_CHANNEL = 'intelligence-auth';

export type CompileProblem = { sourceElementId: string; code: string; message: string };
/**
 * `details` is a list for WORKFLOW_INVALID, VALIDATION_ERROR and ERD_INVALID and
 * an object for other codes (RATE_LIMITED, SCHEMA_DRIFT, CONFIRMATION_MISMATCH).
 * `requestId` identifies the request in the server logs; people quote it to support.
 */
export type ApiError = { message: string; status: number; code?: string; details?: unknown; requestId?: string };

/** Compile problems of a WORKFLOW_INVALID error, or null for any other error. */
export function compileProblems(error: unknown): CompileProblem[] | null {
  const { code, details } = (error ?? {}) as ApiError;
  return code === 'WORKFLOW_INVALID' && Array.isArray(details) ? (details as CompileProblem[]) : null;
}

/** Who hit a 429 RATE_LIMITED: the person (`user`) or the whole workspace. */
export function rateLimitScope(error: unknown): 'user' | 'workspace' | null {
  const { code, details } = (error ?? {}) as ApiError;
  if (code !== 'RATE_LIMITED' || !details || typeof details !== 'object') return null;
  const scope = (details as { scope?: unknown }).scope;
  return scope === 'user' || scope === 'workspace' ? scope : null;
}

/** `details` when it is a list (VALIDATION_ERROR, ERD_INVALID); older servers put that list as JSON in `message`. */
export function detailList(error: unknown, code: string): unknown[] | null {
  const { code: actual, details, message } = (error ?? {}) as ApiError;
  if (actual !== code) return null;
  if (Array.isArray(details)) return details;
  try {
    const parsed: unknown = JSON.parse(message);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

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

/**
 * Set while a sign-out waits for the server. Not a secret: it only says that
 * this browser must not renew the session from the httpOnly cookie. It lives in
 * localStorage so a new tab or a restarted browser honours it too.
 */
export const SIGN_OUT_PENDING_KEY = 'sign_out_pending';

export function signOutPending(): boolean {
  try {
    return globalThis.localStorage?.getItem(SIGN_OUT_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

function markSignOutPending(pending: boolean) {
  try {
    if (pending) globalThis.localStorage?.setItem(SIGN_OUT_PENDING_KEY, '1');
    else globalThis.localStorage?.removeItem(SIGN_OUT_PENDING_KEY);
  } catch {
    /* Storage blocked: the error the sign-out shows is then the only guard. */
  }
}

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
// Node (unit tests) keeps the process alive for an open channel; browsers have no unref.
(channel as { unref?: () => void } | null)?.unref?.();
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
  SESSION_REVOKED: 'This session was ended. Sign in again.',
  SESSION_REUSED: 'This session was ended. Sign in again.',
  SIGN_OUT_FAILED: 'You’re still signed in: the server didn’t end this session. Check your connection and try again.',
  ORIGIN_NOT_ALLOWED: 'This site isn’t allowed to use the Intelligence API. Contact support.',
  FORBIDDEN: 'You don’t have access to this action.',
  INVALID_INVITATION: 'This invitation is invalid, expired or already used. Ask for a new one.',
  INVITATION_EMAIL_MISMATCH: 'This invitation was sent to another email. Sign in with that account.',
  EMAIL_NOT_VERIFIED: 'Verify your email to accept invitations.',
  ALREADY_MEMBER: 'That person is already a member of this workspace.',
  LAST_OWNER: 'The workspace needs at least one owner.',
  MEMBER_NOT_FOUND: 'That person is no longer a member.',
  INVITATION_NOT_FOUND: 'That invitation was already accepted, revoked or expired.',
  AGENT_VERSION_NOT_FOUND: 'That version doesn’t exist.',
  AGENT_TEST_CASE_NOT_FOUND: 'That test case was deleted.',
  CARD_NOT_FOUND: 'This card was deleted.',
  INVALID_ASSIGNEE: 'Assign a member or an agent of this workspace.',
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
  LLM_KEY_REQUIRED: 'Intelligence’s AI credits are only for members with a paid seat. Add a workspace or personal provider key in Settings, or ask for a seat.',
  PLATFORM_LLM_QUOTA_EXCEEDED: 'This workspace used all the AI credits included in its seats for this period, and no own provider key took over: none serves this model, or an owner or admin turned that fallback off. Add a provider key in Settings, ask an owner to turn the fallback on, or wait for the next period.',
  PLATFORM_LLM_PRICE_UNKNOWN: 'That model can’t run on Intelligence’s keys because its price is unknown. Choose another model or use your own provider key.',
  NO_TEST_CASES: 'Write an input to test.',
  CARD_CONFLICT: 'This card changed. Review it and try again.',
  COLUMN_NOT_EMPTY: 'Move or delete the cards before deleting the column.',
  GITHUB_NOT_CONFIGURED: 'GitHub is unavailable',
  GITHUB_NOT_CONNECTED: 'GitHub isn’t connected to this workspace.',
  WORKSPACE_BUDGET_EXCEEDED: 'This workspace used its monthly budget. An owner or admin can raise it in Team settings.',
  RUN_NOT_RETRYABLE: 'Only a failed or cancelled run can be retried.',
  QUEUE_UNAVAILABLE: 'The run queue isn’t configured on this server.',
  INTEGRATION_EXISTS: 'There is already an integration with that name.',
  INTEGRATION_NOT_FOUND: 'That integration was deleted.',
  USER_SECRET_NOT_FOUND: 'That personal key no longer exists.',
  AGENT_EVALUATION_NOT_FOUND: 'That evaluation no longer exists.',
  AGENTS_MD_CONFIRMATION_REQUIRED: 'The repository already has an AGENTS.md. Review the changes and confirm.',
  AGENTS_MD_CHANGED: 'The AGENTS.md in the repository changed. Review the changes again.',
  AGENTS_MD_SECRET: 'The file contains a secret that couldn’t be removed. Delete it and try again.',
  REPOSITORY_NOT_FOUND: 'That repository isn’t connected to this workspace.',
  GITHUB_INSTALLATION_INACTIVE: 'The GitHub connection isn’t active. Reconnect GitHub and try again.',
  GITHUB_BRANCH_NOT_ALLOWED: 'Intelligence only writes to its own branches, never to the default branch.',
  ERD_SCHEMA_NOT_FOUND: 'That schema was deleted.',
  ERD_VERSION_CONFLICT: 'Someone saved this schema first. Reload it and try again.',
  ERD_INVALID: 'The schema has problems. Fix them and try again.',
  PRISMA_PARSE_ERROR: 'Schema couldn’t be imported',
  PROJECT_NOT_FOUND: 'That project doesn’t exist in this workspace.',
  PROJECT_REQUIRED: 'Create a project first, or choose one.',
  CONFIRMATION_MISMATCH: 'The confirmation text doesn’t match. Type it exactly as shown.',
  WORKSPACE_DELETION_PENDING: 'This workspace is already scheduled for deletion.',
  WORKSPACE_DELETION_NOT_PENDING: 'This workspace isn’t scheduled for deletion.',
  STORAGE_NOT_CONFIGURED: 'File storage isn’t configured on this server.',
  ARTIFACT_NOT_FOUND: 'That file was deleted or expired.',
  ARTIFACT_TOO_LARGE: 'That file is too large to store.',
  NO_WEBHOOK_TRIGGER: 'The published version doesn’t start from a webhook.',
  PLAN_NOT_FOUND: 'That plan was deleted.',
  PLAN_NOT_WAITING: 'This plan isn’t waiting for answers.',
  PLAN_NOT_READY: 'This plan isn’t ready to approve yet.',
  PLAN_NOT_PENDING: 'This plan was already decided.',
  PLAN_ALREADY_APPROVED: 'This plan was already approved.',
  PLAN_QUESTIONS_PENDING: 'Answer every question first.',
  PLAN_QUESTION_NOT_FOUND: 'That question no longer exists. Reload the plan.',
  CODER_NOT_CONFIGURED: 'The Coder sandbox isn’t set up on this server yet.',
  CODER_TASK_NOT_FOUND: 'That Coder task was deleted.',
  CODER_TASK_ACTIVE: 'This card already has a Coder task running.',
  CODER_TASK_BUSY: 'The Coder is still working on this task. Wait until the turn ends.',
  CODER_TASK_NOT_CANCELLABLE: 'This Coder task already finished.',
  SANDBOX_ENTITLEMENT_REQUIRED: 'Cloud computing isn’t active for you in this workspace: there is no active subscription or a payment failed.',
  SANDBOX_SEAT_REQUIRED: 'You don’t have a cloud computing seat in this workspace. Ask the owner or an admin to assign one.',
  SANDBOX_QUOTA_EXCEEDED: 'This workspace used all its sandbox minutes for this billing period.',
  SANDBOX_CONCURRENCY_LIMIT: 'You already run as many sandboxes at once as your seat allows. Wait for one to finish.',
  BILLING_NOT_CONFIGURED: 'Billing isn’t set up on this server yet.',
  BILLING_SUBSCRIPTION_EXISTS: 'This workspace already has a subscription. Change seats here or use the billing portal.',
  BILLING_CHECKOUT_COMPLETED: 'A payment for this workspace already went through. Wait a few seconds for the seats to appear, then reload.',
  BILLING_PAYMENT_PENDING: 'A payment for this workspace is still pending. Finish it from the invoice, or wait until Stripe resolves it, before you start another checkout.',
  BILLING_NO_CUSTOMER: 'This workspace hasn’t paid for anything yet, so there is no billing portal.',
  BILLING_NO_SUBSCRIPTION: 'This workspace has no active subscription.',
  BILLING_NOT_ACTIVE: 'Fix the pending payment in the billing portal before you change seats.',
  BILLING_SEATS_ASSIGNED: 'Free the assigned seats of that plan first.',
  BILLING_LAST_SEAT: 'You can’t remove the last seat. Cancel the subscription in the billing portal instead.',
  BILLING_NO_FREE_SEAT: 'There is no free seat of that plan. Buy one first.',
  BILLING_NO_SEATS: 'Choose at least one seat.',
  BILLING_ACTIVE_SUBSCRIPTION: 'Cancel the cloud computing subscription in the billing portal before deleting the workspace.',
  SEAT_VIEWER: 'Viewers can’t start cloud tasks. Change their role first.',
  ISSUE_NOT_FOUND: 'That issue isn’t in this workspace.',
  BOARD_NOT_FOUND: 'That board was deleted.',
  ERD_VERSION_NOT_FOUND: 'That schema version doesn’t exist.',
  ERD_SQL_UNSUPPORTED: 'This change can’t be written as SQL yet.',
  ERD_PROPOSAL_INVALID: 'The assistant proposed changes that don’t fit this schema. Ask again.',
  MIGRATION_NOT_FOUND: 'That migration was deleted.',
  MIGRATION_EMPTY: 'The database already matches this schema. Nothing to migrate.',
  MIGRATION_NOT_PROPOSED: 'Only a proposed migration can be approved or rejected.',
  MIGRATION_NOT_PENDING: 'This migration was already decided.',
  MIGRATION_NOT_APPROVED: 'Only an approved migration can be applied.',
  MIGRATION_CHECKSUM_MISMATCH: 'The SQL changed after it was reviewed. Propose the migration again.',
  MIGRATION_CREDENTIAL_REQUIRED: 'Choose two different databases: one to read, one allowed to migrate.',
  MIGRATION_FAILED: 'The migration failed and was rolled back.',
  DESTRUCTIVE_CONFIRMATION_REQUIRED: 'Confirm every table and enum that loses data.',
  SCHEMA_DRIFT: 'The database changed since this migration was proposed. Propose it again.',
  DATABASE_CONNECTION_FAILED: 'Couldn’t connect to the database.',
  DATABASE_NOT_FOUND: 'That database doesn’t exist.',
  DATABASE_QUERY_FAILED: 'The database refused a query.',
  DATABASE_URL_INVALID: 'The connection string isn’t valid.',
  CHANNEL_EXISTS: 'There is already a channel with that name.',
  CHANNEL_NOT_FOUND: 'That channel was deleted.',
  MCP_SERVER_EXISTS: 'There is already an MCP server with that name.',
  MCP_SERVER_NOT_FOUND: 'That MCP server was deleted.',
  MCP_URL_BLOCKED: 'That address is private or not allowed.',
  MCP_URL_REJECTED: 'This server’s URL carries credentials, so it isn’t used. Delete it and add it again with the secret in a header.',
  MCP_REDIRECT_REFUSED: 'The MCP server answered with a redirect. Use its final URL.',
  MCP_UNAUTHORIZED: 'The MCP server refused the headers.',
  MCP_HTTP_ERROR: 'The MCP server answered with an error.',
  MCP_RPC_ERROR: 'The MCP server answered with an error.',
  MCP_BAD_RESPONSE: 'The MCP server sent an answer Intelligence can’t read.',
  TEMPLATE_NOT_FOUND: 'That template no longer exists.',
  MCP_TOOL_REQUIRES_MCP: 'Allow the MCP servers tool to choose MCP tools.',
  MCP_TOOL_NOT_ALLOWED: 'Some MCP tools are no longer allowed in this workspace. Review the list.',
};

/** Codes the backend also writes inside error text (run and playground errors are plain strings). */
const TEXT_CODES = ['LLM_KEY_REQUIRED', 'PLATFORM_LLM_QUOTA_EXCEEDED', 'PLATFORM_LLM_PRICE_UNKNOWN', 'LLM_NOT_CONFIGURED'] as const;

/** Translates a stored error text when it carries one of TEXT_CODES; otherwise returns it as is. */
export function errorTextMessage(text: string, t: Translate = (value) => value): string {
  const code = TEXT_CODES.find((candidate) => new RegExp(`\\b${candidate}\\b`).test(text));
  return code ? t(ERROR_TEXT[code] as string) : text;
}

/** Field names a VALIDATION_ERROR points at (`config.model` becomes `model`). */
export function invalidFields(error: unknown): string[] {
  const details = detailList(error, 'VALIDATION_ERROR') as { path?: string }[] | null;
  return (details ?? []).map((item) => item?.path?.split('.').pop() ?? '').filter(Boolean);
}

/** Text for a failed request. Backend messages are in Spanish, so known codes are mapped here. */
export function errorMessage(error: unknown, t: Translate = (text) => text): string {
  if (error && typeof error === 'object' && 'status' in error) {
    const { code, status, requestId } = error as ApiError;
    if (code && ERROR_TEXT[code]) return t(ERROR_TEXT[code]);
    const scope = rateLimitScope(error);
    if (scope === 'user') return t('You’re going too fast. Wait a minute and try again.');
    if (scope === 'workspace') return t('This workspace reached its requests per minute. Wait a minute and try again.');
    if (status === 403) return t('You don’t have access to this action.');
    if (status === 429) return t('Too many requests. Wait a few minutes and try again.');
    if (status === 404) return t('We couldn’t find that. It may have been removed.');
    const text = t('Something went wrong ({code}). Try again.', { code: code ?? status });
    // Only unexpected errors carry the reference: it is what support looks up.
    return requestId ? `${text} ${t('Reference: {id}', { id: requestId })}` : text;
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
  let body: { error?: string | { code?: string; message?: string; details?: unknown; requestId?: string }; message?: string } = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON error */
  }
  const nested = typeof body.error === 'object' && body.error !== null ? body.error : undefined;
  // Errors without a JSON body: the header names the request when CORS exposes it.
  const requestId = nested?.requestId ?? res.headers?.get?.('x-request-id') ?? undefined;
  return {
    status: res.status,
    message:
      nested?.message ?? (typeof body.error === 'string' ? body.error : undefined) ?? body.message ?? res.statusText,
    ...(nested?.code ? { code: nested.code } : {}),
    ...(nested?.details ? { details: nested.details } : {}),
    ...(requestId ? { requestId } : {}),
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
    // A sign-out the server never confirmed: finish it instead of renewing.
    if (signOutPending()) {
      setAccessToken(null);
      if ((await finishSignOut()).ended) forget();
      return 'expired';
    }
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
    // Only a 401 speaks about the session. A 403 (ORIGIN_NOT_ALLOWED) or 415 is
    // a deployment problem: signing the person out would not fix it.
    if (res.status !== 401) throw error;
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
export type Workspace = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  role: WorkspaceRole;
  /** Set while the workspace waits to be deleted; an owner can still cancel. */
  deletionScheduledAt?: string | null;
};
export type Member = { id: string; email: string; name?: string | null; role: WorkspaceRole; joinedAt: string };
export type Invitation = {
  id: string;
  email: string;
  role: WorkspaceRole;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
  invitedById: string | null;
};
/** An invitation addressed to the signed-in person (`GET /invitations`). */
export type MyInvitation = Invitation & { workspace: { id: string; name: string; slug: string } };
/** Public preview of an emailed invitation (`POST /invitations/preview`); the email comes masked. */
export type InvitationPreview = {
  workspace: { name: string; slug: string };
  role: WorkspaceRole;
  email: string;
  status: Invitation['status'];
  expiresAt: string;
  invitedBy: { name: string } | null;
};

export type NodeType = 'trigger' | 'agent' | 'condition' | 'http' | 'human_approval' | 'output' | 'parallel' | 'join' | 'subworkflow';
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
export type WorkflowRef = { id: string; name: string; version?: number; versionId?: string };
export type RunSummary = {
  id: string;
  status: RunStatus;
  budget: string | null;
  cost: string;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  workflow: WorkflowRef;
  /** The run this one retries (`POST /runs/:id/retry`). */
  retryOfId?: string | null;
};
/** Model calls of one step, from `UsageRecord.stepId`. */
export type StepUsage = { calls: number; promptTokens: number; completionTokens: number; cost: string };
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
  usage?: StepUsage | null;
};
export type RunDetail = RunSummary & {
  workflowVersionId?: string;
  input: unknown;
  output: unknown;
  error: { code?: string; message?: string } | null;
  nodes: { id: string; type: NodeType; label: string | null }[];
  steps: RunStep[];
  events: { id: string; seq: number; type: string; createdAt: string }[];
  approvals: { id: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; stepId: string | null }[];
  /** Set when this run is a subworkflow started by a step of another run (Z6). */
  parentRunId?: string | null;
  /** Runs started by the subworkflow steps of this run (Z6). */
  children?: ChildRun[];
};
export type ChildRun = {
  id: string;
  status: RunStatus;
  parentStepId: string | null;
  cost: string;
  createdAt: string;
  finishedAt: string | null;
  workflow: { id: string; name: string; version: number };
};
export type RunQuery = { limit?: number; cursor?: string; status?: string; workflowId?: string; versionId?: string };
/** A queue job that used up its attempts (RUN-8). */
export type FailedJob = {
  queue: string;
  jobId: string;
  name: string;
  runId: string | null;
  attemptsMade: number;
  failedReason: string | null;
  failedAt: string | null;
  createdAt: string | null;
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
type UsageTotals = { calls: number; promptTokens: number; completionTokens: number; cost: string };
export type Usage = {
  since: string;
  until?: string;
  models: ({ provider: string; model: string } & UsageTotals)[];
  /** `projectId`/`agentId` null: usage without a project or a saved agent. */
  projects?: ({ projectId: string | null; name: string | null } & UsageTotals)[];
  agents?: ({ agentId: string | null; name: string | null } & UsageTotals)[];
  runs: { status: RunStatus; count: number }[];
};
/** Monthly spending limit of a workspace (`/workspaces/:id/limits`). Amounts are USD strings. */
export type WorkspaceLimits = {
  monthlyBudget: string | null;
  hardStop: boolean;
  alertThresholds: number[];
  period: { start: string; end: string };
  spent: string;
  remaining: string | null;
  exhausted: boolean;
  updatedAt: string | null;
  alerts: { threshold: number; spent: string; monthlyBudget: string; createdAt: string }[];
};
export type LimitsInput = { monthlyBudget: string | null; hardStop?: boolean; alertThresholds?: number[] };
export type IntegrationKind = 'LLM_PROVIDER' | 'DATABASE';
/** A workspace credential. The secret never comes back; `hint` is a masked preview. */
export type Integration = {
  id: string;
  kind: IntegrationKind;
  provider: string | null;
  name: string;
  hint: string | null;
  createdAt: string;
  updatedAt: string;
};
export type IntegrationInput =
  | { kind: 'LLM_PROVIDER'; provider: string; name: string; apiKey?: string; baseUrl?: string }
  | { kind: 'DATABASE'; provider?: string; name: string; connectionString: string };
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
  /** MCP tools the agent may call, as `serverId:tool`. Empty: none. */
  mcpTools?: string[];
  maxSteps: number;
  timeoutMs: number;
  maxCost?: number | null;
  temperature?: number | null;
  note?: string;
};
export type AgentVersion = Required<Omit<AgentConfig, 'note' | 'mcpTools'>> & {
  id: string;
  version: number;
  note: string | null;
  /** MCP tools chosen by this version (`serverId:tool`); empty or missing: none. */
  mcpTools?: string[];
  /** Set when this version is a copy of an earlier one (`/versions/:v/restore`). */
  restoredFrom?: number | null;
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
  testCaseId?: string | null;
  name?: string | null;
  version: number;
  status: 'SUCCEEDED' | 'FAILED';
  input: string;
  output: string | null;
  error: string | null;
  /** null when the case has no expected text. */
  passed?: boolean | null;
  model: string | null;
  cost: number;
  durationMs: number;
  promptTokens: number;
  completionTokens: number;
};
export type TestSummary = { total: number; succeeded: number; passed: number; failed: number; cost: number; durationMs: number };
export type AgentTestResponse = { version: number; summary?: TestSummary; data: AgentTestResult[] };
export type AgentCompareResponse = { a: Required<AgentTestResponse>; b: Required<AgentTestResponse> };
export type AgentTestCase = { id: string; name: string; input: string; expected: string | null; createdAt: string };
/** One saved test run (`GET /agents/:id/test-runs`). */
export type AgentTestRun = AgentTestResult & { testCaseName: string | null; createdAt: string };
export type AgentsMd = { version: number; filename: string; content: string };
/** Test cases or a comparison that runs in the background (`/agents/:id/evaluations`). */
export type AgentEvaluationStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
export type AgentEvaluation = {
  id: string;
  agentId: string;
  kind: 'TEST_CASES' | 'COMPARE';
  status: AgentEvaluationStatus;
  error: string | null;
  attempts: number;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  /** Only in `GET /evaluations/:id`, once it succeeded. */
  result?: Required<AgentTestResponse> | AgentCompareResponse | null;
};
export type EvaluationInput =
  | { kind: 'test_cases'; version?: number; testCaseIds?: string[] }
  | { kind: 'compare'; versionA: number; versionB: number; testCaseIds?: string[] };
/** AGENTS.md built for a connected repository: detected stack and commands, diff against the current file. */
export type RepositoryAgentsMd = AgentsMd & {
  repository: { id: string; fullName: string };
  detected: { stack: string[]; commands: Record<string, string>; sources: string[] };
  existing: { sha: string } | null;
  diff: string | null;
  changed: boolean;
};
export type AgentsMdPullRequest =
  | { status: 'unchanged'; redacted: boolean }
  | { status: 'opened'; redacted: boolean; branch: string; pullRequest: { number: number; url: string } };
/** Body of the 409 the server sends when the repository already has an AGENTS.md. */
export type AgentsMdConflict = { existingSha: string; diff: string };

// ERD: backend/src/routes/erd.ts and src/erd/types.ts
export type ErdColumn = {
  name: string;
  type: string;
  nullable?: boolean;
  list?: boolean;
  primaryKey?: boolean;
  unique?: boolean;
  default?: string | null;
  updatedAt?: boolean;
  dbName?: string | null;
  dbType?: string | null;
};
export type ErdIndex = { columns: string[]; unique?: boolean; name?: string | null };
export type ErdTable = {
  name: string;
  dbName?: string | null;
  columns: ErdColumn[];
  primaryKey?: string[] | null;
  indexes?: ErdIndex[];
  position?: { x: number; y: number } | null;
};
export type ErdRelation = {
  name?: string | null;
  fromTable: string;
  fromColumns: string[];
  toTable: string;
  toColumns: string[];
  onDelete?: string | null;
  onUpdate?: string | null;
};
export type ErdEnum = { name: string; dbName?: string | null; values: string[] };
export type ErdDocument = { tables: ErdTable[]; enums: ErdEnum[]; relations: ErdRelation[] };
export type ErdSchemaSummary = {
  id: string;
  projectId: string | null;
  name: string;
  /** Optimistic lock: every write sends it, a stale one gets 409 ERD_VERSION_CONFLICT. */
  version: number;
  tableCount: number;
  createdAt: string;
  updatedAt: string;
};
export type ErdSchema = ErdSchemaSummary & { document: ErdDocument };
export type ErdIssue = { path: string; message: string };
/** Snapshot written on every save (`/erd-schemas/:id/versions`). */
export type ErdVersion = { version: number; createdById: string | null; createdAt: string };
/** One side of a diff: a saved version, a document, or nothing. Omitted: previous / current. */
export type ErdDiffSide = { version: number } | { document: ErdDocument } | { empty: true };
/** backend/src/erd/diff.ts `SchemaChange`; only the fields the UI reads are typed. */
export type SchemaChange = {
  kind: string;
  destructive: boolean;
  reason?: string;
  table?: string | { name: string };
  column?: string | { name: string };
  enum?: string;
  [key: string]: unknown;
};
export type ErdDiff = { from: string; to: string; destructive: boolean; changes: SchemaChange[] };
export type ErdSql = ErdDiff & { statements: string[]; warnings: string[]; sql: string };
export type ErdIntrospection = { hash: string; document: ErdDocument; warnings: string[]; changes: SchemaChange[]; destructive: boolean };
export type MigrationStatus = 'PROPOSED' | 'APPROVED' | 'APPLYING' | 'APPLIED' | 'REJECTED' | 'FAILED';
export type SchemaMigration = {
  id: string;
  erdSchemaId: string;
  integrationId: string;
  migrationIntegrationId: string;
  targetVersion: number;
  status: MigrationStatus;
  sql: string;
  changes: SchemaChange[];
  checksum: string;
  destructive: boolean;
  /** Tables and enums `approve` needs in `confirmDestructive`. */
  confirmationRequired: string[];
  destructiveConfirmed: boolean;
  approvedAt: string | null;
  appliedAt: string | null;
  error: string | null;
  createdAt: string;
};
/** What the ERD assistant proposes. Nothing is saved: applying it is a PATCH with `proposedDocument`. */
export type ErdProposal = {
  explanation: string;
  operations: { op: string; [key: string]: unknown }[];
  proposedDocument: ErdDocument | null;
  changes: SchemaChange[];
  destructive: boolean;
  issues: ErdIssue[];
  cost: number;
  model: string;
  baseVersion: number;
};

// Planner: backend/src/routes/plans.ts and src/planner/planner.ts
export type PlanStatus = 'DRAFT' | 'PLANNING' | 'NEEDS_INPUT' | 'READY' | 'APPROVED' | 'REJECTED' | 'FAILED';
export type PlanTask = {
  key: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
  dependsOn: string[];
  priority: CardPriority;
};
export type PlanDocument = { summary: string; tasks: PlanTask[]; risks: { description: string; mitigation: string }[] };
export type PlanQuestion = { id: string; question: string; answer: string | null };
export type Plan = {
  id: string;
  projectId: string | null;
  title: string;
  source: 'OBJECTIVE' | 'ISSUE' | 'REPOSITORY';
  objective: string;
  issueId: string | null;
  repositoryId: string | null;
  model: string;
  status: PlanStatus;
  document: PlanDocument | null;
  questions: PlanQuestion[];
  cost: number;
  error: string | null;
  boardId: string | null;
  cardIds: string[];
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
export type PlanInput = { title: string; model: string; objective?: string; issueId?: string; repositoryId?: string; projectId?: string };

// Coder: backend/src/routes/coder.ts and src/coder/coder.ts
export type CoderTaskStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type CoderTestResult = { command: string | null; exitCode: number | null; passed: boolean | null; output: string };
export type CoderMessage = { id: string; role: 'USER' | 'AGENT'; content: string; authorId: string | null; turn: number | null; processedAt: string | null; createdAt: string };
export type CoderTask = {
  id: string;
  workspaceId: string;
  cardId: string;
  repositoryId: string;
  model: string;
  instructions: string;
  status: CoderTaskStatus;
  /** 1 = the task; one more per correction message. */
  turn: number;
  branch: string | null;
  prNumber: number | null;
  prUrl: string | null;
  sandboxId: string | null;
  diffArtifactId: string | null;
  logArtifactId: string | null;
  testResult: CoderTestResult | null;
  summary: string | null;
  cost: number;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
export type CoderTaskDetail = CoderTask & { diffTruncated: boolean; messages: CoderMessage[] };
export type CoderEvent = { seq: number; type: string; payload: Record<string, unknown>; createdAt?: string };
/** Seat that decides sandbox size and concurrency for the person who starts a turn. */
export type SandboxSeat = { source: 'paid' | 'operator'; tier: SeatTier; vcpus: number; memoryGb: number; maxConcurrent: number };
export type SandboxBlockReason = 'NO_SUBSCRIPTION' | 'PAYMENT_PAST_DUE' | 'SUBSCRIPTION_INACTIVE' | 'NO_SEAT';
/**
 * Paid cloud computing: the caller's seat and the workspace's shared minute pool
 * for the current billing period (seconds). Fields after `periodEnd` are missing
 * on older servers.
 */
export type SandboxAllowance = {
  enabled: boolean;
  monthlySeconds: number;
  usedSeconds: number;
  reservedSeconds: number;
  remainingSeconds: number;
  maxConcurrent: number;
  activeTasks: number;
  activeCpuMs: number;
  memoryMbSeconds: number;
  periodStart: string;
  periodEnd: string;
  reason?: SandboxBlockReason | null;
  seat?: SandboxSeat | null;
  paidPoolSeconds?: number;
  operatorSeconds?: number;
  subscriptionStatus?: string | null;
  cancelAtPeriodEnd?: boolean;
};
/**
 * `sandbox` is the paid-feature state (missing on older servers). `upgradeUrl`
 * is an optional external link; without it the UI links to /dashboard/billing.
 */
export type CoderStatus = {
  configured: boolean;
  provider: string | null;
  networkIsolation: boolean | null;
  sandbox?: SandboxAllowance;
  upgradeUrl?: string | null;
};
export type CoderTaskInput = { cardId: string; repositoryId: string; model: string; instructions?: string };

// Billing: backend/src/routes/billing.ts (cloud computing seats, Stripe).
export type BillingSubscription = {
  /** Stripe status: active, trialing, past_due, unpaid, canceled, incomplete, incomplete_expired, paused. */
  status: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  poolSeconds: number;
  hasCustomer: boolean;
};
export type SeatAssignment = { userId: string; tier: SeatTier; name: string | null; email: string; assignedAt: string };
export type WorkspaceBilling = {
  configured: boolean;
  subscription: BillingSubscription | null;
  /** Seats bought per plan. */
  seats: SeatCounts;
  /** OWNER/ADMIN only (null for others). */
  assigned: SeatCounts | null;
  assignments: SeatAssignment[] | null;
  /** OWNER/ADMIN only (null for others): duplicate Stripe subscriptions not yet resolved (double charge). */
  duplicateSubscriptions?: number | null;
  /** Workspace pool (no seat). */
  pool: SandboxAllowance;
  /** The caller's seat and the same pool. */
  me: SandboxAllowance;
  operatorGrant: { tier: SeatTier; monthlySeconds: number; maxConcurrent: number } | null;
  permissions: { manageBilling: boolean; assignSeats: boolean; manageLlmFallback?: boolean };
  /** Model calls on Intelligence's keys this period (missing on older servers). */
  platformLlm?: PlatformLlmUsage;
};
/**
 * Included AI credits on Intelligence's model keys: only members with a paid seat
 * (or an operator grant) use them, first, up to the workspace pool in USD.
 * `eligible` is the caller. `byokFallback`: what happens when they run out.
 */
export type PlatformLlmUsage = {
  eligible: boolean;
  source: 'paid' | 'operator' | null;
  reason: 'NO_SUBSCRIPTION' | 'SUBSCRIPTION_INACTIVE' | 'NO_SEAT' | 'NOT_MEMBER' | null;
  poolUsd: number;
  paidPoolUsd: number;
  operatorUsd: number;
  spentUsd: number;
  reservedUsd: number;
  remainingUsd: number;
  periodStart: string;
  periodEnd: string;
  /** enabled: continue on a workspace or personal key (billed by the provider); off = hard stop. */
  byokFallback?: { enabled: boolean; ownKeyCalls: number; ownKeyEstimatedUsd: number };
};
export type SeatChange = { seats: SeatCounts; poolSeconds: number; pending: boolean; invoiceUrl: string | null };

// Triggers: backend/src/workflow/triggers.ts
export type TriggerKind = 'MANUAL' | 'SCHEDULE' | 'WEBHOOK';
export type WorkflowTrigger = {
  kind: TriggerKind;
  id?: string;
  cron?: string | null;
  nextRunAt?: string | null;
  lastRunAt?: string | null;
  url?: string;
};
/** What publishing did to the trigger. `webhook.secret` comes only when it was created: show it once. */
export type TriggerSync = { kind: TriggerKind; nextRunAt?: string | null; webhook?: { id: string; url: string; secret?: string } };
export type PublishResult = { id: string; version: number; publishedAt: string; trigger?: TriggerSync };

// Artifacts, channels, MCP, templates
export type Artifact = {
  id: string;
  name: string;
  kind: string;
  contentType: string;
  size: number;
  sha256: string;
  expiresAt: string | null;
  createdAt: string;
};
export const NOTIFICATION_EVENTS = ['run.failed', 'approval.requested', 'budget.threshold'] as const;
export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number];
export type ChannelProvider = 'slack' | 'discord';
/** The webhook URL never comes back; `hint` is the host and its last characters. */
export type NotificationChannel = { id: string; provider: ChannelProvider; name: string; hint: string; events: NotificationEvent[]; createdAt: string };
/** Headers never come back; `hasHeaders` says whether there are any. Only the origin of the URL is shown (R1). */
export type McpServer = {
  id: string;
  name: string;
  origin: string;
  /** Saved before the URL rule: the server isn't used until it is added again. */
  urlRejected: boolean;
  hasHeaders: boolean;
  allowedTools: string[];
  enabled: boolean;
  createdAt: string;
};
const MCP_SECRET_PARAM = /token|key|secret|pass|auth|sig|credential|session|bearer|jwt|code|cookie/i;
/** Same rule as the backend (src/mcp/url.ts): https, no user or password, no fragment, no credential-like query parameter. */
export const mcpUrlAllowed = (value: string): boolean => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) return false;
  return ![...url.searchParams.keys()].some((name) => MCP_SECRET_PARAM.test(name));
};
export type McpTool = { name: string; description?: string; allowed: boolean };
/** One MCP tool an agent can choose: `ref` is `serverId:tool`. */
export type McpToolOption = { ref: string; serverId: string; serverName: string; serverEnabled: boolean; tool: string; selected?: boolean };
export type AgentMcpTools = { mode: 'none' | 'selected'; data: McpToolOption[]; stale: string[] };
/** Choosable MCP tools from the workspace servers: the tools an admin allowed. */
export const mcpToolOptions = (servers: McpServer[]): McpToolOption[] =>
  servers.flatMap((server) =>
    server.allowedTools.map((tool) => ({ ref: `${server.id}:${tool}`, serverId: server.id, serverName: server.name, serverEnabled: server.enabled, tool })),
  );
export type TemplateSummary = { id: string; kind: 'workflow' | 'agent'; name: string; description: string };
export type InstantiatedTemplate =
  | { kind: 'workflow'; templateId: string; workflow: { id: string; name: string } }
  | { kind: 'agent'; templateId: string; agent: { id: string; name: string } };
/** `POST /integrations/:id/test` for a database: never the secret, only what went wrong and how to fix it. */
export type ConnectionTest = {
  ok: boolean;
  serverVersion?: string;
  reason?: string;
  hint?: string;
  preset?: string;
  pooled?: boolean;
  warnings?: string[];
};

// Kanban: backend/src/routes/kanban.ts
export type CardPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type BoardSummary = { id: string; name: string; description: string | null; updatedAt: string; cardCount: number };
export type BoardColumn = { id: string; name: string; position: number };
export type CardLinkType = 'issue' | 'pull_request' | 'run' | 'branch' | 'url';
export type CardLink = { type: CardLinkType; url: string; label?: string };
export type ActorType = 'USER' | 'AGENT';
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
  dueAt?: string | null;
  assigneeUserId?: string | null;
  assigneeAgentId?: string | null;
  links?: CardLink[];
  updatedById?: string | null;
  updatedByType?: ActorType;
};
export type Board = {
  id: string;
  name: string;
  description: string | null;
  columns: BoardColumn[];
  cards: Card[];
  /** Sequence of the last board event: where the live stream resumes. */
  lastEventSeq?: number;
};
export type CardInput = {
  title?: string;
  description?: string | null;
  priority?: CardPriority;
  dueAt?: string | null;
  labels?: string[];
  assigneeUserId?: string | null;
  assigneeAgentId?: string | null;
  links?: CardLink[];
};
export type CardComment = { id: string; cardId: string; authorId: string | null; authorType: ActorType; body: string; createdAt: string };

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
  /** Pull requests only: source and target branch. */
  headRef?: string | null;
  baseRef?: string | null;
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

/** Keeps the access token of a new session in memory; a new session replaces a pending sign-out. */
function keep(response: AuthResponse): AuthResponse {
  markSignOutPending(false);
  setAccessToken(response.accessToken);
  return response;
}

/**
 * Asks the server to end the session of the refresh cookie. A 2xx ends it; a
 * 401 means the server already holds no session for this cookie. Otherwise
 * (offline: status 0) the pending flag stays. Never rejects.
 */
async function finishSignOut(): Promise<{ ended: boolean; status: number }> {
  let status = 0;
  try {
    const res = await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    status = res.status;
  } catch {
    /* Offline or the API is down. */
  }
  const ended = (status >= 200 && status < 300) || status === 401;
  markSignOutPending(!ended);
  return { ended, status };
}

export const api = {
  // The health router lives at the server root, not under /api/v1.
  health: () => request<{ status: string }>(`${API_ORIGIN}/health`),

  // The backend owns the OAuth flow and redirects back to /auth/callback.
  oauthUrl: (provider: string) => `${BACKEND_API_URL}/auth/oauth/${provider}`,
  githubAuthUrl: () => `${BACKEND_API_URL}/auth/oauth/github`,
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
  /**
   * Ends this session on the server. Only then is it forgotten here. When the
   * server does not confirm, the httpOnly cookie still works, so this rejects
   * with SIGN_OUT_FAILED, keeps the page signed in, and leaves the pending
   * flag: no page renews from the cookie until a retry reaches the server.
   */
  logout: async () => {
    const { ended, status } = await finishSignOut();
    if (!ended) {
      throw { status, code: 'SIGN_OUT_FAILED', message: 'Sign-out not confirmed by the server' } satisfies ApiError;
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
  /** OWNER or ADMIN. Only an OWNER gives or takes the OWNER role. */
  updateMember: (workspaceId: string, userId: string, role: WorkspaceRole) =>
    send<Member>('PATCH', `/workspaces/${workspaceId}/members/${userId}`, { role }),
  /** Removing yourself is leaving the workspace. */
  removeMember: (workspaceId: string, userId: string) => send<void>('DELETE', `/workspaces/${workspaceId}/members/${userId}`),
  invitations: (workspaceId: string) => request<List<Invitation>>(`/workspaces/${workspaceId}/invitations`),
  /** A new invitation to the same email replaces the pending one. */
  invite: (workspaceId: string, email: string, role: WorkspaceRole) =>
    send<Invitation>('POST', `/workspaces/${workspaceId}/invitations`, { email, role }),
  revokeInvitation: (workspaceId: string, invitationId: string) =>
    send<void>('DELETE', `/workspaces/${workspaceId}/invitations/${invitationId}`),
  /** Pending invitations for the signed-in person; empty until the email is verified. */
  myInvitations: () => request<List<MyInvitation>>('/invitations'),
  /** Public: where an emailed link leads (workspace, role, masked email) before signing in. */
  invitationPreview: (token: string) => send<InvitationPreview>('POST', '/invitations/preview', { token }),
  /** `token` comes from the email link; `invitationId` from `myInvitations`. */
  acceptInvitation: (body: { token: string } | { invitationId: string }) =>
    send<Workspace>('POST', '/invitations/accept', body),
  projects: (workspaceId: string) => request<List<Project>>(`/workspaces/${workspaceId}/projects`),
  createProject: (workspaceId: string, body: { name: string; description?: string }) =>
    send<Project>('POST', `/workspaces/${workspaceId}/projects`, body),
  /** This month by default; `from`/`to` are ISO dates, at most 366 days apart. */
  usage: (workspaceId: string, range: { from?: string; to?: string } = {}) =>
    request<Usage>(`/workspaces/${workspaceId}/usage${query(range)}`),
  /** OWNER or ADMIN. */
  limits: (workspaceId: string) => request<WorkspaceLimits>(`/workspaces/${workspaceId}/limits`),
  updateLimits: (workspaceId: string, body: LimitsInput) => send<WorkspaceLimits>('PUT', `/workspaces/${workspaceId}/limits`, body),
  /** Any member reads the list; OWNER or ADMIN change it. */
  integrations: (workspaceId: string, kind?: IntegrationKind) =>
    request<List<Integration>>(`/workspaces/${workspaceId}/integrations${query({ kind })}`),
  addIntegration: (workspaceId: string, body: IntegrationInput) =>
    send<Integration>('POST', `/workspaces/${workspaceId}/integrations`, body),
  /** Copies one of your personal keys or connections into the workspace. */
  importIntegration: (workspaceId: string, userSecretId: string, name?: string) =>
    send<Integration>('POST', `/workspaces/${workspaceId}/integrations/import`, { userSecretId, ...(name ? { name } : {}) }),
  updateIntegration: (workspaceId: string, id: string, body: { apiKey?: string; baseUrl?: string; connectionString?: string }) =>
    send<Integration>('PATCH', `/workspaces/${workspaceId}/integrations/${id}`, body),
  deleteIntegration: (workspaceId: string, id: string) => send<void>('DELETE', `/workspaces/${workspaceId}/integrations/${id}`),

  workflows: (workspaceId: string) => request<List<WorkflowSummary>>(`/workspaces/${workspaceId}/workflows`),
  createWorkflow: (workspaceId: string, name: string, projectId?: string) =>
    send<{ id: string }>('POST', `/workspaces/${workspaceId}/workflows`, { name, ...(projectId ? { projectId } : {}) }),
  workflow: (id: string) => request<WorkflowDetail>(`/workflows/${id}`),
  saveDraft: (id: string, scene: Scene) => send<{ id: string }>('PUT', `/workflows/${id}/draft`, { scene }),
  publish: (id: string) => send<PublishResult>('POST', `/workflows/${id}/publish`),
  /** Trigger of the published version; `{ kind: 'MANUAL' }` when there is none. */
  workflowTrigger: (id: string) => request<WorkflowTrigger>(`/workflows/${id}/trigger`),
  /** OWNER or ADMIN. The old secret stops working; the new one is shown once. */
  rotateWebhookSecret: (id: string) => send<{ id: string; url: string; secret: string }>('POST', `/workflows/${id}/trigger/rotate-secret`),
  startRun: (id: string, body: { input?: Record<string, unknown>; budget?: number }) =>
    send<{ runId: string }>('POST', `/workflows/${id}/runs`, body),

  runs: (workspaceId: string, query: RunQuery = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value) params.set(key, String(value));
    return request<List<RunSummary>>(`/workspaces/${workspaceId}/runs?${params}`);
  },
  run: (id: string) => request<RunDetail>(`/runs/${id}?stepsLimit=100&eventsLimit=100`),
  cancelRun: (id: string) => send<unknown>('POST', `/runs/${id}/cancel`),
  /** A new run with the same version, input and budget; the original stays as it was. */
  retryRun: (id: string) => send<{ runId: string; retryOfId: string }>('POST', `/runs/${id}/retry`),
  /** Path of the run's live events; read it with `openEventStream` (lib/stream.ts). */
  runStreamPath: (id: string) => `/runs/${id}/events`,
  /** OWNER or ADMIN. 503 QUEUE_UNAVAILABLE when the server has no queue. */
  failedJobs: (workspaceId: string, limit = 50) => request<List<FailedJob>>(`/workspaces/${workspaceId}/failed-jobs${query({ limit })}`),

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
  /** MCP tools an agent can choose (`GET /agents/:id/mcp-tools`); `stale` were chosen but are no longer allowed. */
  agentMcpTools: (id: string) => request<AgentMcpTools>(`/agents/${id}/mcp-tools`),
  /** Versions are immutable: a configuration change is always a new one. */
  saveAgentVersion: (id: string, config: AgentConfig) => send<AgentVersion>('POST', `/agents/${id}/versions`, config),
  testAgent: (id: string, version: number, input: string) =>
    send<AgentTestResponse>('POST', `/agents/${id}/playground`, { version, input }),
  /** Saved test cases or a comparison run in the background: 202, then poll `evaluation`. */
  startEvaluation: (id: string, body: EvaluationInput) => send<AgentEvaluation>('POST', `/agents/${id}/evaluations`, body),
  evaluations: (id: string) => request<List<AgentEvaluation>>(`/agents/${id}/evaluations`),
  evaluation: (id: string, evaluationId: string) => request<AgentEvaluation>(`/agents/${id}/evaluations/${evaluationId}`),
  /** Copies an earlier version as the next one; nothing is overwritten. */
  restoreAgentVersion: (id: string, version: number) =>
    send<AgentVersion>('POST', `/agents/${id}/versions/${version}/restore`),
  testCases: (id: string) => request<List<AgentTestCase>>(`/agents/${id}/test-cases`),
  addTestCase: (id: string, body: { name: string; input: string; expected: string | null }) =>
    send<AgentTestCase>('POST', `/agents/${id}/test-cases`, body),
  updateTestCase: (id: string, caseId: string, body: { name: string; input: string; expected: string | null }) =>
    send<AgentTestCase>('PATCH', `/agents/${id}/test-cases/${caseId}`, body),
  deleteTestCase: (id: string, caseId: string) => send<void>('DELETE', `/agents/${id}/test-cases/${caseId}`),
  testRuns: (id: string, version?: number) => request<List<AgentTestRun>>(`/agents/${id}/test-runs${query({ version })}`),
  agentsMd: (id: string, version?: number) => request<AgentsMd>(`/agents/${id}/agents-md${query({ version })}`),
  /** Read only: detects the stack of the repository and diffs against its AGENTS.md. */
  agentsMdForRepository: (id: string, repositoryId: string, version?: number) =>
    send<RepositoryAgentsMd>('POST', `/agents/${id}/agents-md/repository`, { repositoryId, ...(version ? { version } : {}) }),
  /**
   * Opens a pull request on an `intelligence/agents-md-*` branch. Replacing an
   * existing file needs `expectedSha`, the one the person saw in the diff.
   */
  agentsMdPullRequest: (id: string, body: { repositoryId: string; version?: number; content?: string; expectedSha?: string }) =>
    send<AgentsMdPullRequest>('POST', `/agents/${id}/agents-md/pull-request`, body),

  erdSchemas: (workspaceId: string) => request<List<ErdSchemaSummary>>(`/workspaces/${workspaceId}/erd-schemas`),
  /** Empty, or parsed from a `schema.prisma` (`prismaSchema`). */
  createErdSchema: (workspaceId: string, body: { name: string; projectId?: string; prismaSchema?: string }) =>
    send<ErdSchema>('POST', `/workspaces/${workspaceId}/erd-schemas`, body),
  erdSchema: (id: string) => request<ErdSchema>(`/erd-schemas/${id}`),
  updateErdSchema: (id: string, version: number, body: { name?: string; projectId?: string | null; document?: ErdDocument }) =>
    send<ErdSchema>('PATCH', `/erd-schemas/${id}`, { ...body, version }),
  /** OWNER or ADMIN. */
  deleteErdSchema: (id: string) => send<void>('DELETE', `/erd-schemas/${id}`),
  /** Replaces the document; tables that still exist keep their position. */
  importPrisma: (id: string, version: number, source: string) =>
    send<ErdSchema>('POST', `/erd-schemas/${id}/import/prisma`, { source, version }),
  exportPrisma: (id: string) => request<{ version: number; source: string }>(`/erd-schemas/${id}/export/prisma`),
  erdIssues: (id: string) => request<List<ErdIssue>>(`/erd-schemas/${id}/issues`),
  /** Problems plus foreign key indexes and relation checks; no model call. */
  erdLint: (id: string) => request<List<ErdIssue>>(`/erd-schemas/${id}/lint`),
  erdVersions: (id: string) => request<List<ErdVersion>>(`/erd-schemas/${id}/versions`),
  erdVersion: (id: string, version: number) => request<ErdVersion & { document: ErdDocument }>(`/erd-schemas/${id}/versions/${version}`),
  /** Computes only; nothing touches a database. */
  erdDiff: (id: string, body: { from?: ErdDiffSide; to?: ErdDiffSide } = {}) => send<ErdDiff>('POST', `/erd-schemas/${id}/diff`, body),
  erdSql: (id: string, body: { from?: ErdDiffSide; to?: ErdDiffSide } = {}) => send<ErdSql>('POST', `/erd-schemas/${id}/sql`, body),
  /** Editors. Reads the database of a DATABASE integration; the stored document stays as it is. */
  introspectErd: (id: string, integrationId: string) => send<ErdIntrospection>('POST', `/erd-schemas/${id}/introspect`, { integrationId }),
  erdMigrations: (id: string) => request<List<SchemaMigration>>(`/erd-schemas/${id}/migrations`),
  /** Editors propose; two different integrations: one read only, one allowed to migrate. */
  proposeMigration: (id: string, body: { integrationId: string; migrationIntegrationId: string; version?: number }) =>
    send<SchemaMigration>('POST', `/erd-schemas/${id}/migrations`, body),
  /** OWNER or ADMIN. `checksum` is the one reviewed; destructive ones list every affected table or enum. */
  approveMigration: (id: string, migrationId: string, body: { checksum: string; confirmDestructive?: string[] }) =>
    send<SchemaMigration>('POST', `/erd-schemas/${id}/migrations/${migrationId}/approve`, body),
  rejectMigration: (id: string, migrationId: string) => send<SchemaMigration>('POST', `/erd-schemas/${id}/migrations/${migrationId}/reject`),
  /** OWNER or ADMIN. 409 SCHEMA_DRIFT or 422 MIGRATION_FAILED carry the migration in `details`. */
  applyMigration: (id: string, migrationId: string) => send<SchemaMigration>('POST', `/erd-schemas/${id}/migrations/${migrationId}/apply`),
  /** Editors. Proposes only; saving the proposal is `updateErdSchema` with `proposedDocument`. */
  erdAssistant: (id: string, body: { message: string; model: string }) => send<ErdProposal>('POST', `/erd-schemas/${id}/assistant`, body),

  plans: (workspaceId: string, status?: PlanStatus) => request<List<Plan>>(`/workspaces/${workspaceId}/plans${query({ status })}`),
  /** 202: the worker plans in the background; poll `plan` until it leaves DRAFT or PLANNING. */
  createPlan: (workspaceId: string, body: PlanInput) => send<Plan>('POST', `/workspaces/${workspaceId}/plans`, body),
  plan: (id: string) => request<Plan>(`/plans/${id}`),
  answerPlan: (id: string, answers: { questionId: string; answer: string }[]) => send<Plan>('POST', `/plans/${id}/answers`, { answers }),
  /** Creates one card per task in that column, all at once; repeating it creates nothing new. */
  approvePlan: (id: string, body: { boardId: string; columnId: string }) => send<Plan & { created: boolean }>('POST', `/plans/${id}/approve`, body),
  rejectPlan: (id: string) => send<Plan>('POST', `/plans/${id}/reject`),
  coderStatus: (workspaceId: string) => request<CoderStatus>(`/workspaces/${workspaceId}/coder`),
  coderTasks: (workspaceId: string, filter: { cardId?: string; status?: CoderTaskStatus } = {}) =>
    request<List<CoderTask>>(`/workspaces/${workspaceId}/coder-tasks${query(filter)}`),
  /** 202: the worker runs the turn in a fresh sandbox; follow `coderStreamPath`. */
  createCoderTask: (workspaceId: string, body: CoderTaskInput) => send<CoderTask>('POST', `/workspaces/${workspaceId}/coder-tasks`, body),
  coderTask: (id: string) => request<CoderTaskDetail>(`/coder-tasks/${id}`),
  coderEvents: (id: string, after = 0) => request<List<CoderEvent>>(`/coder-tasks/${id}/events${query({ after, limit: 500 })}`),
  coderDiff: (id: string) => request<{ diff: string; truncated: boolean; artifactId: string | null }>(`/coder-tasks/${id}/diff`),
  cancelCoderTask: (id: string) => send<CoderTask>('POST', `/coder-tasks/${id}/cancel`),
  /** A correction: a new turn in a new sandbox, restored from the PR branch. */
  sendCoderMessage: (id: string, content: string) => send<CoderTask & { messageId: string }>('POST', `/coder-tasks/${id}/messages`, { content }),
  /** Path of the live activity; read it with `openEventStream` (lib/stream.ts). */
  coderStreamPath: (id: string) => `/coder-tasks/${id}/stream`,

  billing: (workspaceId: string) => request<WorkspaceBilling>(`/workspaces/${workspaceId}/billing`),
  /** OWNER. Returns the Stripe Checkout URL; seats appear after Stripe confirms the payment. */
  billingCheckout: (workspaceId: string, seats: Partial<SeatCounts>, locale: Locale) =>
    send<{ url: string }>('POST', `/workspaces/${workspaceId}/billing/checkout`, { seats, locale }),
  /** OWNER. Stripe Customer Portal: payment method, invoices, cancellation. */
  billingPortal: (workspaceId: string, locale: Locale) => send<{ url: string }>('POST', `/workspaces/${workspaceId}/billing/portal`, { locale }),
  /** OWNER. Adding is charged pro rata now (202 + invoiceUrl when the payment needs action); removing has no refund. */
  setSeatQuantity: (workspaceId: string, tier: SeatTier, quantity: number) =>
    send<SeatChange>('PUT', `/workspaces/${workspaceId}/billing/seats/${tier}`, { quantity }),
  /** OWNER or ADMIN. `null` frees the seat. */
  assignSeat: (workspaceId: string, userId: string, tier: SeatTier | null) =>
    send<{ userId: string; tier: SeatTier | null }>('PUT', `/workspaces/${workspaceId}/billing/assignments/${userId}`, { tier }),
  /** OWNER or ADMIN. When the included AI credits run out: continue on own keys (true, default) or stop. */
  setLlmFallback: (workspaceId: string, enabled: boolean) => send<{ enabled: boolean }>('PUT', `/workspaces/${workspaceId}/billing/llm-fallback`, { enabled }),

  artifacts: (workspaceId: string, kind?: string) => request<List<Artifact>>(`/workspaces/${workspaceId}/artifacts${query({ kind, limit: 200 })}`),
  /** A short-lived signed URL; the bucket is private. */
  artifactDownloadUrl: (id: string) => send<{ url: string; expiresAt: string }>('POST', `/artifacts/${id}/download-url`),
  /** OWNER or ADMIN. */
  deleteArtifact: (id: string) => send<void>('DELETE', `/artifacts/${id}`),

  /** OWNER or ADMIN only, reading included. */
  channels: (workspaceId: string) => request<List<NotificationChannel>>(`/workspaces/${workspaceId}/notification-channels`),
  addChannel: (workspaceId: string, body: { name: string; provider: ChannelProvider; webhookUrl: string; events: NotificationEvent[] }) =>
    send<NotificationChannel>('POST', `/workspaces/${workspaceId}/notification-channels`, body),
  /** Always 200: `ok` false with the provider's error when the message didn't arrive. */
  testChannel: (workspaceId: string, channelId: string) =>
    send<{ ok: boolean; error?: string }>('POST', `/workspaces/${workspaceId}/notification-channels/${channelId}/test`),
  deleteChannel: (workspaceId: string, channelId: string) => send<void>('DELETE', `/workspaces/${workspaceId}/notification-channels/${channelId}`),

  /** Any member reads; OWNER or ADMIN change. */
  mcpServers: (workspaceId: string) => request<List<McpServer>>(`/workspaces/${workspaceId}/mcp-servers`),
  addMcpServer: (workspaceId: string, body: { name: string; url: string; headers?: Record<string, string>; allowedTools?: string[] }) =>
    send<McpServer>('POST', `/workspaces/${workspaceId}/mcp-servers`, body),
  updateMcpServer: (workspaceId: string, serverId: string, body: { allowedTools?: string[]; enabled?: boolean }) =>
    send<McpServer>('PATCH', `/workspaces/${workspaceId}/mcp-servers/${serverId}`, body),
  /** Asks the server for its tools; the allowed list does not change. */
  discoverMcpTools: (workspaceId: string, serverId: string) =>
    send<List<McpTool>>('POST', `/workspaces/${workspaceId}/mcp-servers/${serverId}/discover`),
  deleteMcpServer: (workspaceId: string, serverId: string) => send<void>('DELETE', `/workspaces/${workspaceId}/mcp-servers/${serverId}`),

  templates: () => request<List<TemplateSummary>>('/templates'),
  /** Editors. A workflow comes as an unpublished draft; an agent with version 1. */
  instantiateTemplate: (workspaceId: string, templateId: string, body: { name?: string; projectId?: string } = {}) =>
    send<InstantiatedTemplate>('POST', `/workspaces/${workspaceId}/templates/${encodeURIComponent(templateId)}/instantiate`, body),

  /** OWNER. `confirm` is the exact slug; deletion waits a grace period and can be cancelled. */
  deleteWorkspace: (id: string, confirm: string) =>
    send<{ id: string; deletionScheduledAt: string }>('DELETE', `/workspaces/${id}`, { confirm }),
  cancelWorkspaceDeletion: (id: string) => send<{ id: string; deletionScheduledAt: null }>('POST', `/workspaces/${id}/deletion/cancel`),
  /** OWNER or ADMIN. Builds a JSON export and stores it as an artifact. */
  exportWorkspace: (id: string) => send<Artifact>('POST', `/workspaces/${id}/export`),
  /** Editors. */
  updateProject: (id: string, body: { name?: string; description?: string | null }) => send<Project>('PATCH', `/projects/${id}`, body),
  /** OWNER or ADMIN. `confirm` is the exact project name. */
  deleteProject: (id: string, confirm: string) => send<void>('DELETE', `/projects/${id}`, { confirm }),
  /** OWNER or ADMIN; DATABASE integrations only. */
  testIntegration: (workspaceId: string, id: string) => send<ConnectionTest>('POST', `/workspaces/${workspaceId}/integrations/${id}/test`),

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
  comments: (boardId: string, cardId: string) => request<List<CardComment>>(`/boards/${boardId}/cards/${cardId}/comments`),
  addComment: (boardId: string, cardId: string, body: string) =>
    send<CardComment>('POST', `/boards/${boardId}/cards/${cardId}/comments`, { body }),
  /** Path of the live stream; read it with `openEventStream` (lib/stream.ts). */
  boardStreamPath: (boardId: string) => `/boards/${boardId}/stream`,

  github: (workspaceId: string) => request<GitHubStatus>(`/workspaces/${workspaceId}/github`),
  installGitHub: (workspaceId: string) => send<{ url: string }>('POST', `/workspaces/${workspaceId}/github/install`),
  syncGitHub: (workspaceId: string) =>
    send<{ repositories: number; issues: number }>('POST', `/workspaces/${workspaceId}/github/sync`),
  repositories: (workspaceId: string) => request<List<Repository>>(`/workspaces/${workspaceId}/repositories`),
  issues: (workspaceId: string, filters: IssueQuery = {}) =>
    request<List<Issue>>(`/workspaces/${workspaceId}/issues${query(filters)}`),
};
