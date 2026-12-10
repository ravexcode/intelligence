import { render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { Issue, Review, Role, WorkflowRun } from "@/core/types";
import { commentDrafts, decisionBlock } from "@/reviews/api";
import { ReviewsView } from "@/reviews/ReviewsView";
import { ReviewView } from "@/reviews/ReviewView";
import { fakeFetch, type Call } from "../../unit/core/helpers";
import { apiError, BASE, issue, json, MATE, ORG, PROJECT, REPO_A, review, setup, sideData, teardown } from "../issues/helpers";

afterEach(() => {
  commentDrafts.reset();
  teardown();
});

// The signed-in user is unknown to the tests (no /me), so every author is "someone else".
const ISSUE = issue({ title: "Cambio ficticio", status: "in_review", createdByUserId: MATE, body: "Texto ficticio del cambio." });
const REVIEW = review({ issueId: ISSUE.id, reviewerUserId: null, comment: "Listo para revisar." });
const WF = {
  id: "0190e000-0000-7000-8000-000000000001",
  organizationId: ORG,
  projectId: PROJECT,
  repoId: REPO_A,
  providerWorkflowId: 1,
  name: "CI ficticio",
  path: ".github/workflows/ci.yml",
  state: "active",
  createdAt: ISSUE.createdAt,
  updatedAt: ISSUE.createdAt,
};
const run = (conclusion: string): WorkflowRun => ({
  id: "0190f000-0000-7000-8000-000000000001",
  organizationId: ORG,
  workflowId: WF.id,
  providerRunId: 77,
  status: "completed",
  conclusion,
  startedAt: ISSUE.createdAt,
  completedAt: ISSUE.createdAt,
  durationMs: 61_000,
  triggeredByUserId: null,
  origin: "webhook",
  createdAt: ISSUE.createdAt,
  updatedAt: ISSUE.createdAt,
});
const page = (...items: unknown[]) => json(200, { items, nextCursor: null });

interface Opts {
  role?: Role;
  issue?: Issue;
  review?: () => Review;
  conclusion?: string;
  checks?: () => Response;
  decide?: (call: Call) => Response | Promise<Response>;
}

function mount(o: Opts = {}) {
  setup(o.role ?? "owner", `/projects/${PROJECT}/reviews/${REVIEW.id}?issue=${ISSUE.id}`);
  const fetch = fakeFetch([], (call) => {
    const path = new URL(call.url).pathname;
    if (call.method === "POST") return o.decide?.(call);
    if (path.endsWith(`/issues/${ISSUE.id}/reviews`)) return page((o.review ?? (() => REVIEW))());
    if (path.endsWith(`/issues/${ISSUE.id}`)) return json(200, o.issue ?? ISSUE);
    if (path.endsWith("/runs")) return page(run(o.conclusion ?? "success"));
    if (path.endsWith("/workflows")) return o.checks?.() ?? page(WF);
    return sideData(call);
  });
  render(<ReviewView id={PROJECT} reviewId={REVIEW.id} />);
  return fetch;
}

describe("merge gate", () => {
  it("shows change, checks and comment before the decision", async () => {
    mount();
    expect(await screen.findByRole("heading", { level: 1, name: "Cambio ficticio" })).toBeTruthy();
    await screen.findByRole("link", { name: "CI ficticio" });
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Cambio",
      "Checks",
      "Comentario de la solicitud",
      "Decisión",
      "Detalles",
    ]);
    expect(screen.getByText("Listo para revisar.")).toBeTruthy();
  });

  it("reads the review with a single keyset request", async () => {
    const { calls } = mount();
    await screen.findByRole("heading", { level: 1, name: "Cambio ficticio" });
    const read = calls.find((c) => new URL(c.url).pathname.endsWith(`/issues/${ISSUE.id}/reviews`)) as Call;
    const q = new URL(read.url).searchParams;
    expect(q.get("limit")).toBe("1");
    expect((q.get("cursor") as string) > REVIEW.id).toBe(true);
  });

  it("approves with a comment and shows the result without reloading", async () => {
    let decided = false;
    const { calls } = mount({
      review: () => (decided ? { ...REVIEW, decision: "approved", decidedAt: "2026-12-03T10:00:00.000Z", comment: "Correcto." } : REVIEW),
      decide: () => {
        decided = true;
        return json(200, { ...REVIEW, decision: "approved", decidedAt: "2026-12-03T10:00:00.000Z", comment: "Correcto." });
      },
    });
    await userEvent.type(await screen.findByRole("textbox", { name: "Comentario" }), "Correcto.");
    const approve = screen.getByRole("button", { name: "Aprobar" }) as HTMLButtonElement;
    await waitFor(() => expect(approve.disabled).toBe(false));
    await userEvent.click(approve);
    expect(await screen.findByRole("link", { name: "Ir al issue para marcarlo como listo" })).toBeTruthy();
    const post = calls.filter((c) => c.method === "POST");
    expect(post).toHaveLength(1);
    expect(post[0]?.url).toBe(`${BASE}/reviews/${REVIEW.id}/decision`);
    expect(post[0]?.body).toEqual({ decision: "approved", comment: "Correcto." });
    expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull();
  });

  it("asks for an explicit acknowledgement when a check is not green", async () => {
    mount({ conclusion: "failure" });
    const box = await screen.findByRole("checkbox", { name: /1 check no esté en verde/ });
    const approve = screen.getByRole("button", { name: "Aprobar" }) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    await userEvent.click(box);
    expect(approve.disabled).toBe(false);
  });

  it("cannot approve while the checks did not load, but can ask for changes", async () => {
    mount({ checks: () => apiError(500, "internal_error") });
    expect(await screen.findByText("No pudimos cargar los checks")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Aprobar" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Rechazar y pedir cambios" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("a 403 from the API keeps the view and the comment", async () => {
    mount({ decide: () => apiError(403, "forbidden") });
    await userEvent.type(await screen.findByRole("textbox", { name: "Comentario" }), "Falta una prueba.");
    await userEvent.click(screen.getByRole("button", { name: "Rechazar y pedir cambios" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/La API no te permite decidir/);
    expect((screen.getByRole("textbox", { name: "Comentario" }) as HTMLTextAreaElement).value).toBe("Falta una prueba.");
  });

  it.each(["developer", "viewer"] as const)("%s sees no decision buttons, only the role needed", async (role) => {
    mount({ role });
    expect(await screen.findByText(/Decidir requiere rol Reviewer/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull();
  });

  it("a designated review belongs to that person", async () => {
    mount({ review: () => ({ ...REVIEW, reviewerUserId: MATE }) });
    expect(await screen.findByText("La decisión corresponde a revisora-ficticia.")).toBeTruthy();
  });
});

describe("decisionBlock", () => {
  const base = { review: REVIEW, issue: ISSUE, userId: "me", canDecide: true };
  it("mirrors the backend rules", () => {
    expect(decisionBlock(base)).toBeNull();
    expect(decisionBlock({ ...base, issue: { ...ISSUE, createdByUserId: "me" } })).toBe("author");
    expect(decisionBlock({ ...base, review: { ...REVIEW, reviewerUserId: "me" } })).toBeNull();
    expect(decisionBlock({ ...base, issue: { ...ISSUE, status: "closed" } })).toBe("not_in_review");
    expect(decisionBlock({ ...base, review: { ...REVIEW, decision: "approved" } })).toBe("decided");
  });
});

describe("queue", () => {
  it("lists pending reviews first, with origin and what is missing", async () => {
    setup("owner", `/projects/${PROJECT}/reviews`);
    const approved = issue({ title: "Ya aprobado", status: "in_review", createdByUserId: MATE });
    fakeFetch([], (call) => {
      const path = new URL(call.url).pathname;
      if (path.endsWith(`/issues/${ISSUE.id}/reviews`)) return page({ ...REVIEW, origin: "mcp" });
      if (path.endsWith(`/issues/${approved.id}/reviews`)) return page({ ...REVIEW, issueId: approved.id, decision: "approved" });
      if (path.endsWith("/issues")) return page(approved, ISSUE);
      return sideData(call);
    });
    render(<ReviewsView id={PROJECT} />);
    const rows = within(await screen.findByRole("table")).getAllByRole("row").slice(1);
    expect(rows[0]?.textContent).toMatch(/Cambio ficticio.*Tu decisión.*MCP/);
    expect(rows[1]?.textContent).toMatch(/Ya aprobado.*Falta marcar el issue como listo/);
    expect(screen.getByRole("link", { name: "Cambio ficticio" }).getAttribute("href")).toBe(
      `/projects/${PROJECT}/reviews/${REVIEW.id}?issue=${ISSUE.id}`,
    );
  });
});
