import { defineConfig } from "@playwright/test";

const isWindows = process.platform === "win32";
const baseURL = process.env.LAYAM_E2E_URL || `http://127.0.0.1:${isWindows ? 1420 : 1433}`;

export default defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  use: {
    baseURL,
    browserName: "chromium",
    channel: isWindows && !process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? "msedge" : undefined,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
      args: ["--autoplay-policy=no-user-gesture-required"],
    },
  },
  // Playwright leaves Vite's child process running on Windows. Use the existing
  // development server there; CI starts its own server on other platforms.
  webServer: isWindows || process.env.LAYAM_E2E_URL ? undefined : {
    command: "node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port 1433 --strictPort",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
