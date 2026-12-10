/**
 * API contract types, mirrored by hand from the backend zod schemas.
 * Never add a field that the backend does not send. Sources (../backend/src):
 *
 * - common/errors.ts, common/error-middleware.ts  -> ApiErrorBody, BackendErrorCode
 * - common/pagination.ts                           -> Page<T>, PageQuery (limit 1..100, default 25)
 * - common/actor.ts                                -> Surface, ClientSurface
 * - auth/router.ts, auth/sessions.ts               -> AuthStartResponse, TokenResponse, LogoutResponse
 * - auth/permissions.ts                            -> Role, Permission
 * - users/schemas.ts                               -> Me, PublicUser
 * - organizations/schemas.ts                       -> Org, OrgWithRole, Member, CreateOrgBody, AddMemberBody
 * - projects/schemas.ts                            -> Project, ProjectMember, CreateProjectBody, AddProjectMemberBody
 * - repos/schemas.ts                               -> Repo, ConnectRepoBody
 * - issues/schemas.ts                              -> Issue, CreateIssueBody, ListIssuesQuery
 * - reviews/schemas.ts                             -> Review, RequestReviewBody, DecideReviewBody
 * - workflows/schemas.ts                           -> Workflow, WorkflowRun, RunWorkflowBody, ListWorkflowsQuery
 * - services/schemas.ts, services/adapters/types.ts-> Service, ServiceWithTest, ConnectServiceBody
 * - audit/service.ts (AuditItem)                   -> AuditEntry
 *
 * Dates are ISO 8601 strings. Ids are UUIDv7 strings (time ordered, used as keyset cursor).
 */

// ---------------------------------------------------------------- common

export type Uuid = string;
export type IsoDate = string;

/** Keyset page. There is no total count in the API. */
export interface Page<T> {
  items: T[];
  nextCursor: Uuid | null;
}

export interface PageQuery {
  limit?: number;
  cursor?: Uuid;
}

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 25;

export type BackendErrorCode =
  | "validation_failed"
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "idempotency_conflict"
  | "rate_limited"
  | "invalid_signature"
  | "review_required"
  | "service_unavailable"
  | "internal_error";

export interface ErrorDetail {
  /** Dotted path with its location prefix, e.g. "body.title" or "header.idempotency-key". */
  path: string;
  issue: string;
}

export interface ApiErrorBody {
  error: {
    code: BackendErrorCode;
    message: string;
    details?: ErrorDetail[];
    requestId?: string;
  };
}

/** Every surface the backend records. */
export type Surface = "api" | "zed" | "mcp" | "agent" | "worker" | "system";
/** Surfaces a client may declare in X-Intelligence-Surface. There is no "web" value. */
export type ClientSurface = "api" | "zed" | "agent";

/** Origin of issues and reviews. The web client is recorded as "api". */
export type Origin = "api" | "zed" | "mcp" | "agent";
export type RunOrigin = Origin | "webhook";

// ---------------------------------------------------------------- auth

export interface AuthStartResponse {
  authorizationUrl: string;
  state: string;
}

export interface AuthStartBody {
  /** base64url(sha256(verifier)), 43 characters (RFC 7636) */
  codeChallenge: string;
  codeChallengeMethod: "S256";
}

export interface AuthExchangeBody {
  code: string;
  state: string;
  codeVerifier: string;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
  tokenType: "Bearer";
}

export interface RefreshBody {
  refreshToken: string;
}

export interface LogoutResponse {
  revoked: true;
}

export type Role = "owner" | "developer" | "reviewer" | "viewer";
/** Roles that can be granted through member endpoints (owner is never granted). */
export type MemberRole = Exclude<Role, "owner">;

export type Permission =
  | "org:read"
  | "org:manage"
  | "project:create"
  | "project:read"
  | "project:manage"
  | "repo:manage"
  | "issue:read"
  | "issue:write"
  | "workflow:read"
  | "workflow:run"
  | "review:request"
  | "review:decide"
  | "services:read"
  | "services:manage"
  | "audit:read"
  | "mcp:manage";

// ---------------------------------------------------------------- users

export interface Me {
  id: Uuid;
  githubLogin: string;
  email: string | null;
  name: string | null;
  createdAt: IsoDate;
}

export interface PublicUser {
  id: Uuid;
  githubLogin: string;
}

// ---------------------------------------------------------------- organizations

export interface Org {
  id: Uuid;
  name: string;
  slug: string;
  ownerUserId: Uuid;
  plan: string;
  createdAt: IsoDate;
}

/** Item of GET /v1/orgs: the organization plus the caller's org role. */
export interface OrgWithRole extends Org {
  role: Role;
}

export interface CreateOrgBody {
  name: string;
  /** 3..48, /^[a-z0-9]+(-[a-z0-9]+)*$/ */
  slug: string;
}

/** Exactly one of githubLogin or email. */
export type AddMemberBody =
  | { githubLogin: string; email?: never; role: MemberRole }
  | { email: string; githubLogin?: never; role: MemberRole };

/** `id` is the user id (also the keyset cursor). */
export interface Member {
  id: Uuid;
  githubLogin: string;
  role: Role;
  createdAt: IsoDate;
}

// ---------------------------------------------------------------- projects

