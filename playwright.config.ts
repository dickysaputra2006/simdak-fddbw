import { defineConfig, devices } from "@playwright/test";

const devCommand =
  process.platform === "win32" ? "pnpm.cmd exec next dev -p 3100" : "pnpm exec next dev -p 3100";
const localChannel = process.env.CI ? undefined : "msedge";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3100",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: {
        ...devices["Desktop Chrome"],
        channel: localChannel,
        viewport: { width: 1280, height: 720 },
      },
    },
    {
      name: "mobile-chromium",
      use: {
        ...devices["Pixel 7"],
        channel: localChannel,
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: {
    command: devCommand,
    url: "http://localhost:3100",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATA_SOURCE: "mock",
      DEMO_MODE: "true",
      MOCK_SEED_MODE: "demo",
      NEXT_DIST_DIR: ".next-e2e",
    },
  },
});
