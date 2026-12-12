import { render, screen } from "@testing-library/preact";
import type { ComponentType } from "preact";
import { describe, expect, it } from "vitest";
import { HomePage } from "@/pages/home/HomePage";
import { PrivacyPage } from "@/pages/legal/PrivacyPage";
import { TermsPage } from "@/pages/legal/TermsPage";
import { metaFor, NOT_FOUND, PAGES } from "@/pages/meta";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { EarlyAccessPage } from "@/pages/acceso-anticipado/EarlyAccessPage";
import { ProductPage } from "@/pages/producto/ProductPage";
import { RoadmapPage } from "@/pages/roadmap/RoadmapPage";

const ALL: [string, ComponentType][] = [
  ["/", HomePage],
  ["/producto", ProductPage],
  ["/roadmap", RoadmapPage],
  ["/acceso-anticipado", EarlyAccessPage],
  ["/privacidad", PrivacyPage],
  ["/terminos", TermsPage],
  ["/404", NotFoundPage],
];

describe.each(ALL)("%s", (_path, Page) => {
  it("has one h1, at most one primary action, and only links that exist", () => {
    const { container } = render(<Page />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(container.querySelectorAll(".ds-button--primary").length).toBeLessThanOrEqual(1);
    for (const a of container.querySelectorAll("a")) expect(Object.keys(PAGES)).toContain(a.getAttribute("href"));
  });

  it("promises no date, price or availability", () => {
    const { container } = render(<Page />);
    expect(container.textContent).not.toMatch(/\b20\d\d\b|[$€]\s?\d|\bMXN\b|\bUSD\b|ya disponible|garantizado/i);
  });
});

it("every page has its own title and description, and unknown paths are not found", () => {
  const metas = Object.values(PAGES);
  expect(new Set(metas.map((m) => m.title)).size).toBe(metas.length);
  expect(new Set(metas.map((m) => m.description)).size).toBe(metas.length);
  for (const m of metas) expect(m.description.length).toBeLessThanOrEqual(160);
  expect(metaFor("/producto/?a=1")).toBe(PAGES["/producto"]);
  expect(metaFor("/login")).toBe(NOT_FOUND);
});