export interface Project {
  id: Uuid;
  organizationId: Uuid;
  name: string;
  description: string;
  createdByUserId: Uuid | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface CreateProjectBody {
  /** trimmed, 1..120 */
  name: string;
  /** max 2000, defaults to "" */
  description?: string;
}

export interface AddProjectMemberBody {
  userId: Uuid;
  role: MemberRole;
}

export interface ProjectMember {
  projectId: Uuid;
  userId: Uuid;
  role: MemberRole;
  createdAt: IsoDate;
}

// ---------------------------------------------------------------- repos

export interface Repo {
  id: Uuid;
  projectId: Uuid;
  provider: "github";
  owner: string;
  name: string;
  providerRepoId: number;
  installationId: number;
  defaultBranch: string;
  createdAt: IsoDate;
}

export interface ConnectRepoBody {
  /** 1..39, /^[A-Za-z0-9-]+$/ */
  owner: string;
  /** 1..100, /^[A-Za-z0-9._-]+$/ */
  name: string;
  /** positive integer */
  installationId: number;
}

// ---------------------------------------------------------------- issues

export const ISSUE_STATUSES = ["open", "in_review", "ready", "closed"] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export type IssueSyncStatus = "not_linked" | "pending" | "synced" | "failed";

export interface Issue {
  id: Uuid;
  organizationId: Uuid;
  projectId: Uuid;
  repoId: Uuid | null;
  title: string;
  body: string;
  status: IssueStatus;
  assigneeUserId: Uuid | null;
  createdByUserId: Uuid;
  origin: Origin;
  providerIssueNumber: number | null;
  syncStatus: IssueSyncStatus;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface CreateIssueBody {
  /** trimmed, 1..256 */
  title: string;
  /** max 65536, defaults to "" */
  body?: string;
  repoId?: Uuid;
  assigneeUserId?: Uuid;
}

/** Only `status` is filterable server side. Repo/assignee filters are client side. */
export interface ListIssuesQuery extends PageQuery {
  status?: IssueStatus;
}

// ---------------------------------------------------------------- reviews

export type ReviewDecision = "pending" | "approved" | "changes_requested";

export interface Review {
  id: Uuid;
  organizationId: Uuid;
  projectId: Uuid;
  issueId: Uuid;
  requestedByUserId: Uuid;
  reviewerUserId: Uuid | null;
  decision: ReviewDecision;
  comment: string;
  origin: Origin;
  createdAt: IsoDate;
  decidedAt: IsoDate | null;
}

export interface RequestReviewBody {
  reviewerUserId?: Uuid;
  /** max 4000 */
  comment?: string;
}

export interface DecideReviewBody {
  decision: Exclude<ReviewDecision, "pending">;
  /** max 4000 */
  comment?: string;
}

// ---------------------------------------------------------------- workflows

export interface Workflow {
  id: Uuid;
  organizationId: Uuid;
  projectId: Uuid;
  repoId: Uuid;
  providerWorkflowId: number;
  name: string;
  path: string;
  state: string;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** Response of POST .../repos/:repoId/workflows/sync (not paginated). */
export interface WorkflowList {
  items: Workflow[];
}

export interface ListWorkflowsQuery extends PageQuery {
  repoId?: Uuid;
}

export type RunStatus = "requested" | "queued" | "in_progress" | "completed";

export interface WorkflowRun {
  id: Uuid;
  organizationId: Uuid;
  workflowId: Uuid;
  providerRunId: number | null;
  status: RunStatus;
  /** Free string from GitHub (success, failure, cancelled...). */
  conclusion: string | null;
  startedAt: IsoDate | null;
  completedAt: IsoDate | null;
  durationMs: number | null;
  triggeredByUserId: Uuid | null;
  origin: RunOrigin;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface RunWorkflowBody {
  /** 1..255, /^[A-Za-z0-9._\/-]+$/ */
  ref?: string;
}

// ---------------------------------------------------------------- services

export const SERVICE_KINDS = ["github", "email", "storage", "observability", "slack", "discord", "stripe"] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];
export type ServiceStatus = "pending" | "active" | "failing" | "inactive";
export type ServiceHealthStatus = "unknown" | "healthy" | "unhealthy";

/** Public view of a service. Never includes the credential. */
export interface Service {
  id: Uuid;
  organizationId: Uuid;
  projectId: Uuid;
  kind: ServiceKind;
  status: ServiceStatus;
  scopes: string[];
  health: { status: ServiceHealthStatus; lastCheckedAt: IsoDate | null };
  connectedByUserId: Uuid | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  disconnectedAt: IsoDate | null;
}

export interface ServiceWithTest extends Service {
  test: { ok: boolean; reason: string | null };
}

export interface ListServicesQuery extends PageQuery {
  projectId?: Uuid;
}

export interface ConnectServiceBody {
  projectId: Uuid;
  kind: ServiceKind;
  /** 1..20 items, each 1..64 chars */
  scopes: string[];
  /** Adapter specific. Sent once, never kept in client state. */
  credential: Record<string, unknown>;
}

export interface ServiceScopesBody {
  scopes: string[];
}

// ---------------------------------------------------------------- audit

export type AuditMetadataValue = string | number | boolean | null;

export interface AuditEntry {
  id: Uuid;
  organizationId: Uuid | null;
  projectId: Uuid | null;
  actorKind: "user" | "mcp" | "system";
  actorUserId: Uuid | null;
  mcpTokenId: Uuid | null;
  /** Free string in the schema; values come from Surface. */
  surface: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, AuditMetadataValue>;
  requestId: string | null;
  createdAt: IsoDate;
}
