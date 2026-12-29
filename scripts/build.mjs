// Builds the static site into dist/: home and article in pt, en and es, the language-neutral
// entry pages, sitemap, robots, 404 and Cloudflare headers.
// Usage: node scripts/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, LAUNCH, LANGS, NEUTRAL, DEFAULT_LANG } from '../src/site.config.mjs';
import { pickFromNavigator } from '../src/lang.mjs';
import { extract, render, coverage } from './i18n.mjs';
import { rewriteDistHtml, walkFiles, writeHashedCopy } from './fingerprint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const KEYS = Object.keys(LANGS);

const read = (p) => fs.readFileSync(path.join(SRC, p), 'utf8');
function write(rel, content) {
  const file = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
/** Replaces exactly one occurrence; fails loudly if the source changed shape. */
function one(s, find, replace) {
  const n = s.split(find).length - 1;
  if (n !== 1) throw new Error(`expected 1 occurrence, found ${n}: ${find.slice(0, 90)}`);
  return s.replace(find, () => replace);
}
/** Source comments are notes for the author, written in Portuguese; they do not ship. */
function stripComments(html) {
  return html
    .replace(/<!--[\s\S]*?-->\n?/g, '')
    .replace(/<style>([\s\S]*?)<\/style>/g, (_, css) => `<style>${css.replace(/\/\*[\s\S]*?\*\/\n?/g, '')}</style>`);
}

const alternates = (kind) =>
  [
    ...KEYS.map((k) => `<link rel="alternate" hreflang="${LANGS[k].html}" href="${SITE}${LANGS[k][kind]}">`),
    `<link rel="alternate" hreflang="x-default" href="${SITE}${Object.keys(NEUTRAL).find((p) => NEUTRAL[p] === kind)}">`,
  ].join('\n');
const ICONS = [
  '<link rel="icon" href="/favicon.ico" sizes="any">',
  '<link rel="icon" type="image/png" sizes="32x32" href="/assets/icons/favicon-32.png">',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
].join('\n');
const ogImage = (file) =>
  [
    `<meta property="og:image" content="${SITE}/assets/og/${file}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n');

fs.rmSync(DIST, { recursive: true, force: true });

// ---------- home page in each language ----------
const { template, units } = extract(read('pages/home.pt.html'));
const dicts = { pt: null };
for (const k of KEYS.filter((k) => k !== 'pt')) {
  dicts[k] = JSON.parse(read(`i18n/home.${k}.json`));
  const { missing, stale } = coverage(units, dicts[k]);
  if (missing.length || stale.length) {
    throw new Error(
      `i18n/home.${k}.json is out of date with the Portuguese page.\n` +
        (missing.length ? `  missing:\n    ${missing.join('\n    ')}\n` : '') +
        (stale.length ? `  no longer used:\n    ${stale.join('\n    ')}\n` : ''),
    );
  }
}
const gate =
  '<script>(function(){var l=document.querySelector("[data-launch]");if(!l||Date.now()>=Date.parse(l.dataset.launch))return;' +
  'var a=l.querySelector("h3 a");if(a)a.replaceWith(document.createTextNode(a.textContent));' +
  'var t=l.querySelector(".tag");if(t)t.textContent=l.dataset.soon;})();</script>';

for (const [k, c] of Object.entries(LANGS)) {
  let s = render(template, units, dicts[k]);
  s = one(s, '<html lang="pt-BR">', `<html lang="${c.html}">`);
  s = one(
    s,
    '<meta property="og:locale" content="pt_BR">',
    [`<meta property="og:locale" content="${c.og}">`, ...KEYS.filter((o) => o !== k).map((o) => `<meta property="og:locale:alternate" content="${LANGS[o].og}">`)].join('\n'),
  );
  s = one(s, `<link rel="canonical" href="${SITE}/">`, `<link rel="canonical" href="${SITE}${c.home}">\n${alternates('home')}\n${ICONS}`);
  s = one(s, `<meta property="og:url" content="${SITE}/">`, `<meta property="og:url" content="${SITE}${c.home}">\n${ogImage(`home-${k}.png`)}`);
  // Article 1 ships with its final link; before launch, the inline script turns it into "coming soon".
  s = one(s, '<li><h3><a href="textos/ia-em-qa-e-processo.html">', `<li data-launch="${LAUNCH}" data-soon="${c.soon}"><h3><a href="${c.article}">`);
  s = one(s, '</ol>', `</ol>\n          ${gate}`);
  write(path.join(c.home, 'index.html'), stripComments(s));
}

// ---------- article in each language ----------
for (const [k, c] of Object.entries(LANGS)) {
  let s = read(`articles/${k}.html`);
  s = s.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${SITE}${c.article}">\n${alternates('article')}\n${ICONS}`);
  s = s.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${SITE}${c.article}">`);
  s = s.replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${SITE}/assets/og/ia-em-qa-${k}.png">`);
  if (!s.includes('og:locale')) {
    s = one(s, '<meta property="og:type" content="article">', `<meta property="og:type" content="article">\n<meta property="og:locale" content="${c.og}">`);
  }
  // No language switcher on screen: the language comes from the device.
  const before = s;
  s = s.replace(/<a class="lang"[^>]*>[\s\S]*?<\/a>/, '');
  if (s === before) throw new Error(`articles/${k}.html: language link not found`);
  s = s.replaceAll('href="../index.html"', `href="${c.home}"`);
  s = s.replace(/\.\.\/assets\/artigos\/diagrama-harness(-celular)?-\w+\.png/g, (_, m) => `/assets/articles/diagrama-harness${m || ''}-${k}.png`);
  s = one(s, '</title>', `</title>\n<script>if(Date.now()<Date.parse("${LAUNCH}"))location.replace("${c.home}");</script>`);
  if (s.includes('../')) throw new Error(`articles/${k}.html: relative path left`);
  write(path.join(c.article, 'index.html'), stripComments(s));
}

