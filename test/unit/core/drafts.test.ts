import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearLocalSession } from "@/core/auth";
import { createDraftStore, restoreDrafts, stashDrafts, takeStashedDrafts } from "@/core/drafts";
import { tokens } from "./helpers";
import { startSession } from "@/core/session-store";

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  clearLocalSession();
  vi.unstubAllGlobals();
});

describe("drafts across the login round trip", () => {
  it("restores for the same user and leaves nothing in storage", () => {
    const store = createDraftStore<string>("t.same", "");
    store.save("a", "texto ficticio");
    stashDrafts("u1", "o1");
    store.reset();
    const stash = takeStashedDrafts("u1");
    expect(stash?.orgId).toBe("o1");
    restoreDrafts(stash?.drafts ?? {});
    expect(store.peek("a")).toBe("texto ficticio");
    expect(sessionStorage.length).toBe(0);
  });

  it("drops the stash of another user", () => {
    createDraftStore<string>("t.other", "").save("a", "privado");
    stashDrafts("u1", "o1");
    expect(takeStashedDrafts("u2")).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it("waits for a domain that loads later", () => {
    restoreDrafts({ "t.late": { a: "después" } });
    expect(createDraftStore<string>("t.late", "").peek("a")).toBe("después");
  });

  it("logout removes the stash, and no token is ever written", () => {
    startSession(tokens(7));
    createDraftStore<string>("t.logout", "").save("a", "x");
    stashDrafts("u1", "o1");
    expect(JSON.stringify({ ...sessionStorage })).not.toMatch(/access-7|int_rt_/);
    clearLocalSession();
    expect(sessionStorage.length).toBe(0);
  });
});
