import { afterEach, describe, expect, it, vi } from "vitest";
import { emailError, submitInterest } from "@/core/forms";

const URL_ = "https://api.example.test/x";
const live = () => new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

describe("emailError", () => {
  it("accepts an address, with spaces around it", () => {
    expect(emailError(" persona@example.test ")).toBeNull();
  });
  it.each(["", "  ", "persona", "persona@", "persona@example", "a b@example.test", `${"a".repeat(250)}@example.test`])("rejects %j", (v) => {
    expect(emailError(v)).not.toBeNull();
  });
});

describe("submitInterest", () => {
  it("sends only the trimmed email, without credentials", async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    await expect(submitInterest(URL_, " persona@example.test ", live())).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith(
      URL_,
      expect.objectContaining({ method: "POST", credentials: "omit", body: '{"email":"persona@example.test"}' }),
    );
  });

  it.each([
    [400, "invalid"],
    [422, "invalid"],
    [429, "rate_limited"],
    [404, "unavailable"],
    [503, "unavailable"],
  ])("maps %i to %s", async (status, error) => {
    vi.stubGlobal("fetch", async () => new Response("internal detail", { status }));
    await expect(submitInterest(URL_, "persona@example.test", live())).resolves.toEqual({ ok: false, error });
  });

  it("reports a network failure, and rejects only when the visitor leaves", async () => {
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    await expect(submitInterest(URL_, "persona@example.test", live())).resolves.toEqual({ ok: false, error: "network" });
    await expect(submitInterest(URL_, "persona@example.test", AbortSignal.abort())).rejects.toThrow();
  });
});
