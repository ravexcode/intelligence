import {
  activeOrgId,
  apiRequest,
  getQueryData,
  invalidate,
  setQueryData,
  useMutation,
  usePaginated,
  useQuery,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  type CreateIssueBody,
  type Issue,
  type IssueStatus,
  type Member,
  type Page,
  type Repo,
  type RequestReviewBody,
  type Review,
} from "@/core";

/**
 * Issues data layer. Contract: ../backend/src/issues/{router,schemas}.ts,
 * reviews/router.ts (list per issue), repos/router.ts, organizations/router.ts
 * (members). Every key starts with the org id so an org change wipes it.
 *
 * The server filters issues only by `status`. Repo, assignee and text search
 * are applied on the client over the pages loaded so far.
 */

export const STATUS_ALL = "all";
export type IssueStatusFilter = IssueStatus | typeof STATUS_ALL;

const enc = encodeURIComponent;

function projectPath(orgId: string, projectId: string): string {
  return `/orgs/${enc(orgId)}/projects/${enc(projectId)}`;
}

// ---------------------------------------------------------------- keys

export const issueKeys = {
  /** Prefix of every issue list of a project (all statuses). */
  lists: (orgId: string, projectId: string) => `org:${orgId}:project:${projectId}:issues`,
  list: (orgId: string, projectId: string, status: IssueStatusFilter) =>
    `org:${orgId}:project:${projectId}:issues:${status}`,
  detail: (orgId: string, projectId: string, issueId: string) => `org:${orgId}:project:${projectId}:issue:${issueId}`,
  reviews: (orgId: string, projectId: string, issueId: string) =>
    `org:${orgId}:project:${projectId}:issue-reviews:${issueId}`,
  repos: (orgId: string, projectId: string) => `org:${orgId}:project:${projectId}:repos:first`,
  members: (orgId: string) => `org:${orgId}:members:first`,
};

// ---------------------------------------------------------------- client-side filters

export interface IssueFilters {
  status: IssueStatusFilter;
  /** Repo id, "none" (no repo) or "" (any). */
  repo: string;
  /** User id, "none" (unassigned) or "" (any). */
  assignee: string;
  q: string;
}

export const NONE = "none";

/** Applies the filters the server does not support. Pure, for tests and views. */
export function filterIssues(items: readonly Issue[], f: Pick<IssueFilters, "repo" | "assignee" | "q">): Issue[] {
  const q = f.q.trim().toLocaleLowerCase("es");
  return items.filter((i) => {
    if (f.repo === NONE ? i.repoId !== null : f.repo && i.repoId !== f.repo) return false;
    if (f.assignee === NONE ? i.assigneeUserId !== null : f.assignee && i.assigneeUserId !== f.assignee) return false;
    if (q && !i.title.toLocaleLowerCase("es").includes(q) && !i.id.toLowerCase().startsWith(q)) return false;
    return true;
  });
}

// ---------------------------------------------------------------- reads

export function useIssues(projectId: string, status: IssueStatusFilter) {
  const orgId = activeOrgId.value;
  const key = orgId ? issueKeys.list(orgId, projectId, status) : null;
  return usePaginated<Issue>(key, (cursor, signal) =>
    apiRequest<Page<Issue>>("GET", `${projectPath(orgId ?? "", projectId)}/issues`, {
      query: { limit: DEFAULT_PAGE_SIZE, cursor, status: status === STATUS_ALL ? undefined : status },
      signal,
    }),
  );
}

export function useIssue(projectId: string, issueId: string) {
  const orgId = activeOrgId.value;
  const key = orgId ? issueKeys.detail(orgId, projectId, issueId) : null;
  return useQuery<Issue>(key, (signal) =>
    apiRequest<Issue>("GET", `${projectPath(orgId ?? "", projectId)}/issues/${enc(issueId)}`, { signal }),
  );
}

/** Reviews requested for one issue (first page, up to 100). */
export function useIssueReviews(projectId: string, issueId: string) {
  const orgId = activeOrgId.value;
  const key = orgId ? issueKeys.reviews(orgId, projectId, issueId) : null;
  return useQuery<Page<Review>>(key, (signal) =>
    apiRequest<Page<Review>>("GET", `${projectPath(orgId ?? "", projectId)}/issues/${enc(issueId)}/reviews`, {
      query: { limit: MAX_PAGE_SIZE },
      signal,
    }),
  );
}

/** Repos of the project (first page, up to 100) for filters, the create form and labels. */
export function useProjectRepos(projectId: string) {
  const orgId = activeOrgId.value;
  const key = orgId ? issueKeys.repos(orgId, projectId) : null;
  return useQuery<Page<Repo>>(key, (signal) =>
    apiRequest<Page<Repo>>("GET", `${projectPath(orgId ?? "", projectId)}/repos`, {
      query: { limit: MAX_PAGE_SIZE },
      signal,
    }),
  );
}

