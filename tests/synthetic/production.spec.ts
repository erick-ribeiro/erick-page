// Runs against the live site. It exercises the Cloudflare function (which the local server does not
// run), so language negotiation and the launch gate are tested here end to end, over real HTTP.
import { test, expect } from '@playwright/test';
import { LANGS, LAUNCH, NEUTRAL } from '../../src/site.config.mjs';

type Lang = keyof typeof LANGS;
const LANG_KEYS = Object.keys(LANGS) as Lang[];
const launched = () => Date.now() >= Date.parse(LAUNCH);

test('home page answers in each language, fast', async ({ request }) => {
  for (const lang of LANG_KEYS) {
    const started = Date.now();
    const res = await request.get(LANGS[lang].home);
    expect(res.status(), LANGS[lang].home).toBe(200);
    expect(await res.text()).toContain(`<html lang="${LANGS[lang].html}">`);
    expect(Date.now() - started, `${LANGS[lang].home} response time`).toBeLessThan(3000);
  }
});

test('neutral URLs follow the Accept-Language header, English by default', async ({ request }) => {
  const cases: Array<[string | undefined, Lang]> = [
    ['pt-BR,pt;q=0.9', 'pt'],
    ['es-AR,es;q=0.9', 'es'],
    ['en-US', 'en'],
    ['fr-FR', 'en'],
    [undefined, 'en'],
  ];
  for (const [header, lang] of cases) {
    const res = await request.get('/', { headers: header ? { 'Accept-Language': header } : {}, maxRedirects: 0 });
    expect(res.status(), `/ with ${header}`).toBe(302);
    expect(res.headers()['location']).toBe(LANGS[lang].home);
    expect(res.headers()['vary']).toContain('Accept-Language');
  }
});

test('the article is held back until launch, then open in every language', async ({ request }) => {
  const neutral = Object.keys(NEUTRAL).find((p) => NEUTRAL[p] === 'article')!;
  for (const lang of LANG_KEYS) {
    const direct = await request.get(LANGS[lang].article, { maxRedirects: 0 });
    const shared = await request.get(neutral, { headers: { 'Accept-Language': LANGS[lang].html }, maxRedirects: 0 });
    expect(shared.status()).toBe(302);
    if (launched()) {
      expect(direct.status(), LANGS[lang].article).toBe(200);
      expect(shared.headers()['location']).toBe(LANGS[lang].article);
    } else {
      expect(direct.status(), LANGS[lang].article).toBe(302);
      expect(direct.headers()['location']).toBe(LANGS[lang].home);
      expect(shared.headers()['location']).toBe(LANGS[lang].home);
    }
  }
});

test('link previews, icons, sitemap and 404 are served', async ({ request }) => {
  for (const lang of LANG_KEYS) {
    const html = await (await request.get(LANGS[lang].home)).text();
    const image = /<meta property="og:image" content="https:\/\/[^/]+([^"]+)"/.exec(html)?.[1];
    expect(image, `${lang} og:image`).toBeTruthy();
    const res = await request.get(image!);
    expect(res.status(), image).toBe(200);
    expect(res.headers()['content-type']).toBe('image/png');
  }
  for (const path of ['/favicon.ico', '/apple-touch-icon.png', '/robots.txt', '/sitemap.xml']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
  expect((await request.get('/this-page-does-not-exist/')).status()).toBe(404);
});

test('security headers are set', async ({ request }) => {
  const headers = (await request.get(LANGS.en.home)).headers();
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
});

test('HTML is revalidated and fingerprinted assets can be cached for a long time', async ({ request }) => {
  const home = await request.get(LANGS.pt.home);
  expect(home.status()).toBe(200);
  expect(home.headers()['cache-control'] ?? '').toMatch(/no-cache/);
  const html = await home.text();
  const hashed = /\/assets\/sketches\/harness-esteira-celular\.[0-9a-f]{8}\.webp/.exec(html)?.[0];
  expect(hashed, 'fingerprinted mobile sketch in HTML').toBeTruthy();
  const asset = await request.get(hashed!);
  expect(asset.status(), hashed).toBe(200);
  expect(asset.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
});

test('a real browser renders the home page with no errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(LANGS.en.home);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Erick Ribeiro');
  await expect(page.locator('#harness figure')).toBeVisible();
  await expect(page.locator('#harness .resumo')).toBeVisible();
  await expect(page.locator('#harness details.ler p').first()).toBeHidden();
  expect(await page.content()).toContain('An orchestrator skill knows the life cycle of a test task');
  expect(await page.content()).toContain('At Atlas, I rolled out tests that walk the user’s path through the critical payment flows');
  expect(errors).toEqual([]);
});
