import { cleanup } from "@testing-library/preact";
import { vi } from "vitest";
import { setActiveOrg } from "@/core/org";
import type { Issue, OrgWithRole, Project, Repo, Review, Role, Workflow, WorkflowRun } from "@/core/types";
import { clearToasts } from "@/design-system";
import { resetProjectsStore } from "@/projects/store";
import { API, fakeFetch, json, resetCore, setupEnv, type Call } from "../../unit/core/helpers";

export { API, apiError, json } from "../../unit/core/helpers";
export type { Call } from "../../unit/core/helpers";

/** Fictional ids (UUID shaped). */
export const ORG_ID = "01900000-0000-7000-8000-00000000000a";
export const PROJECT_ID = "01900000-0000-7000-8000-0000000000b1";
export const REPO_A = "01900000-0000-7000-8000-0000000000c1";
export const REPO_B = "01900000-0000-7000-8000-0000000000c2";

export function setupProjects(role: Role = "owner"): void {
  setupEnv();
  resetCore();
  resetProjectsStore();
  clearToasts();
  const org: OrgWithRole = {
    id: ORG_ID,
    name: "Org Ficticia",
    slug: "org-ficticia",
    ownerUserId: "01900000-0000-7000-8000-0000000000u1",
    plan: "free",
    createdAt: "2026-01-01T00:00:00.000Z",
    role,
  };
  setActiveOrg(org);
}

export function project(n: number, extra: Partial<Project> = {}): Project {
  const id = `01900000-0000-7000-8000-${String(n).padStart(12, "0")}`;
  return {
    id,
    organizationId: ORG_ID,
    name: `Proyecto ficticio ${n}`,
    description: n % 2 ? `Descripción ficticia ${n}` : "",
    createdByUserId: null,
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...extra,
  };
}

export function repo(id: string, name: string): Repo {
  return {
    id,
    projectId: PROJECT_ID,
    provider: "github",
    owner: "acme-ficticia",
    name,
    providerRepoId: 1,
    installationId: 42,
    defaultBranch: "main",
    createdAt: "2026-11-02T10:00:00.000Z",
  };
}

export function issue(n: number, status: Issue["status"], repoId: string | null): Issue {
  return {
    id: `01900000-0000-7000-8000-1000000000${String(n).padStart(2, "0")}`,
    organizationId: ORG_ID,
    projectId: PROJECT_ID,
    repoId,
    title: `Issue ficticio ${n}`,
    body: "",
    status,
    assigneeUserId: null,
    createdByUserId: "01900000-0000-7000-8000-0000000000u1",
    origin: "api",
    providerIssueNumber: null,
    syncStatus: "not_linked",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  };
}

export function workflow(n: number): Workflow {
  return {
    id: `01900000-0000-7000-8000-2000000000${String(n).padStart(2, "0")}`,
    organizationId: ORG_ID,
    projectId: PROJECT_ID,
    repoId: REPO_A,
    providerWorkflowId: n,
    name: `CI ${n}`,
    path: `.github/workflows/ci${n}.yml`,
    state: "active",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  };
}

export function run(status: WorkflowRun["status"]): WorkflowRun {
  return {
    id: "01900000-0000-7000-8000-300000000001",
    organizationId: ORG_ID,
    workflowId: "x",
    providerRunId: null,
    status,
    conclusion: null,
    startedAt: null,
    completedAt: null,
    durationMs: null,
    triggeredByUserId: null,
    origin: "api",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  };
}

export function review(decision: Review["decision"]): Review {
  return {
    id: "01900000-0000-7000-8000-400000000001",
    organizationId: ORG_ID,
    projectId: PROJECT_ID,
    issueId: "x",
    requestedByUserId: "01900000-0000-7000-8000-0000000000u1",
    reviewerUserId: null,
    decision,
    comment: "",
    origin: "api",
    createdAt: "2026-12-01T10:00:00.000Z",
    decidedAt: null,
  };
}

export type Handler = (call: Call, url: URL) => Response | Promise<Response> | undefined;

/** Fake API by "METHOD /path" (path after /v1, without query). Unmatched calls throw. */
export function fakeApi(routes: Record<string, Handler | Response | (() => Response)>) {
  return fakeFetch([], (call) => {
    const url = new URL(call.url);
    const path = url.pathname.replace(new URL(API).pathname, "");
    const r = routes[`${call.method} ${path}`];
    if (r === undefined) return undefined;
    if (r instanceof Response) return r.clone();
    return (r as Handler)(call, url);
  });
}

export const page = <T>(items: T[], nextCursor: string | null = null) => json(200, { items, nextCursor });

/**
 * Unmounts and waits: Preact 11 runs effect cleanups after unmount, so the
 * query listeners must be gone before fetch is restored and the next test
 * clears the cache (otherwise a real fetch would start).
 */
export async function teardownProjects(): Promise<void> {
  cleanup();
  await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
}
