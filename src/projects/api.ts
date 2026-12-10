import {
  activeOrgId,
  apiRequest,
  getQueryData,
  invalidate,
  setQueryData,
  useMutation,
  usePaginated,
  useQuery,
  type ConnectRepoBody,
  type CreateProjectBody,
  type Issue,
  type Page,
  type Project,
  type Repo,
  type Review,
  type Workflow,
  type WorkflowRun,
} from "@/core";

/**
 * Data layer of the projects domain. The only module in src/projects that
 * talks to core. Cache keys start with `org:<orgId>:projects` so an org
 * change (clearCache) or `invalidate("org:<id>:projects")` covers all of them.
 *
 * Contract: ../backend/src/{projects,repos,issues,workflows,reviews}/router.ts.
 * Every list is keyset paginated `{ items, nextCursor }`, newest first (id desc).
 */

export const PROJECTS_PAGE_SIZE = 25;
/** Repos per page. A project rarely has more; "cargar más" covers the rest. */
export const REPOS_PAGE_SIZE = 100;
/** Open issues read for the overview (one page, the API has no total). */
export const SUMMARY_ISSUES_LIMIT = 100;
/**
 * The API has no project-level list of runs or reviews: runs live under each
 * workflow and reviews under each issue. The overview reads the latest run of
 * the N most recent workflows and the latest review of the N most recent
 * issues in review. N is kept small on purpose.
 */
export const SUMMARY_FANOUT = 10;

const enc = encodeURIComponent;

export const keys = {
  projects: (orgId: string) => `org:${orgId}:projects`,
  project: (orgId: string, id: string) => `org:${orgId}:projects:${id}`,
  repos: (orgId: string, id: string) => `org:${orgId}:projects:${id}:repos`,
  openIssues: (orgId: string, id: string) => `org:${orgId}:projects:${id}:summary:issues`,
  workflows: (orgId: string, id: string) => `org:${orgId}:projects:${id}:summary:workflows`,
  reviews: (orgId: string, id: string) => `org:${orgId}:projects:${id}:summary:reviews`,
};

const projectsPath = (orgId: string) => `/orgs/${enc(orgId)}/projects`;
const projectPath = (orgId: string, id: string) => `${projectsPath(orgId)}/${enc(id)}`;

// ---------------------------------------------------------------- projects

/** Projects of the active org, paginated with "cargar más". */
export function useProjects() {
  const orgId = activeOrgId.value;
  return usePaginated<Project>(orgId ? keys.projects(orgId) : null, (cursor, signal) =>
    apiRequest<Page<Project>>("GET", projectsPath(orgId as string), {
      query: { limit: PROJECTS_PAGE_SIZE, cursor },
      signal,
    }),
  );
}

export function useProject(id: string) {
  const orgId = activeOrgId.value;
  return useQuery<Project>(orgId && id ? keys.project(orgId, id) : null, (signal) =>
    apiRequest<Project>("GET", projectPath(orgId as string, id), { signal }),
  );
}

/** Inserts `item` first in a cached keyset list (lists are newest first). No-op when the list is not cached. */
function prependToPage<T extends { id: string }>(key: string, item: T): void {
  if (!getQueryData<Page<T>>(key)) return;
  setQueryData<Page<T>>(key, (prev) => ({
    items: [item, ...(prev?.items ?? []).filter((x) => x.id !== item.id)],
    nextCursor: prev?.nextCursor ?? null,
  }));
}

/** POST /orgs/:orgId/projects. The new project appears first in the list without a refetch. */
export function useCreateProject() {
  return useMutation<CreateProjectBody, Project>(
    (body, ctx) => {
      const orgId = activeOrgId.peek();
      if (!orgId) return Promise.reject(new Error("no active org"));
      return apiRequest<Project>("POST", projectsPath(orgId), { body, idempotencyKey: ctx.idempotencyKey });
    },
    {
      onSuccess: (project) => {
        const orgId = project.organizationId;
        prependToPage(keys.projects(orgId), project);
        setQueryData(keys.project(orgId, project.id), project);
      },
    },
  );
}

// ---------------------------------------------------------------- repos

export function useProjectRepos(id: string) {
  const orgId = activeOrgId.value;
  return usePaginated<Repo>(orgId && id ? keys.repos(orgId, id) : null, (cursor, signal) =>
    apiRequest<Page<Repo>>("GET", `${projectPath(orgId as string, id)}/repos`, {
      query: { limit: REPOS_PAGE_SIZE, cursor },
      signal,
    }),
  );
}

