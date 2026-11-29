// Upload dist/ to the production R2 bucket used by the erick-page Worker.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const DIST = 'dist';
const BUCKET = 'erick-page';
const IGNORE = new Set(['_headers', '_redirects', '_routes.json', '_worker.js', '.DS_Store']);
const MIME = {
  html: 'text/html; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml',
  png: 'image/png',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
  css: 'text/css',
  js: 'application/javascript',
  json: 'application/json',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  woff2: 'font/woff2',
};

function walk(dir, base = dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name);
    const rel = path.relative(base, fp).split(path.sep).join('/');
    const st = fs.statSync(fp);
    if (st.isDirectory()) walk(fp, base, out);
    else if (!IGNORE.has(name)) out.push({ fp, rel });
  }
  return out;
}

const files = walk(DIST);
if (!files.length) {
  console.error('dist/ está vazio. Rode npm run build antes.');
  process.exit(1);
}

let failed = 0;
for (const { fp, rel } of files) {
  const ext = path.extname(rel).slice(1).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const args = [
    'wrangler',
    'r2',
    'object',
    'put',
    `${BUCKET}/${rel}`,
    '--file',
    fp,
    '--content-type',
    type,
    '--remote',
    '--force',
  ];
  const result = spawnSync('npx', args, { stdio: 'inherit', env: process.env });
  if (result.status !== 0) {
    console.error(`falhou: ${rel}`);
    failed += 1;
  }
}

if (failed) {
  console.error(`R2: ${failed} arquivo(s) falharam.`);
  process.exit(1);
}
console.log(`R2: ${files.length} arquivo(s) enviados para ${BUCKET}.`);
