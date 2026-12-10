import type {
  BackendErrorCode,
  CreateIssueBody,
  CreateProjectBody,
  DecideReviewBody,
  ErrorDetail,
  Issue,
  IssueStatus,
  Page,
  RequestReviewBody,
  RunWorkflowBody,
  TokenResponse,
} from "@/core/types";
import { ISSUE_STATUSES } from "@/core/types";
import { createMockDb, nextId, type MockDb } from "@/mocks/data";

/**
 * In-memory implementation of the API routes the frontend uses, following the
 * backend routers. Responses use the same shapes and status codes.
 */

export interface MockRequest {
  method: string;
  /** Path after the API base, e.g. "/orgs/<id>/projects". */
  path: string;
  query: URLSearchParams;
  headers: Headers;
  body: unknown;
}

export interface MockState {
  db: MockDb;
  accessTokens: Set<string>;
  refreshTokens: Set<string>;
  idempotency: Map<string, { hash: string; status: number; body: unknown }>;
  tokenSeq: number;
}

export function createMockState(): MockState {
  return { db: createMockDb(), accessTokens: new Set(), refreshTokens: new Set(), idempotency: new Map(), tokenSeq: 0 };
}

const STATUS: Record<BackendErrorCode, number> = {
  validation_failed: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  idempotency_conflict: 409,
  rate_limited: 429,
  invalid_signature: 401,
  review_required: 409,
  service_unavailable: 503,
  internal_error: 500,
};

function json(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "X-Request-Id": `mock-${Date.now().toString(36)}` },
  });
}

function fail(code: BackendErrorCode, details?: ErrorDetail[]): Response {
  return json(STATUS[code], {
    error: { code, message: `mock ${code}`, ...(details ? { details } : {}), requestId: `mock-${code}` },
  });
}

function page<T extends { id: string }>(rows: T[], q: URLSearchParams): Page<T> | Response {
  const limit = Number(q.get("limit") ?? 25);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return fail("validation_failed", [{ path: "query.limit", issue: "Too big or too small" }]);
  }
  const cursor = q.get("cursor");
  const sorted = [...rows].sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  const after = cursor ? sorted.filter((r) => r.id < cursor) : sorted;
  const items = after.slice(0, limit);
  const hasMore = after.length > limit;
  return { items, nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null };
}

function issueTokens(s: MockState): TokenResponse {
  s.tokenSeq += 1;
  const accessToken = `mock-access-${s.tokenSeq}`;
  const refreshToken = `int_rt_mock_${s.tokenSeq}`;
  s.accessTokens.add(accessToken);
  s.refreshTokens.add(refreshToken);
  return { accessToken, refreshToken, expiresIn: 900, tokenType: "Bearer" };
}

function isAuthed(s: MockState, req: MockRequest): boolean {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization") ?? "");
  return !!m?.[1] && s.accessTokens.has(m[1]);
}

