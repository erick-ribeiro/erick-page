// What search engines and link previews (LinkedIn, Slack, WhatsApp) read from each page.
import { test, expect, type APIRequestContext } from '@playwright/test';
import { PAGES, LANGS, LANG_KEYS, SITE, NEUTRAL, openAt } from './site';

/** Reads width and height from a PNG header. */
function pngSize(buf: Buffer) {
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
const local = (url: string) => url.replace(SITE, '');
async function get(request: APIRequestContext, path: string) {
  const res = await request.get(path);
  expect(res.status(), path).toBe(200);
  return res;
}

for (const { lang, kind, path } of PAGES) {
  test(`${path}: title, description, canonical and language`, { tag: '@once' }, async ({ page }) => {
    await openAt(page, path);
    await expect(page.locator('html')).toHaveAttribute('lang', LANGS[lang].html);
    const title = await page.title();
    expect(title.length, title).toBeGreaterThan(10);
    expect(title.length, title).toBeLessThanOrEqual(70);
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(description?.length ?? 0, description ?? '').toBeGreaterThanOrEqual(50);
    expect(description?.length ?? 0, description ?? '').toBeLessThanOrEqual(160);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE}${path}`);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  });

  test(`${path}: hreflang lists all three versions and the neutral URL as x-default`, { tag: '@once' }, async ({ page }) => {
    await openAt(page, path);
    const links = await page
      .locator('link[rel="alternate"][hreflang]')
      .evaluateAll((ls) => Object.fromEntries(ls.map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')])));
    const neutral = Object.keys(NEUTRAL).find((p) => NEUTRAL[p] === kind);
    expect(links).toEqual({
      ...Object.fromEntries(LANG_KEYS.map((k) => [LANGS[k].html, `${SITE}${LANGS[k][kind]}`])),
      'x-default': `${SITE}${neutral}`,
    });
  });

  test(`${path}: link preview card (Open Graph) with a 1200×630 image that exists`, { tag: '@once' }, async ({ page, request }) => {
    await openAt(page, path);
    const og = await page
      .locator('meta[property^="og:"], meta[name^="twitter:"]')
      .evaluateAll((ms) => Object.fromEntries(ms.map((m) => [m.getAttribute('property') ?? m.getAttribute('name'), m.getAttribute('content')])));
    expect(og['og:url']).toBe(`${SITE}${path}`);
    expect(og['og:locale']).toBe(LANGS[lang].og);
    expect(og['og:title']?.length).toBeGreaterThan(10);
    expect(og['og:description']?.length).toBeGreaterThan(30);
    expect(og['twitter:card']).toBe('summary_large_image');
    expect(og['og:image']).toMatch(new RegExp(`^${SITE}/assets/og/.+-${lang}\\.[0-9a-f]{8}\\.png$`));
    const image = await get(request, local(og['og:image']!));
    expect(pngSize(await image.body())).toEqual({ width: 1200, height: 630 });
  });
}

test('neutral pages are not indexed and point to every language', { tag: '@once' }, async ({ request }) => {
  for (const [path, kind] of Object.entries(NEUTRAL)) {
    const html = await (await get(request, path)).text();
    expect(html).toContain('<meta name="robots" content="noindex">');
    for (const k of LANG_KEYS) expect(html).toContain(`href="${LANGS[k][kind]}"`);
  }
});

test('sitemap lists the six pages, each with its alternates, and robots.txt points to it', { tag: '@once' }, async ({ request }) => {
  const robots = await (await get(request, '/robots.txt')).text();
  expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  const xml = await (await get(request, '/sitemap.xml')).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => local(m[1]));
  expect(locs.sort()).toEqual(PAGES.map((p) => p.path).sort());
  expect((xml.match(/<xhtml:link /g) || []).length).toBe(PAGES.length * LANG_KEYS.length);
  for (const loc of locs) await get(request, loc);
});

test('favicon and touch icon are served', { tag: '@once' }, async ({ page, request }) => {
  await get(request, '/favicon.ico');
  expect(pngSize(await (await get(request, '/apple-touch-icon.png')).body())).toEqual({ width: 180, height: 180 });
  await openAt(page, '/en/');
  const icon32 = await page.locator('link[rel="icon"][sizes="32x32"]').getAttribute('href');
  expect(icon32).toMatch(/^\/assets\/icons\/favicon-32\.[0-9a-f]{8}\.png$/);
  expect(pngSize(await (await get(request, icon32!)).body())).toEqual({ width: 32, height: 32 });
  const hashedTouch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect(hashedTouch).toMatch(/^\/apple-touch-icon\.[0-9a-f]{8}\.png$/);
  expect(pngSize(await (await get(request, hashedTouch!)).body())).toEqual({ width: 180, height: 180 });
});
