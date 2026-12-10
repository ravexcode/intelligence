import { describe, expect, it } from "vitest";
import { challengeFor, createPkce } from "@/core/pkce";

describe("PKCE", () => {
  it("matches the RFC 7636 appendix B example", async () => {
    await expect(challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).resolves.toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });

  it("creates a different pair each time, in the format the API accepts", async () => {
    const [a, b] = [await createPkce(), await createPkce()];
    expect(a.verifier).not.toBe(b.verifier);
    expect(a.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
