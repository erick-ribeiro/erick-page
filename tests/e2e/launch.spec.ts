// The first article is already in the site but stays closed until launch day.
import { test, expect } from '@playwright/test';
import { LANGS, LAUNCH, LANG_KEYS } from './site';

const launch = Date.parse(LAUNCH);

for (const lang of LANG_KEYS) {
  test.describe(`${lang}`, () => {
    test('before launch: the list says "coming soon" and has no link to the article', async ({ page }) => {
      await page.clock.setFixedTime(launch - 1000);
      await page.goto(LANGS[lang].home);
      const item = page.locator('#textos li').first();
      await expect(item.locator('a')).toHaveCount(0);
      await expect(item.locator('.tag')).toHaveText(LANGS[lang].soon);
    });

    test('before launch: opening the article URL goes back to the home page', async ({ page }) => {
      await page.clock.setFixedTime(launch - 1000);
      await page.goto(LANGS[lang].article);
      await expect(page).toHaveURL(LANGS[lang].home);
    });

    test('at launch: the list links to the article, which opens', async ({ page }) => {
      await page.clock.setFixedTime(launch);
      await page.goto(LANGS[lang].home);
      const link = page.locator('#textos li').first().getByRole('link');
      await expect(link).toHaveAttribute('href', LANGS[lang].article);
      await link.click();
      await expect(page).toHaveURL(LANGS[lang].article);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    });

    test('the "coming soon" state flips while the page is open, on the next visit', async ({ page }) => {
      await page.clock.install({ time: launch - 5000 });
      await page.goto(LANGS[lang].home);
      await expect(page.locator('#textos li').first().locator('a')).toHaveCount(0);
      await page.clock.fastForward(10_000);
      await page.reload();
      await expect(page.locator('#textos li').first().getByRole('link')).toHaveAttribute('href', LANGS[lang].article);
    });
  });
}
