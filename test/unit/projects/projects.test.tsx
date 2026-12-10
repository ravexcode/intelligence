import { render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getQueryData, setQueryData } from "@/core/query";
import type { Page, Project } from "@/core/types";
import { isRunActive, keys, summarizeOpenIssues, useCreateProject, useReviewsSummary, useWorkflowsSummary } from "@/projects/api";
import { validateProject } from "@/projects/components/CreateProjectModal";
import { validateRepo } from "@/projects/components/ConnectRepoForm";
import { roleNeeded } from "@/projects/components/QueryError";
import {
  ORG_ID,
  PROJECT_ID,
  REPO_A,
  fakeApi,
  issue,
  json,
  page,
  project,
  review,
  run,
  setupProjects,
  teardownProjects,
  workflow,
} from "../../integration/projects/helpers";

beforeEach(() => setupProjects("owner"));
afterEach(teardownProjects);

describe("projects validation mirrors the backend schemas", () => {
  it("project name and description", () => {
    expect(validateProject({ name: "   ", description: "" }).name).toBeTruthy();
    expect(validateProject({ name: "a".repeat(121), description: "" }).name).toBeTruthy();
    expect(validateProject({ name: ` ${"a".repeat(120)} `, description: "" })).toEqual({});
    expect(validateProject({ name: "ok", description: "x".repeat(2001) }).description).toBeTruthy();
  });

  it("repo owner, name and installation id", () => {
    expect(validateRepo({ owner: "acme-ficticia", name: "web.app_1-x", installationId: "42" })).toEqual({});
    expect(validateRepo({ owner: "a_b", name: "x", installationId: "1" }).owner).toBeTruthy();
    expect(validateRepo({ owner: "a".repeat(40), name: "x", installationId: "1" }).owner).toBeTruthy();
    expect(validateRepo({ owner: "a", name: "a b", installationId: "1" }).name).toBeTruthy();
    expect(validateRepo({ owner: "a", name: "x", installationId: "0" }).installationId).toBeTruthy();
    expect(validateRepo({ owner: "a", name: "x", installationId: "1.5" }).installationId).toBeTruthy();
  });

  it("names the role needed", () => {
    expect(roleNeeded("project:create")).toBe("Owner");
    expect(roleNeeded("repo:manage")).toBe("Developer o superior");
    expect(roleNeeded("project:read")).toBe("Viewer o superior");
  });
});

describe("projects data layer", () => {
  it("keys are scoped by org under the projects prefix", () => {
    expect(keys.projects(ORG_ID)).toBe(`org:${ORG_ID}:projects`);
    for (const k of [keys.project, keys.repos, keys.openIssues, keys.workflows, keys.reviews]) {
      expect(k(ORG_ID, PROJECT_ID).startsWith(keys.projects(ORG_ID))).toBe(true);
    }
  });

  it("summarizes open issues per repo", () => {
    const s = summarizeOpenIssues({
      items: [issue(1, "open", REPO_A), issue(2, "open", REPO_A), issue(3, "open", null)],
      nextCursor: "c",
    });
    expect(s).toEqual({ loaded: 3, hasMore: true, byRepo: { [REPO_A]: 2 } });
    expect(isRunActive(run("queued"))).toBe(true);
    expect(isRunActive(run("completed"))).toBe(false);
    expect(isRunActive(undefined)).toBe(false);
  });

  it("useCreateProject inserts the project first in the cached list", async () => {
    setQueryData<Page<Project>>(keys.projects(ORG_ID), { items: [project(1)], nextCursor: "x" });
    fakeApi({ [`POST /orgs/${ORG_ID}/projects`]: json(201, project(7)) });
    const ref: { current: ReturnType<typeof useCreateProject> | null } = { current: null };
    function Probe() {
      ref.current = useCreateProject();
      return null;
    }
    render(<Probe />);
    await ref.current!.mutate({ name: "Proyecto ficticio 7", description: "" });
    const list = getQueryData<Page<Project>>(keys.projects(ORG_ID));
    expect(list?.items.map((p) => p.id)).toEqual([project(7).id, project(1).id]);
    expect(list?.nextCursor).toBe("x");
    expect(getQueryData<Project>(keys.project(ORG_ID, project(7).id))?.name).toBe("Proyecto ficticio 7");
  });

  it("workflow and review summaries read only the latest run/review of the first page", async () => {
    const base = `/orgs/${ORG_ID}/projects/${PROJECT_ID}`;
    const w1 = workflow(1);
    const w2 = workflow(2);
    const i1 = issue(30, "in_review", null);
    const api = fakeApi({
      [`GET ${base}/workflows`]: page([w1, w2], "more"),
      [`GET ${base}/workflows/${w1.id}/runs`]: page([run("queued")]),
      [`GET ${base}/workflows/${w2.id}/runs`]: page([]),
      [`GET ${base}/issues`]: page([i1]),
      [`GET ${base}/issues/${i1.id}/reviews`]: page([review("pending")]),
    });
    function Probe() {
      const w = useWorkflowsSummary(PROJECT_ID);
      const r = useReviewsSummary(PROJECT_ID);
      return (
        <p>
          {w.data && r.data
            ? `${w.data.running}/${w.data.checked}/${String(w.data.hasMore)} ${r.data.awaiting}/${r.data.inReview}`
            : "…"}
        </p>
      );
    }
    render(<Probe />);
    await waitFor(() => expect(screen.getByText("1/2/true 1/1")).toBeTruthy());
    const runCalls = api.calls.filter((c) => c.url.includes("/runs"));
    expect(runCalls).toHaveLength(2);
    expect(runCalls.every((c) => new URL(c.url).searchParams.get("limit") === "1")).toBe(true);
    const inReviewCall = api.calls.find((c) => new URL(c.url).searchParams.get("status") === "in_review");
    expect(new URL(inReviewCall!.url).searchParams.get("limit")).toBe("10");
  });
});
