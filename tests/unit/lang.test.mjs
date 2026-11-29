// Language negotiation and launch gate: the rules the Cloudflare function and the browser fallback share.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickLanguage, resolveRoute, pickFromNavigator, beforeLaunch } from '../../src/lang.mjs';
import { LANGS, LAUNCH } from '../../src/site.config.mjs';

const BEFORE = Date.parse(LAUNCH) - 1;
const AT = Date.parse(LAUNCH);
const url = (p) => new URL(`https://erick.page${p}`);

test('Accept-Language: picks the first supported language, by weight then by order', () => {
  const cases = [
    ['pt-BR,pt;q=0.9,en;q=0.8', 'pt'],
    ['pt-PT', 'pt'],
    ['PT-br', 'pt'],
    ['es-AR,es;q=0.9', 'es'],
    ['es-419', 'es'],
    ['en-GB,en;q=0.9', 'en'],
    ['fr-FR,fr;q=0.9,es;q=0.5', 'es'], // French is not offered, Spanish is the next choice
    ['en-US;q=0.5,pt-BR;q=0.9', 'pt'], // weight beats position
    ['de,pt;q=0.8,es;q=0.8', 'pt'], // same weight: position breaks the tie
  ];
  for (const [header, expected] of cases) assert.equal(pickLanguage(header), expected, header);
});

test('Accept-Language: falls back to English when nothing usable is sent', () => {
  for (const header of [null, undefined, '', '*', 'fr-FR,de;q=0.9', 'ja', 'pt;q=0', 'es;q=abc', ' , ;q=1']) {
    assert.equal(pickLanguage(header), 'en', String(header));
  }
});

test('neutral home URL redirects to the visitor language, keeping the query string', () => {
  assert.equal(resolveRoute(url('/'), 'pt-BR', AT), '/pt/');
  assert.equal(resolveRoute(url('/'), 'es', AT), '/es/');
  assert.equal(resolveRoute(url('/'), null, AT), '/en/');
  assert.equal(resolveRoute(url('/?utm_source=linkedin'), 'es', AT), '/es/?utm_source=linkedin');
});

test('neutral article URL: home before launch, article from launch on (with or without trailing slash)', () => {
  for (const [lang, header] of [['pt', 'pt-BR'], ['en', 'en'], ['es', 'es-MX']]) {
    for (const path of ['/textos/ia-em-qa-e-processo/', '/textos/ia-em-qa-e-processo']) {
      assert.equal(resolveRoute(url(path), header, BEFORE), LANGS[lang].home, `${path} ${header} before`);
      assert.equal(resolveRoute(url(path), header, AT), LANGS[lang].article, `${path} ${header} at launch`);
    }
  }
});

test('language URLs are served as they are, whatever the device language', () => {
  for (const lang of Object.keys(LANGS)) {
    assert.equal(resolveRoute(url(LANGS[lang].home), 'ja', BEFORE), null);
    assert.equal(resolveRoute(url(LANGS[lang].article), 'ja', AT), null);
  }
});

test('before launch, each article URL goes back to the home page in its own language', () => {
  for (const lang of Object.keys(LANGS)) {
    assert.equal(resolveRoute(url(LANGS[lang].article), 'pt-BR', BEFORE), LANGS[lang].home);
  }
});

test('assets and unknown paths are never redirected', () => {
  for (const path of ['/assets/og/home-pt.png', '/favicon.ico', '/sitemap.xml', '/nope/']) {
    assert.equal(resolveRoute(url(path), 'es', BEFORE), null, path);
  }
});

test('launch gate switches exactly at the configured instant', () => {
  assert.equal(beforeLaunch(AT - 1), true);
  assert.equal(beforeLaunch(AT), false);
});

test('browser fallback follows the same language rule as the server', () => {
  const targets = { pt: '/pt/', en: '/en/', es: '/es/' };
  assert.equal(pickFromNavigator(['pt-BR', 'en-US'], targets), '/pt/');
  assert.equal(pickFromNavigator(['fr-FR', 'es-ES'], targets), '/es/');
  assert.equal(pickFromNavigator(['ja-JP'], targets), '/en/');
  assert.equal(pickFromNavigator([], targets), '/en/');
});
