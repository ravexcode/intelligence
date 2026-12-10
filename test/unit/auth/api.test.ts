import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GITHUB_SCOPES, landingAfterLogin } from "@/auth/api";
import { setAvailableOrgs } from "@/core/org";
import { startSession } from "@/core/session-store";
import type { OrgWithRole, Role } from "@/core/types";
import { API, apiError, fakeFetch, json, resetCore, setupEnv, tokens } from "../core/helpers";

const org = (role: Role): OrgWithRole => ({
  id: "0190a0b0-0000-7000-8000-000000000001",
  name: "Acme Demo",
  slug: "acme-demo",
  ownerUserId: "u1",
  plan: "free",
  createdAt: "2026-01-01T00:00:00.000Z",
  role,
});

beforeEach(() => {
  setupEnv();
  resetCore();
  startSession(tokens(1));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("GITHUB_SCOPES", () => {
  it("mirrors the scopes the API requests (auth/github-oauth.ts)", () => {
    expect(GITHUB_SCOPES.map((s) => s.scope).join(" ")).toBe("read:user user:email");
  });
});

describe("landingAfterLogin", () => {
  it("sends users without an org to onboarding without calling the API", async () => {
    const { calls } = fakeFetch([]);
    await expect(landingAfterLogin("/projects/p1")).resolves.toBe("/onboarding");
    expect(calls).toHaveLength(0);
  });

  it("sends owners of an org without projects to onboarding", async () => {
    setAvailableOrgs([org("owner")]);
    const { calls } = fakeFetch([json(200, { items: [], nextCursor: null })]);
    await expect(landingAfterLogin("/projects")).resolves.toBe("/onboarding");
    expect(calls[0]!.url).toBe(`${API}/orgs/${org("owner").id}/projects?limit=1`);
  });

  it("keeps the resolved path when the org has projects", async () => {
    setAvailableOrgs([org("owner")]);
    fakeFetch([json(200, { items: [{ id: "p1" }], nextCursor: null })]);
    await expect(landingAfterLogin("/projects/p1/issues")).resolves.toBe("/projects/p1/issues");
  });

  it("does not send roles that cannot create projects to onboarding", async () => {
    setAvailableOrgs([org("viewer")]);
    const { calls } = fakeFetch([]);
    await expect(landingAfterLogin("/projects")).resolves.toBe("/projects");
    expect(calls).toHaveLength(0);
  });

  it("does not block the user when the check fails", async () => {
    setAvailableOrgs([org("owner")]);
    fakeFetch([apiError(500, "internal_error")]);
    await expect(landingAfterLogin("/projects")).resolves.toBe("/projects");
  });
});
