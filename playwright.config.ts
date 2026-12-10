import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  // Each test starts its own browser.
  workers: 3,
  fullyParallel: true,
  timeout: 30_000,
  use: { trace: 'retain-on-failure' },
  webServer: { command: 'node tests/server.mjs', url: 'http://localhost:4787/health', reuseExistingServer: true },
});
