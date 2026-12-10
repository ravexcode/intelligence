import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginView } from "@/auth/LoginView";
import { SessionProvider } from "@/core/auth";
import { expireSession, setReturnTo, startSession } from "@/core/session-store";
import { API, apiError, fakeFetch, json, resetCore, setupEnv, tokens } from "../../unit/core/helpers";

function renderLogin() {
  return render(
    <SessionProvider>
      <LoginView />
    </SessionProvider>,
  );
}

beforeEach(() => {
  setupEnv();
  resetCore();
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, "", "/login");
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

describe("LoginView", () => {
  it("renders its own main, a focusable h1, the GitHub scopes and the title", async () => {
    fakeFetch([]);
    const { container } = renderLogin();
    const h1 = screen.getByRole("heading", { level: 1, name: "Entrar" });
    expect(h1.getAttribute("tabindex")).toBe("-1");
    expect(container.querySelector("main#main")).not.toBeNull();
    expect(screen.getByText("read:user")).toBeTruthy();
    expect(screen.getByText("user:email")).toBeTruthy();
    expect(container.querySelector('svg[data-mode="graphite"]')).not.toBeNull();
    await waitFor(() => expect(document.title).toBe("Entrar · Intelligence"));
  });

  it("starts OAuth: loading button, then leaves for GitHub", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...location, origin: location.origin, pathname: "/login", search: "", assign });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { calls } = fakeFetch([
      async () => {
        await gate;
        return json(200, { authorizationUrl: "https://github.com/login/oauth/authorize?client_id=x", state: "st-1" });
      },
    ]);
    renderLogin();
    const button = screen.getByRole("button", { name: "Entrar con GitHub" });
    await userEvent.click(button);
    await waitFor(() => expect(button.getAttribute("aria-busy")).toBe("true"));
    expect((button as HTMLButtonElement).disabled).toBe(true);
    release();
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://github.com/login/oauth/authorize?client_id=x"));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "POST", url: `${API}/auth/github/start` });
  });

  it("shows an error with its own text and lets the user try again", async () => {
    fakeFetch([apiError(503, "service_unavailable", { requestId: "req-login-1" })]);
    renderLogin();
    await userEvent.click(screen.getByRole("button", { name: "Entrar con GitHub" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("El servicio no está disponible ahora");
    expect(alert.textContent).toContain("req-login-1");
    expect(document.body.textContent).not.toContain("internal server text");
    const button = screen.getByRole("button", { name: "Entrar con GitHub" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
  });

  it("shows a notice when the session expired", () => {
    fakeFetch([]);
    expireSession();
    renderLogin();
    expect(screen.getByRole("status").textContent).toContain("Tu sesión expiró");
  });

  it("does not show the expired notice to anonymous visitors", async () => {
    fakeFetch([]);
    renderLogin();
    expect(screen.queryByText(/Tu sesión expiró/)).toBeNull();
  });

  it("redirects an authenticated user to the stored return path", async () => {
    fakeFetch([]);
    startSession(tokens(1));
    setReturnTo("/projects/p1/issues?status=open");
    renderLogin();
    await waitFor(() => expect(`${location.pathname}${location.search}`).toBe("/projects/p1/issues?status=open"));
    expect(screen.queryByRole("button", { name: "Entrar con GitHub" })).toBeNull();
  });

  it("redirects an authenticated user without return path to /projects", async () => {
    fakeFetch([]);
    startSession(tokens(1));
    renderLogin();
    await waitFor(() => expect(location.pathname).toBe("/projects"));
  });
});
