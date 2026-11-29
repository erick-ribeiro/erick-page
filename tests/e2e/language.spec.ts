// The site has no language switcher: the device language decides. These tests cover the
// in-browser fallback (navigator.languages); the server-side rule is covered by the unit tests.
import { test, expect } from '@playwright/test';
import { LANGS, AFTER_LAUNCH, BEFORE_LAUNCH, type Lang } from './site';

const DEVICES: Array<[string, Lang]> = [
  ['pt-BR', 'pt'],
  ['pt-PT', 'pt'],
  ['es-AR', 'es'],
  ['es-ES', 'es'],
  ['en-US', 'en'],
  ['fr-FR', 'en'],
  ['ja-JP', 'en'],
];

for (const [locale, lang] of DEVICES) {
  test.describe(`device in ${locale}`, () => {
    test.use({ locale });

    test(`opens the home page in ${lang}`, async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveURL(LANGS[lang].home);
      await expect(page.locator('html')).toHaveAttribute('lang', LANGS[lang].html);
    });

    test(`the shared article link opens the ${lang} article once it is out`, async ({ page }) => {
      await page.clock.setFixedTime(AFTER_LAUNCH);
      await page.goto('/textos/ia-em-qa-e-processo/?utm_source=linkedin');
      await expect(page).toHaveURL(`${LANGS[lang].article}?utm_source=linkedin`);
    });

    test(`the shared article link lands on the ${lang} home before launch`, async ({ page }) => {
      await page.clock.setFixedTime(BEFORE_LAUNCH);
      await page.goto('/textos/ia-em-qa-e-processo/');
      await expect(page).toHaveURL(LANGS[lang].home);
    });
  });
}

test.describe('a page in a given language stays in that language', () => {
  test.use({ locale: 'ja-JP' });

  for (const lang of Object.keys(LANGS) as Lang[]) {
    test(`${LANGS[lang].home} is not redirected`, async ({ page }) => {
      await page.goto(LANGS[lang].home);
      await expect(page).toHaveURL(LANGS[lang].home);
      await expect(page.locator('html')).toHaveAttribute('lang', LANGS[lang].html);
    });
  }
});

test('no language switcher anywhere', { tag: '@once' }, async ({ page }) => {
  for (const lang of Object.keys(LANGS) as Lang[]) {
    for (const path of [LANGS[lang].home, LANGS[lang].article]) {
      await page.clock.setFixedTime(AFTER_LAUNCH);
      await page.goto(path);
      const others = (Object.keys(LANGS) as Lang[]).filter((o) => o !== lang).map((o) => `/${o}/`);
      const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
      expect(hrefs.filter((h) => others.some((o) => h.startsWith(o))), path).toEqual([]);
    }
  }
});
