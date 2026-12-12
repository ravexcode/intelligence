import { expect, test } from "@playwright/test";
import { PAGES } from "../../src/pages/meta";

/**
 * Visual regression: one full-page baseline per page at desktop and mobile width.
 * Baselines live in test/e2e/__screenshots__. After an intended visual change, run
 * `bun run test:visual:update` and review the new images before committing them.
 */
const PATHS = [...Object.keys(PAGES), "/no-existe"];
const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
] as const;

for (const viewport of VIEWPORTS) {
  for (const path of PATHS) {
    const slug = path === "/" ? "inicio" : path.slice(1);
    test(`${path} looks the same at ${viewport.name} width`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`${slug}-${viewport.name}.png`, { fullPage: true });
    });
  }
}
