// App tests: a real Chrome at phone size runs the built site (_site/).
// Locally: `node build-index.mjs && sh scripts/assemble-site.sh && npx playwright test`
// (set CHROME_PATH to use an installed Chrome instead of `npx playwright install chromium`).
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/app",
  timeout: 20_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    viewport: { width: 390, height: 780 },
    serviceWorkers: "block",   // only the offline test turns them on
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  // A plain local server, for the offline test (service workers need a real server)
  webServer: {
    command: "python3 -m http.server 4173 --directory _site",
    url: "http://localhost:4173/index.html",
    reuseExistingServer: !process.env.CI,
    stdout: "ignore",
    stderr: "ignore",
  },
});
