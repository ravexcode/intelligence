import { defineConfig } from "@playwright/test";

/** Browser tests against the mock API (`bun run dev:mock`). Uses the installed Chrome. */
export default defineConfig({
  testDir: "test/e2e",
  testMatch: "*.e2e.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
  expect: { toHaveScreenshot: { animations: "disabled", caret: "hide", maxDiffPixelRatio: 0.01 } },
  use: { baseURL: "http://localhost:5174", channel: "chrome", locale: "es-MX", trace: "retain-on-failure" },
  webServer: {
    command: "bun run dev:mock --port 5174",
    url: "http://localhost:5174",
    reuseExistingServer: false,
  },
});
