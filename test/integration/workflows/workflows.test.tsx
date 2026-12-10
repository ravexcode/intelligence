import { render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { Role, Workflow, WorkflowRun } from "@/core/types";
import { RunView } from "@/workflows/RunView";
import { WorkflowsView } from "@/workflows/WorkflowsView";
import { fakeFetch, type Call } from "../../unit/core/helpers";
import { apiError, json, ORG, PROJECT, REPO_A, REPO_B, setup, sideData, teardown } from "../issues/helpers";

afterEach(teardown);

const AT = "2026-12-01T10:00:00.000Z";
const wf = (n: number, name: string, repoId: string): Workflow => ({
  id: `0190e000-0000-7000-8000-00000000000${n}`,
  organizationId: ORG,
  projectId: PROJECT,
  repoId,
  providerWorkflowId: n,
  name,
  path: `.github/workflows/${n}.yml`,
  state: "active",
  createdAt: AT,
  updatedAt: AT,
});
const CI = wf(1, "CI ficticio", REPO_A);
const TESTS = wf(2, "Pruebas ficticias", REPO_B);
const RUN: WorkflowRun = {
  id: "0190f000-0000-7000-8000-0000000000ff",
  organizationId: ORG,
  workflowId: CI.id,
  providerRunId: 5001,
  status: "completed",
  conclusion: "failure",
  startedAt: AT,
  completedAt: AT,
  durationMs: 185_000,
  triggeredByUserId: null,
  origin: "webhook",
  createdAt: AT,
  updatedAt: AT,
};
const page = (...items: unknown[]) => json(200, { items, nextCursor: null });

function mount(role: Role = "owner", post?: (call: Call) => Response, runs: WorkflowRun[] = [RUN], url = `/projects/${PROJECT}/workflows`) {
  setup(role, url);
  return fakeFetch([], (call) => {
    const u = new URL(call.url);
    if (call.method === "POST") return post?.(call);
    if (u.pathname.endsWith(`/workflows/${CI.id}/runs`)) return page(...runs);
    if (u.pathname.endsWith(`/workflows/${TESTS.id}/runs`)) return page();
    if (u.pathname.endsWith(`/workflows/${CI.id}`)) return json(200, CI);
    if (u.pathname.endsWith("/workflows")) {
      const repo = u.searchParams.get("repoId");
      return page(...[CI, TESTS].filter((w) => !repo || w.repoId === repo));
    }
    return sideData(call);
  });
}

describe("WorkflowsView", () => {
  it("lists workflows of every repo with their latest run, and the runs of the selected one", async () => {
    mount();
    render(<WorkflowsView id={PROJECT} />);
    const table = await screen.findByRole("table", { name: "Workflows del proyecto" });
    expect(within(table).getByText("acme-ficticia/web")).toBeTruthy();
    expect(within(table).getByText("acme-ficticia/api")).toBeTruthy();
    expect(await within(table).findByText("Fallido")).toBeTruthy();
    const runs = await screen.findByRole("table", { name: "Runs de CI ficticio" });
    expect(within(runs).getByText("3 min 05 s")).toBeTruthy();
    expect(within(runs).getByText("GitHub")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Pruebas ficticias" }));
    expect(await screen.findByText("Este workflow aún no tiene runs registrados.")).toBeTruthy();
    expect(location.search).toContain(`workflow=${TESTS.id}`);
  });

  it("filters by repo on the server and keeps the filter in the URL", async () => {
    const { calls } = mount();
    render(<WorkflowsView id={PROJECT} />);
    await screen.findByRole("table", { name: "Workflows del proyecto" });
    await userEvent.selectOptions(screen.getByLabelText("Repositorio"), REPO_B);
    await waitFor(() => expect(screen.queryByRole("button", { name: "CI ficticio" })).toBeNull());
    expect(location.search).toContain(`repo=${REPO_B}`);
    expect(calls.some((c) => c.url.includes(`repoId=${REPO_B}`))).toBe(true);
  });

  it("requests a run and shows it first without reloading", async () => {
    const { calls } = mount("developer", () =>
      json(202, { ...RUN, id: "0190f000-0000-7000-8000-000000000fff", providerRunId: null, status: "requested", conclusion: null, durationMs: null, origin: "api" }),
    );
    render(<WorkflowsView id={PROJECT} />);
    const runs = await screen.findByRole("table", { name: "Runs de CI ficticio" });
    await userEvent.type(screen.getByLabelText("Rama o tag"), "rama con espacios");
    await userEvent.click(screen.getByRole("button", { name: "Ejecutar workflow" }));
    expect(screen.getByLabelText("Rama o tag").getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);

    await userEvent.clear(screen.getByLabelText("Rama o tag"));
    await userEvent.type(screen.getByLabelText("Rama o tag"), "release/1.0");
    await userEvent.click(screen.getByRole("button", { name: "Ejecutar workflow" }));
    await waitFor(() => expect(within(runs).getAllByRole("row")[1]?.textContent).toMatch(/Solicitado/));
    const post = calls.find((c) => c.method === "POST") as Call;
    expect(post.body).toEqual({ ref: "release/1.0" });
    expect(post.headers.get("Idempotency-Key")).toBeTruthy();
  });

  it("viewer: cannot run nor sync, and reads why", async () => {
    mount("viewer");
    render(<WorkflowsView id={PROJECT} />);
    expect(await screen.findByText("Ejecutar workflows requiere rol Developer o superior.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Sincronizar desde GitHub" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("a 403 on sync does not break the list", async () => {
    mount("owner", () => apiError(403, "forbidden"), [RUN], `/projects/${PROJECT}/workflows?repo=${REPO_A}`);
    render(<WorkflowsView id={PROJECT} />);
    const sync = (await screen.findByRole("button", { name: "Sincronizar desde GitHub" })) as HTMLButtonElement;
    await waitFor(() => expect(sync.disabled).toBe(false));
    await userEvent.click(sync);
    expect((await screen.findByRole("alert")).textContent).toBe("Tu rol no permite esta acción.");
    expect(screen.getByRole("button", { name: "CI ficticio" })).toBeTruthy();
  });

  it("windows a long run list", async () => {
    const many = Array.from({ length: 250 }, (_, i) => ({ ...RUN, id: `0190f000-0000-7000-8000-${String(i).padStart(12, "0")}`, providerRunId: 9000 + i }));
    mount("owner", undefined, many);
    render(<WorkflowsView id={PROJECT} />);
    const list = await screen.findByRole("list", { name: "Runs de CI ficticio" });
    expect(within(list).getAllByRole("listitem").length).toBeLessThan(40);
  });
});

describe("RunView", () => {
  it("shows result, duration and a safe link to GitHub, even without ?workflow=", async () => {
    mount("owner", undefined, [RUN], `/projects/${PROJECT}/workflows/${RUN.id}`);
    render(<RunView id={PROJECT} runId={RUN.id} />);
    expect(await screen.findByRole("heading", { level: 1, name: "CI ficticio" })).toBeTruthy();
    expect(screen.getByText("Fallido")).toBeTruthy();
    expect(screen.getByText("3 min 05 s")).toBeTruthy();
    const link = await screen.findByRole("link", { name: /Ver el run en GitHub/ });
    expect(link.getAttribute("href")).toBe("https://github.com/acme-ficticia/web/actions/runs/5001");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });
});
