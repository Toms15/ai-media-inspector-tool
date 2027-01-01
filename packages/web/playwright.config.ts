import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test',
  // The others are Vitest's.
  testMatch: '*.spec.ts',
  reporter: 'list',
  retries: 0,
  // Chromium is Playwright's default browser, and the only one tested.
  use: { locale: 'en-US' },
});
