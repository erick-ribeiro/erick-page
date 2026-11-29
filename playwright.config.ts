import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

/**
 * End-to-end tests against the built site (dist/), served locally.
 * Tests tagged @once check engine-independent things (SEO, links, accessibility, budgets)
 * and run on desktop Chromium only; everything else runs on four browser/device profiles.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `node scripts/serve.mjs ${PORT}`,
    url: `http://localhost:${PORT}/robots.txt`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grepInvert: /@once/ },
    { name: 'mobile-safari', use: { ...devices['iPhone 13'] }, grepInvert: /@once/ },
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] }, grepInvert: /@once/ },
  ],
});