// ---------- language-neutral entry pages ----------
// The Cloudflare function answers these URLs first (Accept-Language). Where it does not run,
// the page picks the language in the browser, with the same rule.
for (const [p, kind] of Object.entries(NEUTRAL)) {
  const targets = Object.fromEntries(KEYS.map((k) => [k, LANGS[k][kind]]));
  const pick = `(${pickFromNavigator.toString()})`;
  const js =
    `<script>(function(){var t=${JSON.stringify(targets)};` +
    `var l=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||""];` +
    `location.replace(${pick}(l,t)+location.search+location.hash);})();</script>`;
  const links = [
    ['pt', 'Português'],
    ['en', 'English'],
    ['es', 'Español'],
  ]
    .map(([k, name]) => `<li><a href="${targets[k]}" hreflang="${LANGS[k].html}">${name}</a></li>`)
    .join('');
  write(
    path.join(p, 'index.html'),
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Erick Ribeiro</title>
${js}
<noscript><meta http-equiv="refresh" content="0;url=${targets[DEFAULT_LANG]}"></noscript>
${alternates(kind)}
${ICONS}
<meta name="robots" content="noindex">
<style>body{margin:0;padding:48px 20px;background:#F7F4ED;color:#1C1A17;font:19px/1.6 Georgia,serif}a{color:#1C1A17}ul{list-style:none;padding:0}</style>
</head>
<body>
<ul>${links}</ul>
</body>
</html>
`,
  );
}

// ---------- assets ----------
// Source files keep stable names. Dist gets a content hash in the filename so a changed
// image is a new URL: browsers that cached the old bytes for a week cannot reuse them.
const fingerprints = {};
function publish(srcPath, destDir, destFileName, publicUrl) {
  const hashed = writeHashedCopy(srcPath, destDir, destFileName);
  const hashedUrl = publicUrl.replace(/[^/]+$/, hashed);
  fingerprints[publicUrl] = hashedUrl;
  return hashed;
}

for (const rel of walkFiles(path.join(SRC, 'assets'))) {
  const srcPath = path.join(SRC, 'assets', rel);
  if (rel === 'icons/favicon.ico') {
    fs.copyFileSync(srcPath, path.join(DIST, 'favicon.ico'));
    publish(srcPath, DIST, 'favicon.ico', '/favicon.ico');
    continue;
  }
  if (rel === 'icons/apple-touch-icon.png') {
    fs.copyFileSync(srcPath, path.join(DIST, 'apple-touch-icon.png'));
    publish(srcPath, DIST, 'apple-touch-icon.png', '/apple-touch-icon.png');
    continue;
  }
  publish(srcPath, path.join(DIST, 'assets', path.dirname(rel)), path.basename(rel), `/assets/${rel}`);
}

// ---------- robots, sitemap, 404, headers ----------
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
const urls = ['home', 'article'].flatMap((kind) =>
  KEYS.map((k) => {
    const alt = KEYS.map((o) => `\n    <xhtml:link rel="alternate" hreflang="${LANGS[o].html}" href="${SITE}${LANGS[o][kind]}"/>`).join('');
    return `  <url>\n    <loc>${SITE}${LANGS[k][kind]}</loc>${alt}\n  </url>`;
  }),
);
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`,
);
write(
  '404.html',
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>404 · Erick Ribeiro</title>
<meta name="robots" content="noindex">
${ICONS}
<link href="https://fonts.googleapis.com/css2?family=Spectral:ital,wght@0,300;1,300&display=swap" rel="stylesheet">
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;background:#F7F4ED;color:#1C1A17;font-family:Spectral,Georgia,serif}main{max-width:42rem;margin:0 auto;padding:40px 20px}h1{font-weight:300;font-style:italic;font-size:clamp(40px,6vw,64px);line-height:1.05;margin:0 0 18px}p{font-size:19px;line-height:1.6;margin:0 0 6px;color:#5F5A51}a{color:#1C1A17}</style>
</head>
<body>
<main>
<h1>404</h1>
<p lang="pt-BR">Esta página não existe. <a href="/pt/">Voltar ao início</a></p>
<p lang="en">This page doesn’t exist. <a href="/en/">Back to the start</a></p>
<p lang="es">Esta página no existe. <a href="/es/">Volver al inicio</a></p>
</main>
</body>
</html>
`,
);
write(
  '_headers',
  `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
  Cache-Control: no-cache

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`,
);

rewriteDistHtml(DIST, fingerprints);

console.log(`built ${path.relative(ROOT, DIST)}/ · ${KEYS.length} languages · launch ${LAUNCH}`);
