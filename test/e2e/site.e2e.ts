import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { PAGES } from "../../src/pages/meta";

const PATHS = [...Object.keys(PAGES), "/no-existe"];
const field = (page: Page) => page.getByRole("textbox", { name: /Correo/ });
const submit = (page: Page) => page.locator("main").getByRole("button", { name: "Registrar interés" });

for (const path of PATHS) {
  test(`${path} passes axe (WCAG 2.2 AA) and reflows`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    // 640px is 1280px at 200% zoom; 320px is the WCAG reflow width.
    for (const width of [640, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${width}px`).toBeLessThanOrEqual(0);
    }
  });
}

test("a visitor goes from the home page to a registered interest", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Conocer la idea" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Tres partes/ })).toBeFocused();
  await expect(page).toHaveTitle(PAGES["/producto"].title);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Roadmap" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /en qué orden/ })).toBeVisible();
  await page.locator("main").getByRole("link", { name: "Registrar interés" }).click();

  await field(page).fill("persona");
  await page.keyboard.press("Enter");
  await expect(field(page)).toHaveAttribute("aria-invalid", "true");
  await field(page).fill("caido@example.test");
  await submit(page).click();
  await expect(page.getByRole("alert")).toContainText("No pudimos guardar tu registro");
  await expect(field(page)).toHaveValue("caido@example.test");
  await field(page).fill("persona@example.test");
  await submit(page).click();
  await expect(page.getByRole("heading", { name: "Registramos tu interés" })).toBeFocused();
});

test("there is no product screen, and nothing is stored or sent to third parties", async ({ page, context }) => {
  const origins = new Set<string>();
  page.on("request", (r) => origins.add(new URL(r.url()).origin));
  for (const path of ["/login", "/projects", "/settings"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "Página no encontrada" })).toBeVisible();
  }
  await page.goto("/acceso-anticipado");
  await field(page).fill("persona@example.test");
  await submit(page).click();
  await expect(page.getByRole("heading", { name: "Registramos tu interés" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  expect(await context.cookies()).toEqual([]);
  expect([...origins]).toEqual([new URL(page.url()).origin]);
  expect(page.url()).not.toContain("persona");
});
