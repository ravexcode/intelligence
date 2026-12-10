import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activeOrg, onOrgChange, setActiveOrg, setAvailableOrgs } from "@/core/org";
import { cacheSize, getQueryData, setQueryData } from "@/core/query";
import type { OrgWithRole } from "@/core/types";
import { resetCore, setupEnv } from "./helpers";

const org = (id: string, role: OrgWithRole["role"] = "owner"): OrgWithRole => ({
  id,
  name: `Org ${id}`,
  slug: `org-${id}`,
  ownerUserId: "u",
  plan: "free",
  createdAt: "2026-01-01T00:00:00.000Z",
  role,
});

beforeEach(() => {
  setupEnv();
  resetCore();
});
afterEach(() => vi.unstubAllEnvs());

describe("org change", () => {
  it("clears the query cache and notifies domain stores", () => {
    setActiveOrg(org("a"));
    setQueryData("org:a:projects", { items: [1], nextCursor: null });
    const cb = vi.fn();
    onOrgChange(cb);
    setActiveOrg(org("b"));
    expect(cacheSize()).toBe(0);
    expect(getQueryData("org:a:projects")).toBeUndefined();
    expect(cb).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
    expect(activeOrg.value?.id).toBe("b");
  });

  it("refreshing the same org keeps the cache and updates the role", () => {
    setActiveOrg(org("a", "owner"));
    setQueryData("org:a:projects", 1);
    const cb = vi.fn();
    onOrgChange(cb);
    setActiveOrg(org("a", "viewer"));
    expect(cacheSize()).toBe(1);
    expect(cb).not.toHaveBeenCalled();
    expect(activeOrg.value?.role).toBe("viewer");
  });

  it("unsubscribes callbacks", () => {
    const cb = vi.fn();
    const off = onOrgChange(cb);
    off();
    setActiveOrg(org("a"));
    expect(cb).not.toHaveBeenCalled();
  });

  it("available orgs keep the active one or fall back to the first", () => {
    setAvailableOrgs([org("a"), org("b")]);
    expect(activeOrg.value?.id).toBe("a");
    setActiveOrg(org("b"));
    setAvailableOrgs([org("a"), org("b", "viewer")]);
    expect(activeOrg.value).toMatchObject({ id: "b", role: "viewer" });
    setAvailableOrgs([]);
    expect(activeOrg.value).toBeNull();
  });
});
