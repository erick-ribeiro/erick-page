// Content hashes in asset names, and the HTML rewrite that points every page at them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentHash, hashedFileName, isFingerprinted, rewriteHtml } from '../../scripts/fingerprint.mjs';

test('the same bytes always get the same short hash, and a change gets a new one', () => {
  const a = contentHash(Buffer.from('retrato-v1'));
  const b = contentHash(Buffer.from('retrato-v1'));
  const c = contentHash(Buffer.from('retrato-v2'));
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[0-9a-f]{8}$/);
});

test('the hash sits before the extension', () => {
  assert.equal(hashedFileName('harness-esteira-celular.webp', 'a1b2c3d4'), 'harness-esteira-celular.a1b2c3d4.webp');
  assert.equal(isFingerprinted('/assets/sketches/harness-esteira-celular.a1b2c3d4.webp'), true);
  assert.equal(isFingerprinted('/assets/sketches/harness-esteira-celular.webp'), false);
});

test('HTML rewrite covers src, srcset, href, link and absolute og:image without touching a longer sibling name', () => {
  const html = [
    '<link rel="icon" href="/favicon.ico">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<meta property="og:image" content="https://erick.page/assets/og/home-pt.png">',
    '<source srcset="/assets/retrato/erick-retrato.webp 300w, /assets/retrato/erick-retrato-2x.webp 600w">',
    '<img src="/assets/retrato/erick-retrato.png" srcset="/assets/retrato/erick-retrato.png 300w, /assets/retrato/erick-retrato-2x.png 600w">',
    '<a class="ampliar" href="/assets/sketches/harness-esteira.png">',
    '<source srcset="/assets/sketches/harness-esteira-celular.webp">',
  ].join('\n');
  const out = rewriteHtml(html, {
    '/favicon.ico': '/favicon.aaaaaaaa.ico',
    '/apple-touch-icon.png': '/apple-touch-icon.bbbbbbbb.png',
    '/assets/og/home-pt.png': '/assets/og/home-pt.cccccccc.png',
    '/assets/retrato/erick-retrato.webp': '/assets/retrato/erick-retrato.dddddddd.webp',
    '/assets/retrato/erick-retrato-2x.webp': '/assets/retrato/erick-retrato-2x.eeeeeeee.webp',
    '/assets/retrato/erick-retrato.png': '/assets/retrato/erick-retrato.ffffffff.png',
    '/assets/retrato/erick-retrato-2x.png': '/assets/retrato/erick-retrato-2x.11111111.png',
    '/assets/sketches/harness-esteira.png': '/assets/sketches/harness-esteira.22222222.png',
    '/assets/sketches/harness-esteira-celular.webp': '/assets/sketches/harness-esteira-celular.33333333.webp',
  });
  assert.match(out, /href="\/favicon\.aaaaaaaa\.ico"/);
  assert.match(out, /href="\/apple-touch-icon\.bbbbbbbb\.png"/);
  assert.match(out, /content="https:\/\/erick\.page\/assets\/og\/home-pt\.cccccccc\.png"/);
  assert.match(out, /erick-retrato\.dddddddd\.webp 300w/);
  assert.match(out, /erick-retrato-2x\.eeeeeeee\.webp 600w/);
  assert.match(out, /src="\/assets\/retrato\/erick-retrato\.ffffffff\.png"/);
  assert.match(out, /erick-retrato-2x\.11111111\.png 600w/);
  assert.match(out, /href="\/assets\/sketches\/harness-esteira\.22222222\.png"/);
  assert.match(out, /harness-esteira-celular\.33333333\.webp/);
  assert.doesNotMatch(out, /erick-retrato\.png/);
  assert.doesNotMatch(out, /harness-esteira\.png/);
});
