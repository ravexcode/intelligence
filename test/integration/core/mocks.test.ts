import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "@/core/api";
import { completeCallback } from "@/core/auth";
import { saveLoginIntent } from "@/core/login-intent";
import { activeOrg } from "@/core/org";
import { sessionStatus } from "@/core/session-store";
import type { Issue, Page, Project, Repo } from "@/core/types";
import { installMocks } from "@/mocks";
import { resetCore } from "../../unit/core/helpers";

let uninstall: () => void;

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "http://mock.local");
  vi.stubEnv("VITE_USE_MOCKS", "true");
  resetCore();
  sessionStorage.clear();
  uninstall = installMocks({ latencyMs: 0 });
});
afterEach(() => {
  uninstall();
  vi.unstubAllEnvs();
});

async function signIn() {
  const start = await apiRequest<{ authorizationUrl: string; state: string }>("POST", "/auth/github/start", {
    body: { codeChallenge: "c".repeat(43), codeChallengeMethod: "S256" },
    auth: false,
  });
  const url = new URL(start.authorizationUrl);
  expect(url.origin).toBe(location.origin);
  expect(url.pathname).toBe("/auth/callback");
  saveLoginIntent({ state: start.state, codeVerifier: "v".repeat(43), returnTo: null });
  await completeCallback(url.searchParams.get("code") ?? "", url.searchParams.get("state") ?? "");
}

describe("mock mode", () => {
  it("rejects unauthenticated calls", async () => {
    await expect(apiRequest("GET", "/me")).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("signs in, creates an issue and lists it first", async () => {
    await signIn();
    expect(sessionStatus.value).toBe("authenticated");
    const orgId = activeOrg.value?.id;
    expect(orgId).toBeTruthy();

    const projects = await apiRequest<Page<Project>>("GET", `/orgs/${orgId}/projects`);
    expect(projects.items).toHaveLength(2);
    const project = projects.items.find((p) => p.name === "Tienda Demo") as Project;
    const repos = await apiRequest<Page<Repo>>("GET", `/orgs/${orgId}/projects/${project.id}/repos`);

    const before = await apiRequest<Page<Issue>>("GET", `/orgs/${orgId}/projects/${project.id}/issues`, {
      query: { limit: 10 },
    });
    expect(before.items).toHaveLength(10);
    expect(before.nextCursor).not.toBeNull();

    const body = { title: "  Issue ficticio de prueba  ", repoId: repos.items[0]?.id };
    const created = await apiRequest<Issue>("POST", `/orgs/${orgId}/projects/${project.id}/issues`, {
      body,
      idempotencyKey: "k-1",
    });
    expect(created).toMatchObject({ title: "Issue ficticio de prueba", status: "open", origin: "api" });

    // Same key + same body replays instead of duplicating.
    const replay = await apiRequest<Issue>("POST", `/orgs/${orgId}/projects/${project.id}/issues`, {
      body,
      idempotencyKey: "k-1",
    });
    expect(replay.id).toBe(created.id);

    const after = await apiRequest<Page<Issue>>("GET", `/orgs/${orgId}/projects/${project.id}/issues`, {
      query: { limit: 10 },
    });
    expect(after.items[0]?.id).toBe(created.id);
    expect(after.items.filter((i) => i.id === created.id)).toHaveLength(1);
  });

  it("paginates with the keyset cursor without gaps or repeats", async () => {
    await signIn();
    const orgId = activeOrg.value?.id;
    const project = (await apiRequest<Page<Project>>("GET", `/orgs/${orgId}/projects`)).items.find(
      (p) => p.name === "Tienda Demo",
    ) as Project;
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const p: Page<Issue> = await apiRequest<Page<Issue>>("GET", `/orgs/${orgId}/projects/${project.id}/issues`, {
        query: { limit: 7, cursor },
      });
      seen.push(...p.items.map((i) => i.id));
      cursor = p.nextCursor;
    } while (cursor);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.length).toBeGreaterThan(7);
  });

  it("validates the issue title like the backend", async () => {
    await signIn();
    const orgId = activeOrg.value?.id;
    const project = (await apiRequest<Page<Project>>("GET", `/orgs/${orgId}/projects`)).items[0] as Project;
    await expect(
      apiRequest("POST", `/orgs/${orgId}/projects/${project.id}/issues`, { body: { title: "   " } }),
    ).rejects.toMatchObject({ code: "validation_failed", details: [{ path: "body.title" }] });
  });

  it("refreshes an expired access token transparently", async () => {
    await signIn();
    const { mockState } = await import("@/mocks");
    mockState()?.accessTokens.clear();
    await expect(apiRequest("GET", "/me")).resolves.toMatchObject({ githubLogin: "demo-dev" });
  });
});
