import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: "http://127.0.0.1:3100",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : undefined,
  },
  webServer: {
    command: "pnpm e2e:server",
    url: "http://127.0.0.1:3100/api/health",
    env: { BETTER_AUTH_URL: "http://127.0.0.1:3100" },
    reuseExistingServer: false,
    timeout: 120000,
  },
});
