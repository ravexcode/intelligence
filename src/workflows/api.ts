import {
  activeOrgId,
  apiRequest,
  ApiError,
  getQueryData,
  invalidate,
  setQueryData,
  useMutation,
  usePaginated,
  useQuery,
  DEFAULT_PAGE_SIZE,
  type Page,
  type RunWorkflowBody,
  type Workflow,
  type WorkflowList,
  type WorkflowRun,
} from "@/core";
import { cursorAt } from "@/shared";

/**
 * Workflows data layer. Contract: ../backend/src/workflows/{router,schemas}.ts.
 * Runs are listed per workflow. There is no endpoint for one run, no run
 * steps and no link between a run and an issue or commit.
 */

const enc = encodeURIComponent;
const projectPath = (orgId: string, projectId: string) => `/orgs/${enc(orgId)}/projects/${enc(projectId)}`;

/** Workflows searched for a run when the URL does not say which one it belongs to. */
export const RUN_SEARCH_LIMIT = 25;

export const workflowKeys = {
  all: (orgId: string, projectId: string) => `org:${orgId}:project:${projectId}:workflows`,
  list: (orgId: string, projectId: string, repoId: string) => `org:${orgId}:project:${projectId}:workflows:list:${repoId || "all"}`,
  detail: (orgId: string, projectId: string, id: string) => `org:${orgId}:project:${projectId}:workflows:detail:${id}`,
  /** Prefix of everything read from the runs of one workflow. */
  runs: (orgId: string, projectId: string, id: string) => `org:${orgId}:project:${projectId}:workflows:runs:${id}`,
  run: (orgId: string, projectId: string, runId: string) => `org:${orgId}:project:${projectId}:workflows:run:${runId}`,
};

export function useWorkflows(projectId: string, repoId: string) {
  const orgId = activeOrgId.value;
  return usePaginated<Workflow>(orgId ? workflowKeys.list(orgId, projectId, repoId) : null, (cursor, signal) =>
    apiRequest<Page<Workflow>>("GET", `${projectPath(orgId ?? "", projectId)}/workflows`, {
      query: { limit: DEFAULT_PAGE_SIZE, cursor, repoId: repoId || undefined },
      signal,
    }),
  );
}

export function useWorkflow(projectId: string, workflowId: string | null) {
  const orgId = activeOrgId.value;
  return useQuery<Workflow>(orgId && workflowId ? workflowKeys.detail(orgId, projectId, workflowId) : null, (signal) =>
    apiRequest<Workflow>("GET", `${projectPath(orgId ?? "", projectId)}/workflows/${enc(workflowId ?? "")}`, { signal }),
  );
}

function fetchRuns(orgId: string, projectId: string, workflowId: string, query: { limit: number; cursor?: string | null }, signal: AbortSignal) {
  return apiRequest<Page<WorkflowRun>>("GET", `${projectPath(orgId, projectId)}/workflows/${enc(workflowId)}/runs`, { query, signal });
}

export function useRuns(projectId: string, workflowId: string) {
  const orgId = activeOrgId.value;
  return usePaginated<WorkflowRun>(orgId ? workflowKeys.runs(orgId, projectId, workflowId) : null, (cursor, signal) =>
    fetchRuns(orgId ?? "", projectId, workflowId, { limit: DEFAULT_PAGE_SIZE, cursor }, signal),
  );
}

/** Most recent run of a workflow, or null when it never ran. */
export function useLatestRun(projectId: string, workflowId: string) {
  const orgId = activeOrgId.value;
  return useQuery<WorkflowRun | null>(orgId ? `${workflowKeys.runs(orgId, projectId, workflowId)}:latest` : null, async (signal) => {
    const page = await fetchRuns(orgId ?? "", projectId, workflowId, { limit: 1 }, signal);
    return page.items[0] ?? null;
  });
}

const notFound = () => new ApiError({ status: 404, code: "not_found" });

async function findRun(orgId: string, projectId: string, runId: string, workflowId: string | null, signal: AbortSignal): Promise<WorkflowRun> {
  const cursor = cursorAt(runId);
  if (!cursor) throw notFound();
  const ids = workflowId
    ? [workflowId]
    : (
        await apiRequest<Page<Workflow>>("GET", `${projectPath(orgId, projectId)}/workflows`, { query: { limit: RUN_SEARCH_LIMIT }, signal })
      ).items.map((w) => w.id);
  const pages = await Promise.all(ids.map((id) => fetchRuns(orgId, projectId, id, { limit: 1, cursor }, signal)));
  const run = pages.map((p) => p.items[0]).find((r) => r?.id === runId);
  if (!run) throw notFound();
  return run;
}

/** One run. With `workflowId` it takes one request; without it, the most recent workflows are searched. */
export function useRun(projectId: string, runId: string, workflowId: string | null) {
  const orgId = activeOrgId.value;
  return useQuery<WorkflowRun>(orgId ? workflowKeys.run(orgId, projectId, runId) : null, (signal) =>
    findRun(orgId ?? "", projectId, runId, workflowId, signal),
  );
}

/** Imports the workflows of a repo from GitHub. Requires `repo:manage`. */
export function useSyncWorkflows(projectId: string) {
  const orgId = activeOrgId.value;
  return useMutation<string, WorkflowList>(
    (repoId, ctx) =>
      apiRequest<WorkflowList>("POST", `${projectPath(orgId ?? "", projectId)}/repos/${enc(repoId)}/workflows/sync`, {
        body: {},
        idempotencyKey: ctx.idempotencyKey,
      }),
    { invalidates: orgId ? [workflowKeys.all(orgId, projectId), `org:${orgId}:projects:${projectId}:summary`] : [] },
  );
}

/** Requests a run (202). GitHub starts it later, so it appears as "Solicitado". */
export function useRunWorkflow(projectId: string, workflowId: string) {
  const orgId = activeOrgId.value;
  return useMutation<RunWorkflowBody, WorkflowRun>(
    (body, ctx) =>
      apiRequest<WorkflowRun>("POST", `${projectPath(orgId ?? "", projectId)}/workflows/${enc(workflowId)}/runs`, {
        body,
        idempotencyKey: ctx.idempotencyKey,
      }),
    {
      onSuccess: (run) => {
        if (!orgId) return;
        const key = workflowKeys.runs(orgId, projectId, workflowId);
        if (getQueryData<Page<WorkflowRun>>(key)) {
          setQueryData<Page<WorkflowRun>>(key, (prev) => ({
            items: [run, ...(prev?.items ?? []).filter((r) => r.id !== run.id)],
            nextCursor: prev?.nextCursor ?? null,
          }));
        }
        setQueryData(`${key}:latest`, run);
        invalidate(`org:${orgId}:projects:${projectId}:summary`);
      },
    },
  );
}

const REF_RE = /^[A-Za-z0-9._/-]+$/;

/** Mirrors RunWorkflowBody. Empty means the default branch. */
export function validateRef(ref: string): string | undefined {
  if (!ref) return undefined;
  if (ref.length > 255 || !REF_RE.test(ref)) return "Usa letras, números, punto, guion, guion bajo o barra (máximo 255).";
  return undefined;
}

export const runHref = (projectId: string, run: Pick<WorkflowRun, "id" | "workflowId">) =>
  `/projects/${enc(projectId)}/workflows/${enc(run.id)}?workflow=${enc(run.workflowId)}`;
