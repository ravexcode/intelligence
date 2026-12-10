import { render, screen, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { SessionProvider } from "@/core";
import type { Role } from "@/core/types";
import { accessDrafts, memberDrafts, toMemberBody, validateWho } from "@/settings/api";
import { SettingsView } from "@/settings/SettingsView";
import { fakeFetch, type Call } from "../../unit/core/helpers";
import { apiError, json, MATE, PROJECT, setup, sideData, teardown } from "../issues/helpers";

afterEach(() => {
  memberDrafts.reset();
  accessDrafts.reset();
  teardown();
});

const PROJECTS = [{ id: PROJECT, name: "Proyecto Ficticio" }];

function mount(role: Role, post?: (call: Call) => Response) {
  setup(role, "/settings");
  const fetch = fakeFetch([], (call) => {
    if (call.method === "POST") return post?.(call);
    if (new URL(call.url).pathname.endsWith("/projects")) return json(200, { items: PROJECTS, nextCursor: null });
    return sideData(call);
  });
  render(
    <SessionProvider>
      <SettingsView />
    </SessionProvider>,
  );
  return fetch;
}

describe("SettingsView", () => {
  it("adds a member and lists it first without reloading", async () => {
    const { calls } = mount("owner", () => json(201, { id: "0190a000-0000-7000-8000-0000000000e9", githubLogin: "nueva-ficticia", role: "reviewer", createdAt: "2026-12-01T10:00:00.000Z" }));
    const table = await screen.findByRole("table");
    await userEvent.type(screen.getByLabelText(/Usuario de GitHub o correo/), "nueva-ficticia");
    await userEvent.selectOptions(screen.getByLabelText("Rol en la organización"), "reviewer");
    await userEvent.click(screen.getByRole("button", { name: "Añadir miembro" }));
    expect(await within(table).findByText("nueva-ficticia")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ githubLogin: "nueva-ficticia", role: "reviewer" });
    expect((screen.getByLabelText(/Usuario de GitHub o correo/) as HTMLInputElement).value).toBe("");
  });

  it("an unknown person is a field error and keeps what was typed", async () => {
    mount("owner", () => apiError(404, "not_found"));
    const input = (await screen.findByLabelText(/Usuario de GitHub o correo/)) as HTMLInputElement;
    await userEvent.type(input, "persona@example.test");
    await userEvent.click(screen.getByRole("button", { name: "Añadir miembro" }));
    expect(await screen.findByText(/No encontramos a esa persona/)).toBeTruthy();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.value).toBe("persona@example.test");
  });

  it("gives a member access to a project", async () => {
    const { calls } = mount("owner", (c) => json(201, { projectId: PROJECT, ...(c.body as object), createdAt: "2026-12-01T10:00:00.000Z" }));
    await screen.findByRole("option", { name: "Proyecto Ficticio" });
    await userEvent.click(screen.getByRole("button", { name: "Dar acceso" }));
    expect(screen.getByText("Elige un proyecto.")).toBeTruthy();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /^Proyecto/ }), PROJECT);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /^Miembro/ }), MATE);
    await userEvent.selectOptions(screen.getByLabelText("Rol en el proyecto"), "reviewer");
    await userEvent.click(screen.getByRole("button", { name: "Dar acceso" }));
    const post = await vi.waitUntil(() => calls.find((c) => c.method === "POST"));
    expect(post.url).toMatch(new RegExp(`/projects/${PROJECT}/members$`));
    expect(post.body).toEqual({ userId: MATE, role: "reviewer" });
  });

  it.each(["developer", "reviewer", "viewer"] as const)("%s reads members but sees no forms", async (role) => {
    mount(role);
    await screen.findByRole("table");
    expect(screen.queryByRole("button", { name: "Añadir miembro" })).toBeNull();
    expect(screen.getByText(/requiere rol Owner/)).toBeTruthy();
  });
});

describe("member body", () => {
  it("sends exactly one of login or email", () => {
    expect(toMemberBody({ who: " demo ", role: "viewer" })).toEqual({ githubLogin: "demo", role: "viewer" });
    expect(toMemberBody({ who: "a@example.test", role: "viewer" })).toEqual({ email: "a@example.test", role: "viewer" });
    expect(validateWho("")).toBeTruthy();
    expect(validateWho("a@b")).toBeTruthy();
    expect(validateWho("con espacio")).toBeTruthy();
    expect(validateWho("demo-dev")).toBeUndefined();
  });
});