/** POST /orgs/:orgId/projects/:id/repos. The repo appears in the repos panel without a refetch. */
export function useConnectRepo(id: string) {
  return useMutation<ConnectRepoBody, Repo>(
    (body, ctx) => {
      const orgId = activeOrgId.peek();
      if (!orgId) return Promise.reject(new Error("no active org"));
      return apiRequest<Repo>("POST", `${projectPath(orgId, id)}/repos`, { body, idempotencyKey: ctx.idempotencyKey });
    },
    {
      onSuccess: (repo) => {
        const orgId = activeOrgId.peek();
        if (!orgId) return;
        const key = keys.repos(orgId, id);
        if (getQueryData<Page<Repo>>(key)) prependToPage(key, repo);
        else invalidate(key);
      },
    },
  );
}

// ---------------------------------------------------------------- overview summaries

export interface OpenIssuesSummary {
  /** Open issues loaded (first page only). */
  loaded: number;
  /** True when the API has more open issues than `loaded`. */
  hasMore: boolean;
  /** Open issues per repo id among the loaded ones. `null` key = no repo. */
  byRepo: Record<string, number>;
}

export function summarizeOpenIssues(page: Page<Issue>): OpenIssuesSummary {
  const byRepo: Record<string, number> = {};
  for (const i of page.items) {
    if (i.repoId) byRepo[i.repoId] = (byRepo[i.repoId] ?? 0) + 1;
  }
  return { loaded: page.items.length, hasMore: page.nextCursor !== null, byRepo };
}

/** First page of open issues: count and per-repo distribution. */
export function useOpenIssuesSummary(id: string) {
  const orgId = activeOrgId.value;
  return useQuery<OpenIssuesSummary>(orgId && id ? keys.openIssues(orgId, id) : null, async (signal) =>
    summarizeOpenIssues(
      await apiRequest<Page<Issue>>("GET", `${projectPath(orgId as string, id)}/issues`, {
        query: { status: "open", limit: SUMMARY_ISSUES_LIMIT },
        signal,
      }),
    ),
  );
}

export interface WorkflowsSummary {
  /** Workflows read (most recent first, at most SUMMARY_FANOUT). */
  checked: number;
  /** Of those, the ones whose latest run is not completed. */
  running: number;
  /** True when the project has more workflows than `checked`. */
  hasMore: boolean;
}

export const isRunActive = (run: WorkflowRun | undefined): boolean => !!run && run.status !== "completed";

/** Latest run of the most recent workflows, to tell what is running now. */
export function useWorkflowsSummary(id: string) {
  const orgId = activeOrgId.value;
  return useQuery<WorkflowsSummary>(orgId && id ? keys.workflows(orgId, id) : null, async (signal) => {
    const base = projectPath(orgId as string, id);
    const page = await apiRequest<Page<Workflow>>("GET", `${base}/workflows`, {
      query: { limit: SUMMARY_FANOUT },
      signal,
    });
    const latest = await Promise.all(
      page.items.map((w) =>
        apiRequest<Page<WorkflowRun>>("GET", `${base}/workflows/${enc(w.id)}/runs`, { query: { limit: 1 }, signal }),
      ),
    );
    return {
      checked: page.items.length,
      running: latest.filter((p) => isRunActive(p.items[0])).length,
      hasMore: page.nextCursor !== null,
    };
  });
}

export interface ReviewsSummary {
  /** Issues in review read (most recent first, at most SUMMARY_FANOUT). */
  inReview: number;
  /** Of those, the ones whose latest review is still pending a decision. */
  awaiting: number;
  /** True when the project has more issues in review than `inReview`. */
  hasMore: boolean;
}

/**
 * Reviews awaiting decision. Requesting a review moves its issue to
 * `in_review` (reviews/service.ts) and an issue has at most one pending
 * review, so the latest review of each in-review issue tells the state.
 */
export function useReviewsSummary(id: string) {
  const orgId = activeOrgId.value;
  return useQuery<ReviewsSummary>(orgId && id ? keys.reviews(orgId, id) : null, async (signal) => {
    const base = projectPath(orgId as string, id);
    const page = await apiRequest<Page<Issue>>("GET", `${base}/issues`, {
      query: { status: "in_review", limit: SUMMARY_FANOUT },
      signal,
    });
    const latest = await Promise.all(
      page.items.map((i) =>
        apiRequest<Page<Review>>("GET", `${base}/issues/${enc(i.id)}/reviews`, { query: { limit: 1 }, signal }),
      ),
    );
    return {
      inReview: page.items.length,
      awaiting: latest.filter((p) => p.items[0]?.decision === "pending").length,
      hasMore: page.nextCursor !== null,
    };
  });
}
