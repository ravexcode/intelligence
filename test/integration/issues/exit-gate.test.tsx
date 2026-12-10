import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app";
import { apiRequest } from "@/core/api";
import { completeCallback } from "@/core/auth";
import { saveLoginIntent } from "@/core/login-intent";
import { activeOrg } from "@/core/org";
import { clearCache } from "@/core/query";
import type { Page, Project } from "@/core/types";
import { clearToasts } from "@/design-system";
import { resetIssueStore } from "@/issues/store";
import { installMocks } from "@/mocks";
import { resetCore } from "../../unit/core/helpers";

/**
 * Phase 1 exit gate, end to end in the app shell against the mock API:
 * create an issue, see it in the list and open it, without a page reload.
 */

let uninstall: () => void;

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "http://mock.local");
  vi.stubEnv("VITE_USE_MOCKS", "true");
  resetCore();
  resetIssueStore();
  clearToasts();
  sessionStorage.clear();
  uninstall = installMocks({ latencyMs: 0 });
});
afterEach(() => {
  cleanup();
  clearCache();
  uninstall();
  vi.unstubAllEnvs();
});

async function signIn(): Promise<void> {
  const start = await apiRequest<{ authorizationUrl: string; state: string }>("POST", "/auth/github/start", {
    body: { codeChallenge: "c".repeat(43), codeChallengeMethod: "S256" },
    auth: false,
  });
  const url = new URL(start.authorizationUrl);
  saveLoginIntent({ state: start.state, codeVerifier: "v".repeat(43), returnTo: null });
  await completeCallback(url.searchParams.get("code") ?? "", url.searchParams.get("state") ?? "");
}

describe("exit gate", () => {
  it("creates an issue, lists it and opens it without reloading", async () => {
    await signIn();
    const orgId = activeOrg.value?.id;
    const project = (await apiRequest<Page<Project>>("GET", `/orgs/${orgId}/projects`)).items.find(
      (p) => p.name === "Tienda Demo",
    ) as Project;

    history.replaceState(null, "", `/projects/${project.id}/issues`);
    // A full reload would build a new window; this marker would be gone.
    (window as unknown as { __noReload?: boolean }).__noReload = true;
    render(<App />);

    expect(await screen.findByRole("heading", { level: 1, name: "Issues" }, { timeout: 3000 })).toBeTruthy();
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: "Crear issue" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/Título/), "Issue de la puerta de salida");
    await userEvent.type(within(dialog).getByLabelText(/Descripción/), "Texto ficticio.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Crear issue" }));

    const link = await screen.findByRole("link", { name: "Issue de la puerta de salida" });
    const firstRow = within(screen.getByRole("table")).getAllByRole("row")[1] as HTMLElement;
    expect(firstRow.contains(link)).toBe(true);
    expect(screen.getByText("Issue creado.")).toBeTruthy();

    await userEvent.click(link);
    expect(await screen.findByRole("heading", { level: 1, name: "Issue de la puerta de salida" })).toBeTruthy();
    expect(location.pathname).toMatch(new RegExp(`^/projects/${project.id}/issues/[0-9a-f-]{36}$`));
    expect(screen.getByText("Texto ficticio.")).toBeTruthy();
    expect(screen.getByText("Web")).toBeTruthy();
    expect((window as unknown as { __noReload?: boolean }).__noReload).toBe(true);

    // And back to the list: the new issue is still there, first.
    await userEvent.click(screen.getAllByRole("link", { name: "Issues" }).find((a) => a.closest("main")) as HTMLElement);
    await waitFor(() => expect(location.pathname).toBe(`/projects/${project.id}/issues`));
    const again = await screen.findByRole("link", { name: "Issue de la puerta de salida" });
    expect((within(screen.getByRole("table")).getAllByRole("row")[1] as HTMLElement).contains(again)).toBe(true);
  });
});
