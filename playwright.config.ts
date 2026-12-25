import { defineConfig } from '@playwright/test';

/** Tests the built file exactly as a visitor opens it. Set CHROMIUM to use a browser that is already installed. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 2,
  reporter: 'list',
  use: { launchOptions: process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}, locale: 'en-US', viewport: { width: 1360, height: 850 } },
});