function obj(body: unknown): Record<string, unknown> {
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

type Handler = (s: MockState, req: MockRequest, params: string[]) => Response;

interface MockRoute {
  method: string;
  pattern: RegExp;
  public?: boolean;
  handler: Handler;
}

const ID = "([0-9a-f-]{36})";
const re = (p: string) => new RegExp(`^${p.replace(/:id/g, ID)}/?$`);

function project(s: MockState, orgId: string, projectId: string) {
  return s.db.projects.find((p) => p.id === projectId && p.organizationId === orgId) ?? null;
}

const routes: MockRoute[] = [
  // ------------------------------------------------------------ auth
  {
    method: "POST",
    pattern: re("/auth/github/start"),
    public: true,
    handler: () =>
      json(200, { authorizationUrl: `${location.origin}/auth/callback?code=mock&state=mock`, state: "mock" }),
  },
  {
    method: "GET",
    pattern: re("/auth/github/callback"),
    public: true,
    handler: (s, req) => {
      if (!req.query.get("code") || !req.query.get("state")) {
        return fail("validation_failed", [{ path: "query.code", issue: "Required" }]);
      }
      if (req.query.get("state") !== "mock") return fail("unauthenticated");
      return json(200, issueTokens(s));
    },
  },
  {
    method: "POST",
    pattern: re("/auth/refresh"),
    public: true,
    handler: (s, req) => {
      const token = obj(req.body).refreshToken;
      if (typeof token !== "string" || !s.refreshTokens.has(token)) return fail("unauthenticated");
      s.refreshTokens.delete(token);
      return json(200, issueTokens(s));
    },
  },
  {
    method: "POST",
    pattern: re("/auth/logout"),
    handler: (s, req) => {
      const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization") ?? "");
      if (m?.[1]) s.accessTokens.delete(m[1]);
      return json(200, { revoked: true });
    },
  },
  { method: "GET", pattern: re("/me"), handler: (s) => json(200, s.db.me) },

  // ------------------------------------------------------------ orgs
  {
    method: "GET",
    pattern: re("/orgs"),
    handler: (s, req) => {
      const p = page(s.db.orgs, req.query);
      return p instanceof Response ? p : json(200, p);
    },
  },
  {
    method: "POST",
    pattern: re("/orgs"),
    handler: (s, req) => {
      const b = obj(req.body);
      const name = typeof b.name === "string" ? b.name.trim() : "";
      const slug = typeof b.slug === "string" ? b.slug : "";
      const details: ErrorDetail[] = [];
      if (!name || name.length > 120) details.push({ path: "body.name", issue: "Invalid name" });
      if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)) details.push({ path: "body.slug", issue: "Invalid slug" });
      if (details.length) return fail("validation_failed", details);
      if (s.db.orgs.some((o) => o.slug === slug)) return fail("conflict");
      const org = { id: nextId(), name, slug, ownerUserId: s.db.me.id, plan: "free", createdAt: new Date().toISOString() };
      s.db.orgs.push({ ...org, role: "owner" });
      return json(201, org);
    },
  },
  {
    method: "GET",
    pattern: re("/orgs/:id"),
    handler: (s, _req, [orgId]) => {
      const org = s.db.orgs.find((o) => o.id === orgId);
      if (!org) return fail("not_found");
      const { role: _role, ...out } = org;
      return json(200, out);
    },
  },
  {
    method: "GET",
    pattern: re("/orgs/:id/members"),
    handler: (s, req, [orgId]) => {
      if (!s.db.orgs.some((o) => o.id === orgId)) return fail("not_found");
      const p = page(s.db.members, req.query);
      return p instanceof Response ? p : json(200, p);
    },
  },

  // ------------------------------------------------------------ projects
  {
    method: "GET",
    pattern: re("/orgs/:id/projects"),
    handler: (s, req, [orgId]) => {
      const p = page(
        s.db.projects.filter((x) => x.organizationId === orgId),
        req.query,
      );
      return p instanceof Response ? p : json(200, p);
    },
  },
  {
    method: "POST",
    pattern: re("/orgs/:id/projects"),
    handler: (s, req, [orgId]) => {
      const b = obj(req.body) as Partial<CreateProjectBody>;
      const name = typeof b.name === "string" ? b.name.trim() : "";
      if (!name || name.length > 120) return fail("validation_failed", [{ path: "body.name", issue: "Invalid name" }]);
      const now = new Date().toISOString();
      const created = {
        id: nextId(),
        organizationId: orgId as string,
        name,
        description: typeof b.description === "string" ? b.description : "",
        createdByUserId: s.db.me.id,
        createdAt: now,
        updatedAt: now,
      };
      s.db.projects.push(created);
      return json(201, created);
    },
  },
  {
    method: "GET",
    pattern: re("/orgs/:id/projects/:id"),
    handler: (s, _req, [orgId, projectId]) => {
      const p = project(s, orgId as string, projectId as string);
      return p ? json(200, p) : fail("not_found");
    },
  },
  {
    method: "GET",
    pattern: re("/orgs/:id/projects/:id/repos"),
    handler: (s, req, [orgId, projectId]) => {
      if (!project(s, orgId as string, projectId as string)) return fail("not_found");
      const p = page(
        s.db.repos.filter((r) => r.projectId === projectId),
        req.query,
      );
      return p instanceof Response ? p : json(200, p);
    },
  },

  {
    method: "POST",
    pattern: re("/orgs/:id/projects/:id/repos"),
    handler: (s, req, [orgId, projectId]) => {
      if (!project(s, orgId as string, projectId as string)) return fail("not_found");
      const b = obj(req.body);
      const owner = typeof b.owner === "string" ? b.owner : "";
      const name = typeof b.name === "string" ? b.name : "";
      const installationId = b.installationId;
      const details: ErrorDetail[] = [];
      if (!/^[A-Za-z0-9-]{1,39}$/.test(owner)) details.push({ path: "body.owner", issue: "Invalid owner" });
      if (!/^[A-Za-z0-9._-]{1,100}$/.test(name)) details.push({ path: "body.name", issue: "Invalid name" });
      if (typeof installationId !== "number" || !Number.isInteger(installationId) || installationId <= 0) {
        details.push({ path: "body.installationId", issue: "Expected positive integer" });
      }
      if (details.length) return fail("validation_failed", details);
      if (s.db.repos.some((r) => r.projectId === projectId && r.owner === owner && r.name === name)) return fail("conflict");
      const repo = {
        id: nextId(),
        projectId: projectId as string,
        provider: "github" as const,
        owner,
        name,
        providerRepoId: 900000 + s.db.repos.length,
        installationId: installationId as number,
        defaultBranch: "main",
        createdAt: new Date().toISOString(),
      };
      s.db.repos.push(repo);
      return json(201, repo);
    },
  },

  // ------------------------------------------------------------ issues
  {
    method: "GET",
    pattern: re("/orgs/:id/projects/:id/issues"),
    handler: (s, req, [orgId, projectId]) => {
      if (!project(s, orgId as string, projectId as string)) return fail("not_found");
      const status = req.query.get("status");
      if (status && !(ISSUE_STATUSES as readonly string[]).includes(status)) {
        return fail("validation_failed", [{ path: "query.status", issue: "Invalid option" }]);
      }
      const rows = s.db.issues.filter((i) => i.projectId === projectId && (!status || i.status === status));
      const p = page(rows, req.query);
      return p instanceof Response ? p : json(200, p);
    },
  },
  {
    method: "POST",
    pattern: re("/orgs/:id/projects/:id/issues"),
    handler: (s, req, [orgId, projectId]) => {
      if (!project(s, orgId as string, projectId as string)) return fail("not_found");
      const b = obj(req.body) as Partial<CreateIssueBody>;
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const details: ErrorDetail[] = [];
      if (!title || title.length > 256) details.push({ path: "body.title", issue: "Too small or too big" });
      if (b.body !== undefined && (typeof b.body !== "string" || b.body.length > 65536)) {
        details.push({ path: "body.body", issue: "Too big" });
      }
      if (b.repoId !== undefined && !s.db.repos.some((r) => r.id === b.repoId && r.projectId === projectId)) {
        details.push({ path: "body.repoId", issue: "Unknown repo" });
      }
      if (details.length) return fail("validation_failed", details);

      const key = req.headers.get("Idempotency-Key");
      const hash = JSON.stringify(b);
      const scope = `${orgId}:issue:${key}`;
      if (key) {
        const prev = s.idempotency.get(scope);
        if (prev) return prev.hash === hash ? json(prev.status, prev.body) : fail("idempotency_conflict");
      }
      const now = new Date().toISOString();
      const surface = req.headers.get("X-Intelligence-Surface");
      const issue: Issue = {
        id: nextId(),
        organizationId: orgId as string,
        projectId: projectId as string,
        repoId: b.repoId ?? null,
        title,
        body: typeof b.body === "string" ? b.body : "",
        status: "open",
        assigneeUserId: b.assigneeUserId ?? null,
        createdByUserId: s.db.me.id,
        origin: surface === "zed" || surface === "agent" ? surface : "api",
        providerIssueNumber: null,
        syncStatus: b.repoId ? "pending" : "not_linked",
        createdAt: now,
        updatedAt: now,
      };
      s.db.issues.push(issue);
      if (key) s.idempotency.set(scope, { hash, status: 201, body: issue });
      return json(201, issue);
    },
  },
  {
    method: "GET",
    pattern: re("/orgs/:id/projects/:id/issues/:id"),
    handler: (s, _req, [, projectId, issueId]) => {
      const i = s.db.issues.find((x) => x.id === issueId && x.projectId === projectId);
      return i ? json(200, i) : fail("not_found");
    },
  },
  ...(["ready", "close"] as const).map(
    (action): MockRoute => ({
      method: "POST",
      pattern: re(`/orgs/:id/projects/:id/issues/:id/${action}`),
      handler: (s, _req, [, projectId, issueId]) => {
        const i = s.db.issues.find((x) => x.id === issueId && x.projectId === projectId);
        if (!i) return fail("not_found");
        const next: IssueStatus = action === "ready" ? "ready" : "closed";
        if (i.status === "closed") return fail("conflict");
        // Merge gate, as in the backend: ready needs an approved review.
        if (action === "ready" && !s.db.reviews.some((r) => r.issueId === i.id && r.decision === "approved")) {
          return fail("review_required");
        }
        i.status = next;
        i.updatedAt = new Date().toISOString();
        return json(200, i);
      },
    }),
  ),

  // ------------------------------------------------------------ reviews
  {
    method: "GET",
    pattern: re("/orgs/:id/projects/:id/issues/:id/reviews"),
    handler: (s, req, [, , issueId]) => {
      const p = page(
        s.db.reviews.filter((r) => r.issueId === issueId),
        req.query,
      );
      return p instanceof Response ? p : json(200, p);
    },
  },
  {
    method: "POST",
    pattern: re("/orgs/:id/projects/:id/issues/:id/reviews"),
    handler: (s, req, [orgId, projectId, issueId]) => {
      const issue = s.db.issues.find((x) => x.id === issueId && x.projectId === projectId);
      if (!issue) return fail("not_found");
      const b = obj(req.body) as Partial<RequestReviewBody>;
      const review = {
        id: nextId(),
        organizationId: orgId as string,
        projectId: projectId as string,
        issueId: issueId as string,
        requestedByUserId: s.db.me.id,
        reviewerUserId: b.reviewerUserId ?? null,
        decision: "pending" as const,
        comment: b.comment ?? "",
        origin: "api" as const,
        createdAt: new Date().toISOString(),
        decidedAt: null,
      };
      s.db.reviews.push(review);
      issue.status = "in_review";
      return json(201, review);
    },
  },
  {
    method: "POST",
    pattern: re("/orgs/:id/projects/:id/reviews/:id/decision"),
    handler: (s, req, [, projectId, reviewId]) => {
      const r = s.db.reviews.find((x) => x.id === reviewId && x.projectId === projectId);
      if (!r) return fail("not_found");
      const b = obj(req.body) as Partial<DecideReviewBody>;
      if (b.decision !== "approved" && b.decision !== "changes_requested") {
        return fail("validation_failed", [{ path: "body.decision", issue: "Invalid option" }]);
      }
      if (r.decision !== "pending") return fail("conflict");
      r.decision = b.decision;
      r.comment = b.comment ?? r.comment;
      r.decidedAt = new Date().toISOString();
      r.reviewerUserId = r.reviewerUserId ?? s.db.me.id;
      const issue = s.db.issues.find((i) => i.id === r.issueId);
      if (issue) issue.status = b.decision === "approved" ? "ready" : "open";
      return json(200, r);
    },
  },

  // ------------------------------------------------------------ workflows
  {
    method: "GET",
    pattern: re("/orgs/:id/projects/:id/workflows"),
    handler: (s, req, [, projectId]) => {
      const repoId = req.query.get("repoId");
      const p = page(
        s.db.workflows.filter((w) => w.projectId === projectId && (!repoId || w.repoId === repoId)),
        req.query,
      );
      return p instanceof Response ? p : json(200, p);
    },
  },
  {
    method: "GET",
    pattern: re("/orgs/:id/projects/:id/workflows/:id"),
    handler: (s, _req, [, projectId, workflowId]) => {
      const w = s.db.workflows.find((x) => x.id === workflowId && x.projectId === projectId);
      return w ? json(200, w) : fail("not_found");
    },
  },
  {
    method: "GET",
    pattern: re("/orgs/:id/projects/:id/workflows/:id/runs"),
    handler: (s, req, [, , workflowId]) => {
      const p = page(
        s.db.runs.filter((r) => r.workflowId === workflowId),
        req.query,
      );
      return p instanceof Response ? p : json(200, p);
    },
  },
  {
    method: "POST",
    pattern: re("/orgs/:id/projects/:id/workflows/:id/runs"),
    handler: (s, req, [orgId, projectId, workflowId]) => {
      if (!s.db.workflows.some((w) => w.id === workflowId && w.projectId === projectId)) return fail("not_found");
      const b = obj(req.body) as Partial<RunWorkflowBody>;
      if (b.ref !== undefined && (typeof b.ref !== "string" || !/^[A-Za-z0-9._/-]{1,255}$/.test(b.ref))) {
        return fail("validation_failed", [{ path: "body.ref", issue: "Invalid" }]);
      }
      const now = new Date().toISOString();
      const run = {
        id: nextId(),
        organizationId: orgId as string,
        workflowId: workflowId as string,
        providerRunId: null,
        status: "requested" as const,
        conclusion: null,
        startedAt: null,
        completedAt: null,
        durationMs: null,
        triggeredByUserId: s.db.me.id,
        origin: "api" as const,
        createdAt: now,
        updatedAt: now,
      };
      s.db.runs.push(run);
      return json(202, run);
    },
  },

  // ------------------------------------------------------------ services
  {
    method: "GET",
    pattern: re("/orgs/:id/services"),
    handler: (s, req, [orgId]) => {
      const projectId = req.query.get("projectId");
      const p = page(
        s.db.services.filter((x) => x.organizationId === orgId && (!projectId || x.projectId === projectId)),
        req.query,
      );
      return p instanceof Response ? p : json(200, p);
    },
  },
  {
    method: "GET",
    pattern: re("/orgs/:id/services/:id"),
    handler: (s, _req, [orgId, serviceId]) => {
      const x = s.db.services.find((v) => v.id === serviceId && v.organizationId === orgId);
      return x ? json(200, x) : fail("not_found");
    },
  },

  // ------------------------------------------------------------ audit
  {
    method: "GET",
    pattern: re("/orgs/:id/audit"),
    handler: (s, req, [orgId]) => {
      const p = page(
        s.db.audit.filter((a) => a.organizationId === orgId),
        req.query,
      );
      return p instanceof Response ? p : json(200, p);
    },
  },
];

export function handleMockRequest(s: MockState, req: MockRequest): Response {
  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = r.pattern.exec(req.path);
    if (!m) continue;
    if (!r.public && !isAuthed(s, req)) return fail("unauthenticated");
    return r.handler(s, req, m.slice(1));
  }
  return fail("not_found");
}
