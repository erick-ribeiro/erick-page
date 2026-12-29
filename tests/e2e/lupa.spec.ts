// The two wide sketches open enlarged: a real link when JS is off, a dialog when it is on.
import { test, expect } from '@playwright/test';
import { LANGS, openAt } from './site';

const FIGURES = [
  { sel: '#harness a.ampliar', file: 'harness-esteira.png' },
  { sel: '#playwright a.ampliar', file: 'arquitetura-pilha.png' },
] as const;

test('figures keep a picture source for the 640 px swap, pointing at files that exist', { tag: '@once' }, async ({ page, request }) => {
  await openAt(page, LANGS.pt.home);
  for (const { sel } of FIGURES) {
    const sources = page.locator(`${sel} picture source[media="(max-width: 640px)"]`);
    await expect(sources).toHaveCount(2);
    const urls = await sources.evaluateAll((els) => els.map((el) => el.getAttribute('srcset') ?? ''));
    for (const url of urls) {
      expect(url.length).toBeGreaterThan(0);
      const res = await request.get(url.split(/\s+/)[0]);
      expect(res.status(), url).toBe(200);
    }
  }
});

for (const lang of ['pt', 'en', 'es'] as const) {
  test(`${lang}: tapping a figure opens the lightbox, Escape closes it and focus returns`, async ({ page }) => {
    await openAt(page, LANGS[lang].home);
    const link = page.locator('#harness a.ampliar');
    await link.scrollIntoViewIfNeeded();
    await link.click();
    const dialog = page.locator('dialog.lupa');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveJSProperty('open', true);
    await expect(dialog.locator('img')).toHaveAttribute('src', /harness-esteira/);
    await expect(dialog.locator('.lupa-fechar')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveJSProperty('open', false);
    await expect(link).toBeFocused();
  });
}

test('without JS the figure link still opens the image file', { tag: '@once' }, async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(LANGS.pt.home);
  const href = await page.locator('#harness a.ampliar').getAttribute('href');
  expect(href).toBe('/assets/sketches/harness-esteira.png');
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  await context.close();
});
