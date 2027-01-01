import { defineConfig, devices } from "@playwright/test";

/** E2E runs against the real static export (apps/web/out) served by a zero-dependency server. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:4173", trace: "retain-on-failure" },
  webServer: { command: "node apps/web/scripts/serve-out.mjs", port: 4173, reuseExistingServer: true, env: { PORT: "4173" } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
});
