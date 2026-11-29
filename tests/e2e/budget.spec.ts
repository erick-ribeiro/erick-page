// Performance budgets: what each page downloads from this site, and how fast it becomes usable.
import { test, expect } from '@playwright/test';
import { PAGES, openAt } from './site';

const KB = 1024;
const BUDGET = {
  home: { html: 200 * KB, total: 350 * KB },
  article: { html: 20 * KB, total: 300 * KB },
};

for (const { kind, path } of PAGES) {
  test(`${path}: stays within its weight budget`, { tag: '@once' }, async ({ page, baseURL }) => {
    const sizes = new Map<string, number>();
    page.on('response', async (res) => {
      if (!res.url().startsWith(baseURL!)) return;
      const body = await res.body().catch(() => Buffer.alloc(0));
      sizes.set(res.url(), body.length);
    });
    await openAt(page, path);
    await page.waitForLoadState('networkidle');
    const html = sizes.get(new URL(path, baseURL).href) ?? 0;
    const total = [...sizes.values()].reduce((a, b) => a + b, 0);
    expect(html, 'HTML size').toBeLessThanOrEqual(BUDGET[kind].html);
    expect(total, `everything from the site: ${[...sizes.keys()].join(', ')}`).toBeLessThanOrEqual(BUDGET[kind].total);
  });

  test(`${path}: no render-blocking script and no layout shift`, { tag: '@once' }, async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await openAt(page, path);
    await page.waitForLoadState('networkidle');
    const external = await page.locator('script[src]').count();
    expect(external, 'external scripts').toBe(0);
    const cls = await page.evaluate(() => (window as any).__cls as number);
    expect(cls, 'cumulative layout shift').toBeLessThan(0.1);
  });
}
