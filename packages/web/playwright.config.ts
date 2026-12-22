import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test',
  reporter: 'list',
  retries: 0,
  // Chromium is Playwright's default browser, and the only one tested.
  use: { locale: 'en-US' },
});
