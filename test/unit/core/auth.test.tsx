import { act, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  completeCallback,
  isAllowedAuthorizationUrl,
  login,
  logout,
  RequireSession,
  SessionProvider,
  useSession,
} from "@/core/auth";
import { saveLoginIntent } from "@/core/login-intent";
import { challengeFor } from "@/core/pkce";
import { activeOrg, setActiveOrg } from "@/core/org";
import { cacheSize, setQueryData } from "@/core/query";
import { expireSession, peekReturnTo, sessionStatus, sessionTransport, startSession } from "@/core/session-store";
import { API, fakeFetch, json, resetCore, setupEnv, tokens } from "./helpers";

const me = { id: "u1", githubLogin: "demo", email: null, name: null, createdAt: "2026-01-01T00:00:00.000Z" };
const orgItem = { id: "o1", name: "Acme Demo", slug: "acme-demo", ownerUserId: "u1", plan: "free", createdAt: "", role: "developer" };

beforeEach(() => {
  setupEnv();
  resetCore();
  sessionStorage.clear();
  history.replaceState(null, "", "/");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("login", () => {
  it("only accepts GitHub https or same-origin authorization URLs", () => {
    expect(isAllowedAuthorizationUrl("https://github.com/login/oauth/authorize?x=1")).toBe(true);
    expect(isAllowedAuthorizationUrl(`${location.origin}/auth/callback?code=mock`)).toBe(true);
    expect(isAllowedAuthorizationUrl("http://github.com/login")).toBe(false);
    expect(isAllowedAuthorizationUrl("https://github.com.evil.test/")).toBe(false);
    expect(isAllowedAuthorizationUrl("javascript:alert(1)")).toBe(false);
  });

  it("starts OAuth, keeps state + returnTo (never tokens) and redirects", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...location, origin: location.origin, assign });
    const { calls } = fakeFetch([json(200, { authorizationUrl: "https://github.com/login/oauth/authorize", state: "st-1" })]);
    await login("/projects/p1");
    expect(calls[0]).toMatchObject({ method: "POST", url: `${API}/auth/github/start` });
    expect(assign).toHaveBeenCalledWith("https://github.com/login/oauth/authorize");
    const stored = sessionStorage.getItem("intelligence.login-intent") ?? "";
    const intent = JSON.parse(stored) as { codeVerifier: string };
    expect(intent).toEqual({ state: "st-1", codeVerifier: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/), returnTo: "/projects/p1" });
    // The API gets the challenge, never the verifier.
    expect(calls[0]!.body).toEqual({ codeChallenge: await challengeFor(intent.codeVerifier), codeChallengeMethod: "S256" });
  });
});

describe("completeCallback", () => {
  it("rejects a state this tab did not start", async () => {
    const { calls } = fakeFetch([]);
    saveLoginIntent({ state: "mine", codeVerifier: "v".repeat(43), returnTo: null });
    await expect(completeCallback("code", "other")).rejects.toMatchObject({ code: "state_mismatch" });
    expect(calls).toHaveLength(0);
  });

  it("exchanges the code, loads me and orgs and returns the stored path", async () => {
    saveLoginIntent({ state: "st", codeVerifier: "v".repeat(43), returnTo: "/projects/p9" });
    const { calls } = fakeFetch([json(200, tokens(1)), json(200, me), json(200, { items: [orgItem], nextCursor: null })]);
    await expect(completeCallback("c0de", "st")).resolves.toBe("/projects/p9");
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: `${API}/auth/github/exchange`,
      body: { code: "c0de", state: "st", codeVerifier: "v".repeat(43) },
    });
    expect(calls[0]!.headers.get("Authorization")).toBeNull();
    expect(calls[1]!.headers.get("Authorization")).toBe("Bearer access-1");
    expect(sessionStatus.value).toBe("authenticated");
    expect(activeOrg.value?.role).toBe("developer");
    expect(sessionStorage.getItem("intelligence.login-intent")).toBeNull();
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain("access-1");
  });
});

describe("logout", () => {
  it("revokes in the API and clears memory, cache and org", async () => {
    startSession(tokens(1));
    setActiveOrg({ ...orgItem, role: "owner" });
    setQueryData("org:o1:projects", 1);
    const { calls } = fakeFetch([json(200, { revoked: true })]);
    await logout();
    expect(calls[0]).toMatchObject({ method: "POST", url: `${API}/auth/logout` });
    expect(calls[0]!.headers.get("Authorization")).toBe("Bearer access-1");
    expect(sessionTransport.hasCredentials()).toBe(false);
    expect(sessionStatus.value).toBe("anonymous");
    expect(cacheSize()).toBe(0);
    expect(activeOrg.value).toBeNull();
  });

  it("clears locally even if the API call fails", async () => {
    startSession(tokens(1));
    fakeFetch([new TypeError("down")]);
    await logout();
    expect(sessionStatus.value).toBe("anonymous");
  });
});

describe("SessionProvider + RequireSession", () => {
  it("boots anonymous without in-memory tokens and redirects to /login keeping returnTo", async () => {
    history.replaceState(null, "", "/projects/p1/issues?status=open");
    fakeFetch([]);
    render(
      <SessionProvider>
        <RequireSession fallback={() => <p>comprobando</p>}>
          <p>secreto</p>
        </RequireSession>
      </SessionProvider>,
    );
    await waitFor(() => expect(location.pathname).toBe("/login"));
    expect(screen.queryByText("secreto")).toBeNull();
    expect(peekReturnTo()).toBe("/projects/p1/issues?status=open");
  });

  it("renders fallback until confirmed, then children", async () => {
    // Boot state: status "unknown" with tokens already in memory.
    sessionTransport.accept(tokens(1));
    expect(sessionStatus.value).toBe("unknown");
    const d = { resolve: (_: Response) => undefined as void };
    fakeFetch([
      () => new Promise<Response>((r) => (d.resolve = r)),
      json(200, { items: [orgItem], nextCursor: null }),
    ]);
    render(
      <SessionProvider>
        <RequireSession fallback={() => <p>comprobando</p>}>
          <p>secreto</p>
        </RequireSession>
      </SessionProvider>,
    );
    expect(screen.getByText("comprobando")).toBeTruthy();
    expect(screen.queryByText("secreto")).toBeNull();
    await act(async () => d.resolve(json(200, me)));
    await waitFor(() => expect(screen.getByText("secreto")).toBeTruthy());
  });

  it("redirects when the session expires while mounted", async () => {
    startSession(tokens(1));
    history.replaceState(null, "", "/settings");
    render(
      <RequireSession>
        <p>secreto</p>
      </RequireSession>,
    );
    expect(screen.getByText("secreto")).toBeTruthy();
    act(() => expireSession());
    await waitFor(() => expect(location.pathname).toBe("/login"));
    expect(screen.queryByText("secreto")).toBeNull();
  });

  it("useSession exposes me and status", async () => {
    saveLoginIntent({ state: "st", codeVerifier: "v".repeat(43), returnTo: null });
    fakeFetch([json(200, tokens(1)), json(200, me), json(200, { items: [], nextCursor: null })]);
    function Probe() {
      const s = useSession();
      return <p>{`${s.status}:${s.me?.githubLogin ?? "-"}`}</p>;
    }
    render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByText("anonymous:-")).toBeTruthy());
    await act(async () => {
      await completeCallback("c", "st");
    });
    expect(screen.getByText("authenticated:demo")).toBeTruthy();
  });
});
