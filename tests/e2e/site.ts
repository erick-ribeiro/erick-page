// Shared data for the end-to-end tests, derived from the same config the build uses.
import type { Page } from '@playwright/test';
import { LANGS, LAUNCH, SITE, NEUTRAL } from '../../src/site.config.mjs';

export { LANGS, LAUNCH, SITE, NEUTRAL };
export type Lang = keyof typeof LANGS;
export const LANG_KEYS = Object.keys(LANGS) as Lang[];

export const BEFORE_LAUNCH = new Date(Date.parse(LAUNCH) - 60 * 60 * 1000);
export const AFTER_LAUNCH = new Date(Date.parse(LAUNCH) + 60 * 1000);

/** The six real pages: home and article in each language. */
export const PAGES = LANG_KEYS.flatMap((lang) => [
  { lang, kind: 'home' as const, path: LANGS[lang].home },
  { lang, kind: 'article' as const, path: LANGS[lang].article },
]);

/** Opens a page with the clock frozen at a given instant (the article is date-gated). */
export async function openAt(page: Page, path: string, when: Date = AFTER_LAUNCH) {
  await page.clock.setFixedTime(when);
  const response = await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  return response;
}
