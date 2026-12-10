import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatDuration, formatRelative } from "@/shared/format";
import { newIdempotencyKey } from "@/shared/idempotency";
import { parseQuery, withQuery } from "@/shared/useQueryParams";

describe("format", () => {
  it("formats durations compactly", () => {
    expect(formatDuration(850)).toBe("850 ms");
    expect(formatDuration(42_000)).toBe("42 s");
    expect(formatDuration(185_000)).toBe("3 min 05 s");
    expect(formatDuration(3_720_000)).toBe("1 h 02 min");
    expect(formatDuration(null)).toBe("");
    expect(formatDuration(-1)).toBe("");
  });

  it("formats dates with Intl and tolerates bad input", () => {
    const iso = "2026-12-09T12:00:00.000Z";
    expect(formatDate(iso)).toBe(new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(new Date(iso)));
    expect(formatDateTime(iso)).toContain(formatDate(iso));
    expect(formatDate("nope")).toBe("");
    expect(formatDate(null)).toBe("");
  });

  it("formats relative time in Spanish", () => {
    const now = Date.parse("2026-12-09T12:00:00.000Z");
    expect(formatRelative("2026-12-09T11:55:00.000Z", now)).toBe("hace 5 minutos");
    expect(formatRelative("2026-12-08T12:00:00.000Z", now)).toBe("ayer");
    expect(formatRelative("2026-12-09T11:59:50.000Z", now)).toBe("ahora");
  });
});

describe("idempotency keys", () => {
  it("are unique UUIDs", () => {
    const a = newIdempotencyKey();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newIdempotencyKey()).not.toBe(a);
  });
});

describe("query string helpers", () => {
  it("parses and patches", () => {
    expect(parseQuery("/p/1/issues?status=open&repo=r1")).toEqual({ status: "open", repo: "r1" });
    expect(withQuery("/p/1/issues?status=open", { status: null, q: "login fix" })).toBe("/p/1/issues?q=login+fix");
    expect(withQuery("/p", { status: "" })).toBe("/p");
  });
});
