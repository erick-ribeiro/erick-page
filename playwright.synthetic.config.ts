import { defineConfig } from '@playwright/test';

/**
 * Synthetic monitoring: the same checks a visitor depends on, run against the live site on a
 * schedule (see .github/workflows/synthetic.yml). Point it elsewhere with SITE_URL.
 */
export default defineConfig({
  testDir: 'tests/synthetic',
  retries: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report-synthetic' }]] : 'list',
  use: {
    baseURL: process.env.SITE_URL ?? 'https://erick.page',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'production' }],
});
