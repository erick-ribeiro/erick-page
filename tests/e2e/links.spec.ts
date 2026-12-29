// Every link, image and stylesheet on every page resolves. External links are checked for
// shape (https, safe target) rather than fetched, so third-party outages cannot fail the build.
import { test, expect } from '@playwright/test';
import { PAGES, openAt } from './site';

for (const { path } of [...PAGES, { path: '/404.html' }]) {
  test(`${path}: internal links and assets resolve`, { tag: '@once' }, async ({ page, request }) => {
    await openAt(page, path);
    const refs = await page.evaluate(() => {
      const out: string[] = [];
      document.querySelectorAll<HTMLElement>('a[href], link[href], img[src], img[srcset], source[srcset]').forEach((el) => {
        const srcset = el.getAttribute('srcset');
        if (srcset) {
          for (const part of srcset.split(',')) {
            const url = part.trim().split(/\s+/)[0];
            if (url) out.push(url);
          }
        }
        const value = el.getAttribute('href') ?? el.getAttribute('src') ?? '';
        if (value) out.push(value);
      });
      return out;
    });
    const internal = [...new Set(refs.filter((r) => r.startsWith('/') && !r.startsWith('//')))];
    expect(internal.length).toBeGreaterThan(0);
    for (const ref of internal) {
      const res = await request.get(ref);
      expect(res.status(), `${path} -> ${ref}`).toBe(200);
    }
    const anchors = refs.filter((r) => r.startsWith('#') && r.length > 1);
    for (const a of anchors) await expect(page.locator(a), `${path} -> ${a}`).toHaveCount(1);
  });

  test(`${path}: external links are https and open safely`, { tag: '@once' }, async ({ page }) => {
    await openAt(page, path);
    const external = await page.locator('a[href^="http"]').evaluateAll((as) =>
      as.map((a) => ({ href: a.getAttribute('href')!, target: a.getAttribute('target'), rel: a.getAttribute('rel') ?? '' })),
    );
    for (const link of external) {
      expect(link.href, link.href).toMatch(/^https:\/\//);
      if (link.target === '_blank') expect(link.rel, link.href).toContain('noopener');
    }
  });
}

test('unknown URLs answer 404 with the site’s own page', { tag: '@once' }, async ({ page }) => {
  const res = await page.goto('/this-page-does-not-exist/');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('404');
  for (const home of ['/pt/', '/en/', '/es/']) await expect(page.locator(`a[href="${home}"]`)).toHaveCount(1);
});
