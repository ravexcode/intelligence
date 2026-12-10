import { cleanup } from "@testing-library/preact";
import { vi } from "vitest";
import { setActiveOrg } from "@/core/org";
import { clearCache } from "@/core/query";
import { startSession } from "@/core/session-store";
import type { Issue, Member, OrgWithRole, Repo, Review, Role } from "@/core/types";
import { clearToasts } from "@/design-system";
import { resetIssueStore } from "@/issues/store";
import { resetCore, setupEnv, tokens, type Call } from "../../unit/core/helpers";

// Fictional data only.
export const ORG = "0190a000-0000-7000-8000-000000000001";
export const PROJECT = "0190a000-0000-7000-8000-000000000002";
export const REPO_A = "0190a000-0000-7000-8000-0000000000a1";
export const REPO_B = "0190a000-0000-7000-8000-0000000000b1";
export const ME = "0190a000-0000-7000-8000-0000000000e1";
export const MATE = "0190a000-0000-7000-8000-0000000000e2";

export const BASE = `http://api.test/v1/orgs/${ORG}/projects/${PROJECT}`;

export function org(role: Role = "owner"): OrgWithRole {
  return { id: ORG, name: "Org Ficticia", slug: "org-ficticia", ownerUserId: ME, plan: "free", createdAt: "2026-01-01T00:00:00.000Z", role };
}

let n = 0;
export function issue(over: Partial<Issue> = {}): Issue {
  n++;
  const id = `0190b000-0000-7000-8000-${String(n).padStart(12, "0")}`;
  return {
    id,
    organizationId: ORG,
    projectId: PROJECT,
    repoId: REPO_A,
    title: `Issue ficticio ${n}`,
    body: "",
    status: "open",
    assigneeUserId: null,
    createdByUserId: ME,
    origin: "api",
    providerIssueNumber: null,
    syncStatus: "not_linked",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...over,
  };
}

export function repo(id: string, name: string): Repo {
  return {
    id,
    projectId: PROJECT,
    provider: "github",
    owner: "acme-ficticia",
    name,
    providerRepoId: 1,
    installationId: 1,
    defaultBranch: "main",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

export const REPOS = [repo(REPO_A, "web"), repo(REPO_B, "api")];
export const MEMBERS: Member[] = [
  { id: ME, githubLogin: "dev-ficticio", role: "owner", createdAt: "2026-01-01T00:00:00.000Z" },
  { id: MATE, githubLogin: "revisora-ficticia", role: "reviewer", createdAt: "2026-01-01T00:00:00.000Z" },
];

export function review(over: Partial<Review> = {}): Review {
  return {
    id: "0190c000-0000-7000-8000-000000000001",
    organizationId: ORG,
    projectId: PROJECT,
    issueId: "",
    requestedByUserId: ME,
    reviewerUserId: MATE,
    decision: "pending",
    comment: "",
    origin: "zed",
    createdAt: "2026-12-02T10:00:00.000Z",
    decidedAt: null,
    ...over,
  };
}

/**
 * Effects scheduled before an unmount can still run after it (Preact 11 +
 * happy-dom), leaving query listeners behind; a later clearCache() would make
 * them refetch through happy-dom's real fetch. An inert stub catches those.
 */
const inertFetch = () => new Promise<Response>(() => undefined);

export function setup(role: Role = "owner", url = `/projects/${PROJECT}/issues`): void {
  vi.stubGlobal("fetch", vi.fn(inertFetch));
  setupEnv();
  resetCore();
  resetIssueStore();
  clearToasts();
  history.replaceState(null, "", url);
  startSession(tokens(1));
  setActiveOrg(org(role));
}

/** Lookup routes for repos and members, shared by most tests. */
export function sideData(call: Call): Response | undefined {
  const path = new URL(call.url).pathname;
  if (call.method === "GET" && path.endsWith(`/projects/${PROJECT}/repos`)) return json(200, { items: REPOS, nextCursor: null });
  if (call.method === "GET" && path.endsWith(`/orgs/${ORG}/members`)) return json(200, { items: MEMBERS, nextCursor: null });
  if (call.method === "GET" && path.endsWith(`/orgs/${ORG}/audit`)) return json(200, { items: [], nextCursor: null });
  return undefined;
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export function apiError(status: number, code: string, extra: Record<string, unknown> = {}): Response {
  return json(status, { error: { code, message: "internal server text that must not leak", ...extra } });
}

export function isIssueList(call: Call): boolean {
  return call.method === "GET" && new URL(call.url).pathname === new URL(`${BASE}/issues`).pathname;
}

/** Accessible description from aria-describedby (no jest-dom in this project). */
export function description(el: Element): string {
  const ids = el.getAttribute("aria-describedby")?.split(/\s+/).filter(Boolean) ?? [];
  return ids
    .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
    .filter(Boolean)
    .join(" ");
}

/** afterEach: unmount and drop the cache while fetch is still stubbed. */
export function teardown(): void {
  cleanup();
  clearCache();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", vi.fn(inertFetch));
}
