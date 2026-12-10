import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { openProject, openSection, signIn } from "./helpers";

async function settle(page: Page): Promise<void> {
  await expect(page.locator("main [aria-busy='true']")).toHaveCount(0);
}

async function expectAccessible(page: Page, view: string): Promise<void> {
  await settle(page);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${view}: ${v.id} ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

/** 1280px at 200% zoom is a 640px viewport; 320px is the WCAG reflow width. */
async function expectNoSideScroll(page: Page, view: string): Promise<void> {
  for (const width of [640, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${view} at ${width}px`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
}

test("every main view passes axe (WCAG 2.2 AA) and reflows", async ({ page }) => {
  test.setTimeout(120_000);
  const check = async (view: string) => {
    await expectAccessible(page, view);
    await expectNoSideScroll(page, view);
  };
  await page.goto("/login");
  await check("login");
  await signIn(page);
  await check("projects");
  await openProject(page);
  await check("project");
  await openSection(page, "Issues");
  await check("issues");
  await page.locator("main table a").first().click();
  await expect(page.getByRole("heading", { level: 2, name: "Historial" })).toBeVisible();
  await check("issue");
  await openSection(page, "Workflows");
  await check("workflows");
  await page.getByRole("table", { name: /^Runs de/ }).getByRole("link").first().click();
  await expect(page.getByRole("heading", { level: 2, name: "Pasos y registros" })).toBeVisible();
  await check("run");
  await openSection(page, "Revisiones");
  await check("reviews");
  await page.getByRole("row", { name: /Tu decisión/ }).getByRole("link").click();
  await expect(page.getByRole("heading", { level: 2, name: "Decisión" })).toBeVisible();
  await check("review");
  await openSection(page, "Servicios");
  await check("services");
  await openSection(page, "Actividad");
  await check("activity");
  await openSection(page, "Ajustes");
  await check("settings");
});

test("the review queue and the gate work with the keyboard alone", async ({ page }) => {
  await signIn(page);
  await openProject(page);
  await openSection(page, "Revisiones");
  await settle(page);
  const rows = page.getByRole("table").locator("tbody tr");
  await rows.first().focus();
  await page.keyboard.press("End");
  await expect(rows.last()).toBeFocused();
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 2, name: "Checks" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("typing in a filter keeps the focus in it", async ({ page }) => {
  await signIn(page);
  await openProject(page);
  await openSection(page, "Issues");
  await settle(page);
  const search = page.getByRole("searchbox", { name: "Buscar" });
  await search.click();
  await page.keyboard.type("formulario");
  await expect(search).toHaveValue("formulario");
  await expect(search).toBeFocused();
  await expect(page).toHaveURL(/q=formulario/);
});

test("no token reaches storage, cookies, the URL or the console", async ({ page, context }) => {
  const logs: string[] = [];
  page.on("console", (m) => logs.push(m.text()));
  await signIn(page);
  await openProject(page);
  await openSection(page, "Issues");
  await page.getByLabel("Estado").selectOption("open");
  await page.getByRole("button", { name: "Guardar filtros" }).click();
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  const everything = [stored, page.url(), JSON.stringify(await context.cookies()), ...logs].join("\n");
  expect(everything).not.toMatch(/mock-access-|int_rt_|Bearer /);
  expect(stored).toContain("intelligence.issue-filters");
});

test("the brand fonts load from this origin", async ({ page }) => {
  const fonts: string[] = [];
  page.on("request", (r) => r.resourceType() === "font" && fonts.push(new URL(r.url()).origin));
  await signIn(page);
  await openProject(page);
  await openSection(page, "Workflows");
  await settle(page);
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', "")).sort();
  });
  expect(loaded).toEqual(["Inter", "JetBrains Mono"]);
  expect(new Set(fonts)).toEqual(new Set([new URL(page.url()).origin]));
});
