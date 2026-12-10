import { describe, expect, it } from "vitest";
import { ApiError } from "@/core/errors";
import {
  apiFieldErrors,
  ORG_MESSAGES,
  PROJECT_MESSAGES,
  REPO_MESSAGES,
  slugify,
  toOrgBody,
  toProjectBody,
  toRepoBody,
  validateOrg,
  validateProject,
  validateRepo,
} from "@/onboarding/validation";

describe("slugify", () => {
  it("builds a valid slug from a name", () => {
    expect(slugify("Acme Demo")).toBe("acme-demo");
    expect(slugify("  Café Ñandú -- Labs! ")).toBe("cafe-nandu-labs");
    expect(slugify("---")).toBe("");
    expect(slugify("a".repeat(60))).toHaveLength(48);
  });
});

describe("validateOrg (organizations/schemas.ts CreateOrgBody)", () => {
  it("requires a trimmed name of 1..120", () => {
    expect(validateOrg({ name: "   ", slug: "acme" }).name).toBe(ORG_MESSAGES.name);
    expect(validateOrg({ name: "x".repeat(121), slug: "acme" }).name).toBe(ORG_MESSAGES.name);
    expect(validateOrg({ name: "Acme", slug: "acme" })).toEqual({});
  });

  it("checks slug length and pattern", () => {
    for (const slug of ["ab", "Acme", "acme-", "-acme", "ac--me", "ac me", "a".repeat(49)]) {
      expect(validateOrg({ name: "Acme", slug }).slug).toBe(ORG_MESSAGES.slug);
    }
    expect(validateOrg({ name: "Acme", slug: "acme-demo-2" }).slug).toBeUndefined();
  });

  it("trims the body", () => {
    expect(toOrgBody({ name: "  Acme  ", slug: " acme " })).toEqual({ name: "Acme", slug: "acme" });
  });
});

describe("validateProject (projects/schemas.ts CreateProjectBody)", () => {
  it("checks name and description limits", () => {
    expect(validateProject({ name: "", description: "" }).name).toBe(PROJECT_MESSAGES.name);
    expect(validateProject({ name: "P", description: "x".repeat(2001) }).description).toBe(PROJECT_MESSAGES.description);
    expect(validateProject({ name: "P", description: "x".repeat(2000) })).toEqual({});
    expect(toProjectBody({ name: " P ", description: " d " })).toEqual({ name: "P", description: " d " });
  });
});

describe("validateRepo (repos/schemas.ts ConnectRepoBody)", () => {
  const ok = { owner: "acme", name: "web.app_v2-x", installationId: "42" };

  it("accepts a valid repo", () => {
    expect(validateRepo(ok)).toEqual({});
    expect(toRepoBody({ ...ok, owner: " acme " })).toEqual({ owner: "acme", name: "web.app_v2-x", installationId: 42 });
  });

  it("rejects bad owner, name and installation id", () => {
    expect(validateRepo({ ...ok, owner: "ac/me" }).owner).toBe(REPO_MESSAGES.owner);
    expect(validateRepo({ ...ok, owner: "a".repeat(40) }).owner).toBe(REPO_MESSAGES.owner);
    expect(validateRepo({ ...ok, name: "" }).name).toBe(REPO_MESSAGES.name);
    expect(validateRepo({ ...ok, name: "web app" }).name).toBe(REPO_MESSAGES.name);
    for (const installationId of ["", "0", "-1", "1.5", "abc", "99999999999999999999"]) {
      expect(validateRepo({ ...ok, installationId }).installationId).toBe(REPO_MESSAGES.installationId);
    }
  });
});

describe("apiFieldErrors", () => {
  it("maps validation details to fields with the form's own messages", () => {
    const err = new ApiError({
      status: 400,
      code: "validation_failed",
      details: [{ path: "body.slug", issue: "Invalid string" }],
    });
    expect(apiFieldErrors(err, ORG_MESSAGES)).toEqual({ fields: { slug: ORG_MESSAGES.slug }, unmapped: false });
  });

  it("flags unmapped paths and non-validation errors", () => {
    const err = new ApiError({
      status: 400,
      code: "validation_failed",
      details: [{ path: "header.idempotency-key", issue: "Too long" }],
    });
    expect(apiFieldErrors(err, ORG_MESSAGES)).toEqual({ fields: {}, unmapped: true });
    expect(apiFieldErrors(new ApiError({ status: 500, code: "internal_error" }), ORG_MESSAGES).unmapped).toBe(true);
  });
});
