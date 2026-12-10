import { render, screen, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ActivityView } from "@/activity/ActivityView";
import { auditOfIssue } from "@/activity/api";
import type { AuditEntry } from "@/core/types";
import { fakeFetch } from "../../unit/core/helpers";
import { json, MATE, ORG, PROJECT, setup, sideData, teardown } from "../issues/helpers";

afterEach(teardown);

let n = 0;
const entry = (over: Partial<AuditEntry>): AuditEntry => ({
  id: `0190d000-0000-7000-8000-${String(++n).padStart(12, "0")}`,
  organizationId: ORG,
  projectId: PROJECT,
  actorKind: "user",
  actorUserId: MATE,
  mcpTokenId: null,
  surface: "api",
  action: "issue.created",
  targetType: "issue",
  targetId: "i-1",
  metadata: {},
  requestId: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  ...over,
});
const ENTRIES = [
  entry({ actorKind: "mcp", surface: "mcp" }),
  entry({ action: "review.decided", targetType: "review", targetId: "r-1", metadata: { decision: "approved", issueId: "i-1" } }),
  entry({ projectId: "otro-proyecto", action: "repo.connected", targetType: "repo" }),
];

describe("ActivityView", () => {
  it("shows who did what and from where, only for this project", async () => {
    setup("owner", `/projects/${PROJECT}/activity`);
    fakeFetch([], (call) => (call.url.includes("/audit") ? json(200, { items: ENTRIES, nextCursor: null }) : sideData(call)));
    render(<ActivityView id={PROJECT} />);
    const list = await screen.findByRole("list", { name: "Actividad del proyecto" });
    expect(await within(list).findByText("revisora-ficticia vía MCP")).toBeTruthy();
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByRole("link", { name: "Aprobó una revisión" }).getAttribute("href")).toBe(
      `/projects/${PROJECT}/reviews/r-1?issue=i-1`,
    );
    await userEvent.selectOptions(screen.getByLabelText("Origen"), "mcp");
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(location.search).toContain("origen=mcp");
  });

  it("without audit:read it explains the role and asks for nothing", () => {
    setup("developer", `/projects/${PROJECT}/activity`);
    const { calls } = fakeFetch([], sideData);
    render(<ActivityView id={PROJECT} />);
    expect(screen.getByText(/requiere rol Owner/)).toBeTruthy();
    expect(calls.some((c) => c.url.includes("/audit"))).toBe(false);
  });

  it("the history of an issue includes its reviews", () => {
    expect(auditOfIssue(ENTRIES, "i-1").map((e) => e.action)).toContain("review.decided");
  });
});