/**
 * Org members (first page, up to 100) to show logins instead of user ids and to
 * pick an assignee. The API has no project-scoped member list with logins.
 */
export function useOrgMembers() {
  const orgId = activeOrgId.value;
  const key = orgId ? issueKeys.members(orgId) : null;
  return useQuery<Page<Member>>(key, (signal) =>
    apiRequest<Page<Member>>("GET", `/orgs/${enc(orgId ?? "")}/members`, { query: { limit: MAX_PAGE_SIZE }, signal }),
  );
}

// ---------------------------------------------------------------- cache helpers

function prependIfCached(key: string, issue: Issue): void {
  if (!getQueryData<Page<Issue>>(key)) return; // never fabricate a page: it would look complete
  setQueryData<Page<Issue>>(key, (prev) => {
    const items = (prev?.items ?? []).filter((i) => i.id !== issue.id);
    return { items: [issue, ...items], nextCursor: prev?.nextCursor ?? null };
  });
}

/** The project overview (src/projects) counts open issues and pending reviews. */
function invalidateOverview(orgId: string, projectId: string): void {
  invalidate(`org:${orgId}:projects:${projectId}:summary`);
}

/** A created issue is newest (UUIDv7 keyset, newest first): put it on top of the lists it belongs to. */
export function insertCreatedIssue(orgId: string, issue: Issue): void {
  setQueryData(issueKeys.detail(orgId, issue.projectId, issue.id), issue);
  prependIfCached(issueKeys.list(orgId, issue.projectId, STATUS_ALL), issue);
  prependIfCached(issueKeys.list(orgId, issue.projectId, issue.status), issue);
  invalidateOverview(orgId, issue.projectId);
}

/** Status changed: update the detail and refetch lists (membership per status changed). */
export function applyIssueUpdate(orgId: string, issue: Issue): void {
  setQueryData(issueKeys.detail(orgId, issue.projectId, issue.id), issue);
  invalidate(issueKeys.lists(orgId, issue.projectId));
  invalidateOverview(orgId, issue.projectId);
}

/**
 * A review was requested or decided: the issue status may have changed, and so
 * did its reviews, the lists, the review queue (its key lives under `lists`)
 * and the overview.
 */
export function applyReviewChange(orgId: string, review: Review): void {
  const { projectId, issueId } = review;
  invalidate(issueKeys.detail(orgId, projectId, issueId));
  invalidate(issueKeys.reviews(orgId, projectId, issueId));
  invalidate(issueKeys.lists(orgId, projectId));
  invalidateOverview(orgId, projectId);
}

// ---------------------------------------------------------------- mutations

/** POST .../issues with Idempotency-Key (one per user attempt, kept on retry). */
export function useCreateIssue(projectId: string) {
  const orgId = activeOrgId.value;
  return useMutation<CreateIssueBody, Issue>(
    (body, ctx) =>
      apiRequest<Issue>("POST", `${projectPath(orgId ?? "", projectId)}/issues`, {
        body,
        idempotencyKey: ctx.idempotencyKey,
      }),
    {
      onSuccess: (issue) => {
        if (orgId) insertCreatedIssue(orgId, issue);
      },
    },
  );
}

function useIssueTransition(projectId: string, issueId: string, action: "ready" | "close") {
  const orgId = activeOrgId.value;
  return useMutation<void, Issue>(
    // Not a creation: the backend does not read Idempotency-Key on transitions.
    () => apiRequest<Issue>("POST", `${projectPath(orgId ?? "", projectId)}/issues/${enc(issueId)}/${action}`, { body: {} }),
    {
      onSuccess: (issue) => {
        if (orgId) applyIssueUpdate(orgId, issue);
      },
    },
  );
}

/** Merge gate: the API answers `review_required` without an approved review by someone else. */
export function useIssueReady(projectId: string, issueId: string) {
  return useIssueTransition(projectId, issueId, "ready");
}

export function useCloseIssue(projectId: string, issueId: string) {
  return useIssueTransition(projectId, issueId, "close");
}

/** POST .../issues/:issueId/reviews. Moves the issue to `in_review`. One pending review per issue. */
export function useRequestReview(projectId: string, issueId: string) {
  const orgId = activeOrgId.value;
  return useMutation<RequestReviewBody, Review>(
    (body, ctx) =>
      apiRequest<Review>("POST", `${projectPath(orgId ?? "", projectId)}/issues/${enc(issueId)}/reviews`, {
        body,
        idempotencyKey: ctx.idempotencyKey,
      }),
    {
      onSuccess: (review) => {
        if (orgId) applyReviewChange(orgId, review);
      },
    },
  );
}
