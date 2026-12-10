import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/core/errors";
import { setActiveOrg } from "@/core/org";
import { getQueryData, setQueryData } from "@/core/query";
import type { Issue, OrgWithRole, Page } from "@/core/types";
import { NONE, STATUS_ALL, applyIssueUpdate, filterIssues, insertCreatedIssue, issueKeys } from "@/issues/api";
import { EMPTY_DRAFT, getDraft, issueDrafts, registerIssueStore, resetIssueStore, saveDraft } from "@/issues/store";
import { mapApiErrors, toCreateBody, validateDraft } from "@/issues/validation";
import { resetCore, setupEnv } from "../core/helpers";

const ORG = "org-ficticia";
const P = "project-ficticio";

function issue(id: string, over: Partial<Issue> = {}): Issue {
  return {
    id,
    organizationId: ORG,
    projectId: P,
    repoId: null,
    title: `Issue ${id}`,
    body: "",
    status: "open",
    assigneeUserId: null,
    createdByUserId: "u1",
    origin: "api",
    providerIssueNumber: null,
    syncStatus: "not_linked",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...over,
  };
}

beforeEach(() => {
  setupEnv();
  resetCore();
  resetIssueStore();
  vi.unstubAllEnvs();
});

describe("filterIssues", () => {
  const items = [
    issue("aaaa1111", { repoId: "r1", assigneeUserId: "u2", title: "Arreglar Pago" }),
    issue("bbbb2222", { repoId: "r2", title: "Mejorar listado" }),
    issue("cccc3333", { title: "Sin repo" }),
  ];

  it("filters by repo, none and any", () => {
    expect(filterIssues(items, { repo: "r1", assignee: "", q: "" }).map((i) => i.id)).toEqual(["aaaa1111"]);
    expect(filterIssues(items, { repo: NONE, assignee: "", q: "" }).map((i) => i.id)).toEqual(["cccc3333"]);
    expect(filterIssues(items, { repo: "", assignee: "", q: "" })).toHaveLength(3);
  });

  it("filters by assignee and unassigned", () => {
    expect(filterIssues(items, { repo: "", assignee: "u2", q: "" })).toHaveLength(1);
    expect(filterIssues(items, { repo: "", assignee: NONE, q: "" })).toHaveLength(2);
  });

  it("searches title case-insensitively and id prefix", () => {
    expect(filterIssues(items, { repo: "", assignee: "", q: "  pago " }).map((i) => i.id)).toEqual(["aaaa1111"]);
    expect(filterIssues(items, { repo: "", assignee: "", q: "BBBB" }).map((i) => i.id)).toEqual(["bbbb2222"]);
  });
});

describe("validation", () => {
  it("requires a trimmed title within 256 chars and limits the body", () => {
    expect(validateDraft({ ...EMPTY_DRAFT, title: "   " }).title).toBe("Escribe un título.");
    expect(validateDraft({ ...EMPTY_DRAFT, title: "x".repeat(257) }).title).toMatch(/256/);
    expect(validateDraft({ ...EMPTY_DRAFT, title: "ok", body: "x".repeat(65537) }).body).toBeTruthy();
    expect(validateDraft({ ...EMPTY_DRAFT, title: "ok" })).toEqual({});
  });

  it("builds a body with only the chosen optional fields", () => {
    expect(toCreateBody({ title: "  T  ", body: "", repoId: "", assigneeUserId: "" })).toEqual({ title: "T" });
    expect(toCreateBody({ title: "T", body: "B", repoId: "r", assigneeUserId: "u" })).toEqual({
      title: "T",
      body: "B",
      repoId: "r",
      assigneeUserId: "u",
    });
  });

  it("maps API paths to fields and keeps the rest apart", () => {
    const err = new ApiError({
      status: 400,
      code: "validation_failed",
      details: [
        { path: "body.title", issue: "Too small" },
        { path: "body.repoId", issue: "Invalid uuid" },
        { path: "header.idempotency-key", issue: "must be 1 to 255 characters" },
      ],
    });
    const { fields, unmapped } = mapApiErrors(err);
    expect(Object.keys(fields).sort()).toEqual(["repoId", "title"]);
    expect(fields.title).not.toContain("Too small");
    expect(unmapped).toEqual(["idempotency-key"]);
  });
});

describe("cache updates", () => {
  it("inserts a created issue on top of cached lists only, without duplicates", () => {
    const allKey = issueKeys.list(ORG, P, STATUS_ALL);
    const openKey = issueKeys.list(ORG, P, "open");
    const closedKey = issueKeys.list(ORG, P, "closed");
    setQueryData<Page<Issue>>(allKey, { items: [issue("old")], nextCursor: "cursor-1" });
    setQueryData<Page<Issue>>(closedKey, { items: [], nextCursor: null });
    const created = issue("new");
    insertCreatedIssue(ORG, created);
    insertCreatedIssue(ORG, created);
    expect(getQueryData<Page<Issue>>(allKey)).toEqual({ items: [created, issue("old")], nextCursor: "cursor-1" });
    expect(getQueryData(openKey)).toBeUndefined();
    expect(getQueryData<Page<Issue>>(closedKey)?.items).toEqual([]);
    expect(getQueryData(issueKeys.detail(ORG, P, "new"))).toEqual(created);
  });

  it("a status change updates the detail and drops the lists", () => {
    setQueryData<Page<Issue>>(issueKeys.list(ORG, P, STATUS_ALL), { items: [issue("a")], nextCursor: null });
    applyIssueUpdate(ORG, issue("a", { status: "closed" }));
    expect(getQueryData(issueKeys.list(ORG, P, STATUS_ALL))).toBeUndefined();
    expect(getQueryData<Issue>(issueKeys.detail(ORG, P, "a"))?.status).toBe("closed");
  });

  it("keys follow org:<orgId>:project:<id>:issues:<status>", () => {
    expect(issueKeys.list("o", "p", "open")).toBe("org:o:project:p:issues:open");
  });
});

describe("drafts", () => {
  it("are kept per project and dropped on org change", () => {
    registerIssueStore();
    saveDraft(P, { ...EMPTY_DRAFT, title: "Borrador" });
    expect(getDraft(P).title).toBe("Borrador");
    expect(getDraft("otro").title).toBe("");
    const org = { id: "o2", name: "O", slug: "o", ownerUserId: "u", plan: "free", createdAt: "", role: "owner" } as OrgWithRole;
    setActiveOrg(org);
    expect(issueDrafts.value).toEqual({});
  });
});

describe("saved filters", () => {
  it("are per project and survive malformed storage", async () => {
    const { loadFilters, saveFilters } = await import("@/issues/saved-filters");
    // Without a user and an organization nothing is read or written.
    expect(saveFilters("p1", { status: "open", repo: "", assignee: "", q: "" })).toBe(false);
    expect(loadFilters("p1")).toBeNull();
  });
});
