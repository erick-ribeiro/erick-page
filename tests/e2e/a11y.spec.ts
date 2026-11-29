// WCAG 2.1 A and AA checks with axe-core on every page, plus a few things axe cannot judge.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { PAGES, openAt } from './site';

const TARGETS = [...PAGES.map((p) => p.path), '/404.html'];

for (const path of TARGETS) {
  test(`${path} has no WCAG 2.1 AA violations`, { tag: '@once' }, async ({ page }) => {
    await openAt(page, path);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const summary = results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0]?.target}`);
    expect(summary).toEqual([]);
  });
}

for (const { path } of PAGES) {
  test(`${path}: one h1 and headings in order`, { tag: '@once' }, async ({ page }) => {
    await openAt(page, path);
    await expect(page.locator('h1')).toHaveCount(1);
    const levels = await page.locator('h1, h2, h3, h4').evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
    levels.forEach((level, i) => {
      if (i > 0) expect(level - levels[i - 1], `heading jumps from h${levels[i - 1]} to h${level}`).toBeLessThanOrEqual(1);
    });
  });
}

test('keyboard: the skip link is the first stop and moves focus to the content', { tag: '@once' }, async ({ page }) => {
  await openAt(page, '/en/');
  await page.keyboard.press('Tab');
  const skip = page.locator(':focus');
  await expect(skip).toHaveAttribute('href', '#conteudo');
  await expect(skip).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#conteudo$/);
});

test('every sketch is described for screen readers or hidden from them', { tag: '@once' }, async ({ page }) => {
  for (const { path } of PAGES.filter((p) => p.kind === 'home')) {
    await openAt(page, path);
    const unlabeled = await page.locator('svg').evaluateAll((svgs) =>
      svgs
        .filter((s) => !s.closest('[aria-hidden="true"]') && s.getAttribute('aria-hidden') !== 'true')
        .filter((s) => !s.getAttribute('aria-label') && !s.closest('[role="img"][aria-label]'))
        .map((s) => s.outerHTML.slice(0, 80)),
    );
    expect(unlabeled, path).toEqual([]);
  }
});
