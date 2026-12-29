// Built pages must point at content-hashed assets, and those files must exist.
import { test, expect } from '@playwright/test';
import { PAGES, LANGS, openAt } from './site';

const HASHED = /\.[0-9a-f]{8}\.(png|webp|ico)$/;
const LOCAL_ASSET = /^\/(?:assets\/|favicon|apple-touch-icon)/;

test('every home and article page references fingerprinted local assets', { tag: '@once' }, async ({ page, request }) => {
  for (const { path } of PAGES) {
    await openAt(page, path);
    const refs = await page.evaluate(() => {
      const out: string[] = [];
      document.querySelectorAll<HTMLElement>('a[href], link[href], img[src], img[srcset], source[srcset], meta[property="og:image"]').forEach((el) => {
        const srcset = el.getAttribute('srcset');
        if (srcset) {
          for (const part of srcset.split(',')) {
            const url = part.trim().split(/\s+/)[0];
            if (url) out.push(url);
          }
        }
        const value = el.getAttribute('href') ?? el.getAttribute('src') ?? el.getAttribute('content') ?? '';
        if (value) out.push(value);
      });
      return out;
    });
    const local = [...new Set(refs.map((r) => r.replace(/^https:\/\/erick\.page/, '')).filter((r) => LOCAL_ASSET.test(r)))];
    expect(local.length, path).toBeGreaterThan(0);
    for (const ref of local) {
      expect(ref, `${path} still uses an unhashed asset`).toMatch(HASHED);
      const res = await request.get(ref);
      expect(res.status(), `${path} -> ${ref}`).toBe(200);
    }
  }
});

test('the Portuguese home page no longer points at the pre-fingerprint sketch and portrait names', { tag: '@once' }, async ({ request }) => {
  const html = await (await request.get(LANGS.pt.home)).text();
  for (const stale of [
    '/assets/sketches/harness-esteira-celular.png',
    '/assets/sketches/harness-esteira-celular.webp',
    '/assets/sketches/harness-esteira.png',
    '/assets/retrato/erick-retrato.png',
    '/assets/og/home-pt.png',
  ]) {
    expect(html, stale).not.toContain(stale);
  }
  expect(html).toMatch(/\/assets\/sketches\/harness-esteira-celular\.[0-9a-f]{8}\.webp/);
  expect(html).toMatch(/\/assets\/retrato\/erick-retrato\.[0-9a-f]{8}\.png/);
});
