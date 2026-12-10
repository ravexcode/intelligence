import { render, screen } from "@testing-library/preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setActiveOrg } from "@/core/org";
import { ALL_PERMISSIONS, can, minimumRoleFor, ROLE_PERMISSIONS, useCan } from "@/core/permissions";
import type { Permission, Role } from "@/core/types";
import { resetCore, setupEnv } from "./helpers";

beforeEach(() => {
  setupEnv();
  resetCore();
});
afterEach(() => vi.unstubAllEnvs());

describe("permissions mirror", () => {
  it("matches the backend table", () => {
    expect(ROLE_PERMISSIONS.owner.size).toBe(ALL_PERMISSIONS.length);
    expect([...ROLE_PERMISSIONS.viewer].sort()).toEqual(
      ["issue:read", "org:read", "project:read", "services:read", "workflow:read"].sort(),
    );
    expect(can("developer", "issue:write")).toBe(true);
    expect(can("developer", "review:decide")).toBe(false);
    expect(can("reviewer", "review:decide")).toBe(true);
    expect(can("reviewer", "issue:write")).toBe(false);
    expect(can("viewer", "issue:write")).toBe(false);
    expect(can("owner", "audit:read")).toBe(true);
    expect(can("developer", "audit:read")).toBe(false);
    expect(can(null, "org:read")).toBe(false);
  });

  it("names the minimum role", () => {
    const cases: Array<[Permission, Role]> = [
      ["issue:read", "viewer"],
      ["review:decide", "reviewer"],
      ["issue:write", "developer"],
      ["services:manage", "owner"],
    ];
    for (const [p, r] of cases) expect(minimumRoleFor(p)).toBe(r);
  });

  it("useCan follows the active org role", () => {
    function Probe() {
      return <span>{useCan("issue:write") ? "yes" : "no"}</span>;
    }
    render(<Probe />);
    expect(screen.getByText("no")).toBeTruthy();
    const base = { name: "n", slug: "s", ownerUserId: "u", plan: "free", createdAt: "" };
    act(() => setActiveOrg({ ...base, id: "o1", role: "developer" }));
    expect(screen.getByText("yes")).toBeTruthy();
    act(() => setActiveOrg({ ...base, id: "o1", role: "viewer" }));
    expect(screen.getByText("no")).toBeTruthy();
  });
});
