// No horizontal scrolling from a small phone to a wide desktop, in every language.
import { test, expect } from '@playwright/test';
import { PAGES, openAt } from './site';

const WIDTHS = [320, 360, 375, 402, 414, 430, 600, 759, 760, 1024, 1079, 1080, 1440, 1920];

for (const { path } of PAGES) {
  test(`${path}: no horizontal scroll at any width`, async ({ page, isMobile }) => {
    await openAt(page, path);
    const widths = isMobile ? [page.viewportSize()!.width] : WIDTHS;
    const overflowing: string[] = [];
    for (const width of widths) {
      if (!isMobile) await page.setViewportSize({ width, height: 900 });
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (extra > 0) overflowing.push(`${width}px: ${extra}px too wide`);
    }
    expect(overflowing).toEqual([]);
  });
}

test('the article diagram swaps to the tall version on narrow screens', async ({ page, isMobile }) => {
  await openAt(page, '/en/ai-in-qa-is-a-process/');
  const src = await page.locator('figure img').evaluate((img: HTMLImageElement) => img.currentSrc);
  const narrow = (page.viewportSize()?.width ?? 1280) <= 700;
  expect(src).toMatch(narrow || isMobile ? /diagrama-harness-celular-en(?:\.[0-9a-f]{8})?\.png/ : /diagrama-harness-en(?:\.[0-9a-f]{8})?\.png/);
});
