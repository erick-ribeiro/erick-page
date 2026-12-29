// The English and Spanish pages must not show Portuguese left behind by the translation.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { extract } from '../../scripts/i18n.mjs';
import { LANGS, openAt } from './site';

const source = fs.readFileSync(new URL('../../src/pages/home.pt.html', import.meta.url), 'utf8');
const { units } = extract(source);
const plain = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

for (const lang of ['en', 'es'] as const) {
  const dict: Record<string, string> = JSON.parse(fs.readFileSync(new URL(`../../src/i18n/home.${lang}.json`, import.meta.url), 'utf8'));
  // Portuguese sentences that the translation changed: none of them may appear on the page.
  const portuguese = units
    .filter((u) => u.kind !== 'label' && plain(dict[u.key]) !== plain(u.pt) && plain(u.pt).length >= 12)
    .map((u) => plain(u.pt));

  test(`${lang}: no Portuguese text left on the home page or in its screen-reader labels`, { tag: '@once' }, async ({ page }) => {
    await openAt(page, LANGS[lang].home);
    // innerText skips closed <details>; textContent still sees the full original copy in the HTML.
    const visible = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    const allText = ((await page.locator('body').textContent()) ?? '').replace(/\s+/g, ' ');
    const labels = await page.locator('[aria-label], img[alt]').evaluateAll((els) =>
      els.map((e) => e.getAttribute('aria-label') ?? e.getAttribute('alt') ?? '').join(' | '),
    );
    const head = [await page.title(), await page.locator('meta[name="description"]').getAttribute('content')].join(' | ');
    const leftovers = portuguese.filter((pt) => visible.includes(pt) || allText.includes(pt) || labels.includes(pt) || head.includes(pt));
    expect(leftovers).toEqual([]);
  });

  test(`${lang}: the article is fully translated`, { tag: '@once' }, async ({ page }) => {
    await openAt(page, LANGS[lang].article);
    const pt = fs.readFileSync(new URL('../../src/articles/pt.html', import.meta.url), 'utf8');
    // Bibliographic entries keep original titles and authors in every language.
    const sentences = [...pt.matchAll(/<(p|h2|li)>([\s\S]*?)<\/\1>/g)]
      .filter((m) => !/<a\s[^>]*href="https:\/\//.test(m[2]))
      .map((m) => plain(m[2]))
      .filter((s) => s.length >= 25);
    const visible = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    expect(sentences.length).toBeGreaterThan(20);
    expect(sentences.filter((s) => visible.includes(s))).toEqual([]);
  });
}
