import { describe, expect, it } from "vitest";
import { cursorAt } from "@/shared";

describe("cursorAt", () => {
  it("is the next id, so `id < cursor` starts at the wanted one", () => {
    expect(cursorAt("0190f000-0000-7000-8000-0000000000ff")).toBe("0190f000-0000-7000-8000-000000000100");
  });
  it("rejects what is not a UUID", () => {
    expect(cursorAt("../../etc")).toBeNull();
    expect(cursorAt("0190f000-0000-7000-8000-ffffffffffff")).toBeNull();
  });
});
