import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CallbackView } from "@/auth/CallbackView";
import { SessionProvider } from "@/core/auth";
import { saveLoginIntent } from "@/core/login-intent";
import { sessionStatus } from "@/core/session-store";
import { API, apiError, fakeFetch, json, resetCore, setupEnv, tokens } from "../../unit/core/helpers";

const CODE = "c0de-secret-value";
const STATE = "signed-state-value";
const me = { id: "u1", githubLogin: "demo", email: null, name: null, createdAt: "2026-01-01T00:00:00.000Z" };
const ownerOrg = {
  id: "0190a0b0-0000-7000-8000-000000000001",
  name: "Acme Demo",
  slug: "acme-demo",
  ownerUserId: "u1",
  plan: "free",
  createdAt: "2026-01-01T00:00:00.000Z",
  role: "owner",
};
const page = (items: unknown[]) => ({ items, nextCursor: null });

function renderCallback() {
  return render(
    <SessionProvider>
      <CallbackView />
    </SessionProvider>,
  );
}

function expectNoSecretsVisible() {
  expect(document.body.textContent).not.toContain(CODE);
  expect(document.body.textContent).not.toContain(STATE);
  expect(location.search).toBe("");
}

function expectNoTokensInStorage() {
  const dump = JSON.stringify({ ...sessionStorage, ...localStorage });
  expect(dump).not.toContain("access-1");
  expect(dump).not.toContain("int_rt_1");
}

beforeEach(() => {
  setupEnv();
  resetCore();
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, "", `/auth/callback?code=${CODE}&state=${STATE}`);
});
afterEach(async () => {
  // Unmount while fetch is still stubbed. Preact runs effect cleanups after the
  // next frame, so wait for it: no late request may reach the real fetch.
  cleanup();
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("CallbackView", () => {
  it("shows a loading state while the API confirms the login", async () => {
    saveLoginIntent({ state: STATE, codeVerifier: "v".repeat(43), returnTo: null });
    fakeFetch([() => new Promise<Response>(() => undefined)]);
    const { container } = renderCallback();
    expect(screen.getByRole("heading", { level: 1, name: "Entrando" }).getAttribute("tabindex")).toBe("-1");
    expect(screen.getByRole("status").textContent).toContain("Confirmando");
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    await waitFor(() => expect(document.title).toBe("Entrando · Intelligence"));
    expectNoSecretsVisible();
  });

  it("completes the login and goes to the stored return path when there are projects", async () => {
    saveLoginIntent({ state: STATE, codeVerifier: "v".repeat(43), returnTo: "/projects/p9/issues" });
    const { calls } = fakeFetch([
      json(200, tokens(1)),
      json(200, me),
      json(200, page([ownerOrg])),
      json(200, page([{ id: "p9" }])),
    ]);
    renderCallback();
    await waitFor(() => expect(location.pathname).toBe("/projects/p9/issues"));
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: `${API}/auth/github/exchange`,
      body: { code: CODE, state: STATE, codeVerifier: "v".repeat(43) },
    });
    expect(calls[3]!.url).toBe(`${API}/orgs/${ownerOrg.id}/projects?limit=1`);
    expect(sessionStatus.value).toBe("authenticated");
    expectNoTokensInStorage();
    expect(document.body.textContent).not.toContain(CODE);
  });

  it("sends a user without organizations to onboarding", async () => {
    saveLoginIntent({ state: STATE, codeVerifier: "v".repeat(43), returnTo: "/projects" });
    fakeFetch([json(200, tokens(1)), json(200, me), json(200, page([]))]);
    renderCallback();
    await waitFor(() => expect(location.pathname).toBe("/onboarding"));
    expectNoTokensInStorage();
  });

  it("sends an owner whose org has no projects to onboarding", async () => {
    saveLoginIntent({ state: STATE, codeVerifier: "v".repeat(43), returnTo: null });
    fakeFetch([json(200, tokens(1)), json(200, me), json(200, page([ownerOrg])), json(200, page([]))]);
    renderCallback();
    await waitFor(() => expect(location.pathname).toBe("/onboarding"));
  });

  it("rejects a state this tab did not start, without calling the API", async () => {
    saveLoginIntent({ state: "another-state", codeVerifier: "v".repeat(43), returnTo: null });
    const { calls } = fakeFetch([]);
    renderCallback();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("no se empezó en esta pestaña");
    expect(calls).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("No pudimos completar la entrada");
    expectNoSecretsVisible();
    expect(sessionStatus.value).not.toBe("authenticated");
  });

  it("handles a callback without code or state", async () => {
    history.replaceState(null, "", "/auth/callback");
    const { calls } = fakeFetch([]);
    renderCallback();
    expect((await screen.findByRole("alert")).textContent).toContain("Faltan datos de GitHub");
    expect(calls).toHaveLength(0);
  });

  it("handles a cancelled authorization in GitHub", async () => {
    history.replaceState(null, "", `/auth/callback?error=access_denied&state=${STATE}`);
    const { calls } = fakeFetch([]);
    renderCallback();
    expect((await screen.findByRole("alert")).textContent).toContain("se canceló");
    expect(calls).toHaveLength(0);
    expectNoSecretsVisible();
  });

  it("shows API errors with its own text and the request id, never the server message", async () => {
    saveLoginIntent({ state: STATE, codeVerifier: "v".repeat(43), returnTo: null });
    fakeFetch([apiError(401, "unauthenticated", { requestId: "req-cb-1" })]);
    renderCallback();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("GitHub no confirmó el inicio de sesión");
    expect(alert.textContent).toContain("req-cb-1");
    expect(document.body.textContent).not.toContain("internal server text");
    expectNoSecretsVisible();
    expectNoTokensInStorage();
  });

  it("shows a service error when GitHub is unavailable", async () => {
    saveLoginIntent({ state: STATE, codeVerifier: "v".repeat(43), returnTo: null });
    // GET is retried on 503 (core/api.ts): every attempt fails.
    fakeFetch([], () => apiError(503, "service_unavailable"));
    renderCallback();
    expect((await screen.findByRole("alert")).textContent).toContain("El servicio no está disponible ahora");
  });

  it("'Volver a entrar' goes to /login", async () => {
    history.replaceState(null, "", "/auth/callback");
    fakeFetch([]);
    renderCallback();
    await userEvent.click(await screen.findByRole("button", { name: "Volver a entrar" }));
    await waitFor(() => expect(location.pathname).toBe("/login"));
  });
});
