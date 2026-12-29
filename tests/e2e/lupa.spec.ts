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
      expect(url).toContain('-celular.');
    }
  }
});

test('narrow screens load the vertical figures, wide screens keep the horizontal ones', { tag: '@once' }, async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await openAt(page, LANGS.pt.home);
  await expect.poll(async () => page.locator('#harness figure img').evaluate((img: HTMLImageElement) => img.currentSrc)).toContain('harness-esteira-celular');
  await expect.poll(async () => page.locator('#playwright figure img').evaluate((img: HTMLImageElement) => img.currentSrc)).toContain('arquitetura-pilha-celular');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.reload();
  await expect.poll(async () => page.locator('#harness figure img').evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/harness-esteira(?:\.[0-9a-f]{8})?\.webp/);
  await expect.poll(async () => page.locator('#playwright figure img').evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/arquitetura-pilha(?:\.[0-9a-f]{8})?\.webp/);
  expect(await page.locator('#harness figure img').evaluate((img: HTMLImageElement) => img.currentSrc)).not.toContain('celular');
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
    const narrow = (page.viewportSize()?.width ?? 1280) <= 640;
    await expect(dialog.locator('img')).toHaveAttribute('src', narrow ? /harness-esteira-celular/ : /harness-esteira(?:\.[0-9a-f]{8})?\.(webp|png)/);
    await expect(dialog.locator('.lupa-fechar')).toBeFocused();
    const view = page.viewportSize()!;
    const box = await dialog.locator('img').boundingBox();
    expect(box, 'lightbox image box').toBeTruthy();
    expect(box!.x).toBeGreaterThanOrEqual(-1);
    expect(box!.y).toBeGreaterThanOrEqual(-1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(view.width + 1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(view.height + 1);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveJSProperty('open', false);
    await expect(link).toBeFocused();
  });
}

test('portrait lightbox shows the rotate hint, landscape hides it', { tag: '@once' }, async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await openAt(page, LANGS.pt.home);
  await page.locator('#harness a.ampliar').click();
  await expect(page.locator('.lupa-giro')).toBeVisible();
  await expect(page.locator('.lupa-giro')).toHaveText('Gire o celular para ver maior');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 874, height: 402 });
  await page.locator('#playwright a.ampliar').click();
  await expect(page.locator('.lupa-giro')).toBeHidden();
  const box = await page.locator('dialog.lupa img').boundingBox();
  expect(box!.width).toBeLessThanOrEqual(874);
  expect(box!.height).toBeLessThanOrEqual(402);
});

test('without JS the figure link still opens the image file', { tag: '@once' }, async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(LANGS.pt.home);
  const href = await page.locator('#harness a.ampliar').getAttribute('href');
  expect(href).toMatch(/^\/assets\/sketches\/harness-esteira\.[0-9a-f]{8}\.png$/);
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  await context.close();
});
