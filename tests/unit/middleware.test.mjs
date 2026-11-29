// The Cloudflare Pages function, called the way the Pages runtime calls it.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../../functions/_middleware.js';
import { LAUNCH } from '../../src/site.config.mjs';

function call(path, acceptLanguage) {
  const next = mock.fn(async () => new Response('static file'));
  const headers = acceptLanguage === undefined ? {} : { 'Accept-Language': acceptLanguage };
  const request = new Request(`https://erick.page${path}`, { headers });
  return { next, response: onRequest({ request, next }) };
}

test('redirects a neutral URL with 302, varies on Accept-Language and is not cached by proxies', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(LAUNCH) });
  const { next, response } = call('/', 'es-AR,es;q=0.9');
  const res = await response;
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('Location'), '/es/');
  assert.equal(res.headers.get('Vary'), 'Accept-Language');
  assert.equal(res.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(next.mock.callCount(), 0);
});

test('hands every other request to the static files', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(LAUNCH) });
  const { next, response } = call('/pt/', 'es');
  const res = await response;
  assert.equal(await res.text(), 'static file');
  assert.equal(next.mock.callCount(), 1);
});

test('holds the article back until launch, using the real clock', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(LAUNCH) - 60_000 });
  let res = await call('/en/ai-in-qa-is-a-process/', 'en').response;
  assert.equal(res.headers.get('Location'), '/en/');
  t.mock.timers.setTime(Date.parse(LAUNCH));
  const { next, response } = call('/en/ai-in-qa-is-a-process/', 'en');
  res = await response;
  assert.equal(res.status, 200);
  assert.equal(next.mock.callCount(), 1);
});
