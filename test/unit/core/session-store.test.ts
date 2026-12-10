import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  endSession,
  expireSession,
  sanitizeReturnTo,
  sessionStatus,
  sessionTransport,
  setReturnTo,
  startSession,
  takeReturnTo,
} from "@/core/session-store";
import { resetCore, setupEnv, tokens } from "./helpers";

describe("session-store", () => {
  let writes: string[];

  beforeEach(() => {
    setupEnv();
    resetCore();
    localStorage.clear();
    sessionStorage.clear();
    writes = [];
    const spy = (name: string) => (k: string) => writes.push(`${name}:${k}`);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string) {
      spy(this === localStorage ? "local" : "session")(k);
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("keeps tokens in memory only: no storage or cookie writes", () => {
    const cookieBefore = document.cookie;
    startSession(tokens(7));
    const h = new Headers();
    sessionTransport.applyAuth(h);
    expect(h.get("Authorization")).toBe("Bearer access-7");
    expect(sessionTransport.refreshBody()).toEqual({ refreshToken: "int_rt_7" });
    setReturnTo("/projects");
    expireSession();
    endSession();
    expect(writes).toEqual([]);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe(cookieBefore);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain("access-7");
  });

  it("moves through statuses", () => {
    expect(sessionStatus.value).toBe("unknown");
    startSession(tokens());
    expect(sessionStatus.value).toBe("authenticated");
    expireSession();
    expect(sessionStatus.value).toBe("expired");
    expect(sessionTransport.hasCredentials()).toBe(false);
    endSession();
    expect(sessionStatus.value).toBe("anonymous");
  });

  it("uses omit credentials for the bearer transport", () => {
    expect(sessionTransport.credentials).toBe("omit");
  });

  it("only remembers safe same-origin return paths", () => {
    expect(sanitizeReturnTo("/projects/1?x=1")).toBe("/projects/1?x=1");
    expect(sanitizeReturnTo("//evil.test/x")).toBeNull();
    expect(sanitizeReturnTo("https://evil.test")).toBeNull();
    expect(sanitizeReturnTo("/\\evil.test")).toBeNull();
    expect(sanitizeReturnTo("/login")).toBeNull();
    setReturnTo("/settings");
    expect(takeReturnTo()).toBe("/settings");
    expect(takeReturnTo()).toBeNull();
  });
});
