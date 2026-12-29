// Local server for dist/.
//
//   node scripts/serve.mjs [port]           static files only, like a plain upload to Cloudflare Pages:
//                                           the neutral pages choose the language in the browser.
//   node scripts/serve.mjs [port] --pages   also runs functions/_middleware.js and applies dist/_headers,
//                                           like a Git-connected Pages project. Used to run the synthetic
//                                           tests locally before the site is live.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const args = process.argv.slice(2);
const PAGES_MODE = args.includes('--pages');
const PORT = Number(args.find((a) => /^\d+$/.test(a)) || process.env.PORT || 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/** Static file lookup with Pages semantics: /dir/ -> /dir/index.html, unknown -> 404.html (404). */
function staticResponse(pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(DIST, path.normalize(rel));
  if (!file.startsWith(DIST) || rel === '/_headers' || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return new Response(fs.readFileSync(path.join(DIST, '404.html')), { status: 404, headers: { 'Content-Type': TYPES['.html'] } });
  }
  return new Response(fs.readFileSync(file), { headers: { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' } });
}

/** Minimal reader for the Pages _headers format: a path pattern, then indented "Name: value" lines. */
function readHeaderRules() {
  const file = path.join(DIST, '_headers');
  if (!fs.existsSync(file)) return [];
  const rules = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) rules.push({ pattern: new RegExp(`^${line.trim().replace(/\*/g, '.*')}$`), headers: [] });
    else rules.at(-1).headers.push(line.trim().split(/:\s*(.*)/s).slice(0, 2));
  }
  return rules;
}

const middleware = PAGES_MODE ? (await import('../functions/_middleware.js')).onRequest : null;
const headerRules = PAGES_MODE ? readHeaderRules() : [];

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const request = new Request(url, { headers: req.headers });
    const response = middleware
      ? await middleware({ request, next: async () => staticResponse(url.pathname) })
      : staticResponse(url.pathname);
    const headers = Object.fromEntries(response.headers);
    for (const rule of headerRules) if (rule.pattern.test(url.pathname)) for (const [k, v] of rule.headers) headers[k] = v;
    if (PAGES_MODE) {
      const key = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
      const file = key.endsWith('/') ? `${key}index.html` : key;
      if (file.endsWith('.html')) headers['Cache-Control'] = 'no-cache';
      else if (/\.[0-9a-f]{8}\.[a-z0-9]+$/i.test(file)) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
      else if (file.startsWith('assets/')) headers['Cache-Control'] = 'no-cache';
    }
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
  })
  .listen(PORT, () => console.log(`serving dist/ on http://localhost:${PORT}${PAGES_MODE ? ' (Pages mode: function + _headers)' : ''}`));
