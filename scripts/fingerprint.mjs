// Content-hash fingerprints for static assets. The source keeps stable names;
// the build writes name.<hash>.ext and rewrites every HTML reference.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const HASH_LEN = 8;
export const FINGERPRINT_RE = new RegExp(`\\.[0-9a-f]{${HASH_LEN}}\\.[a-z0-9]+$`, 'i');

export function contentHash(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, HASH_LEN);
}

export function hashedFileName(fileName, hash) {
  const ext = path.extname(fileName);
  if (!ext) throw new Error(`cannot fingerprint a file without extension: ${fileName}`);
  return `${fileName.slice(0, -ext.length)}.${hash}${ext}`;
}

export function isFingerprinted(filePath) {
  return FINGERPRINT_RE.test(String(filePath).split('?')[0]);
}

/** Copies srcPath into destDir as destFileName.<hash>.ext. Returns the hashed basename. */
export function writeHashedCopy(srcPath, destDir, destFileName = path.basename(srcPath)) {
  const buf = fs.readFileSync(srcPath);
  const hash = contentHash(buf);
  const hashed = hashedFileName(destFileName, hash);
  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(path.join(destDir, hashed), buf);
  return hashed;
}

/** Replaces every original URL with its hashed URL. Longest keys first, so prefixes cannot collide. */
export function rewriteHtml(html, replacements) {
  const keys = Object.keys(replacements).sort((a, b) => b.length - a.length);
  let out = html;
  for (const from of keys) {
    const to = replacements[from];
    if (from === to || !out.includes(from)) continue;
    out = out.split(from).join(to);
  }
  return out;
}

export function walkFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name);
    if (fs.statSync(fp).isDirectory()) walkFiles(fp, base, out);
    else out.push(path.relative(base, fp).split(path.sep).join('/'));
  }
  return out;
}

export function rewriteDistHtml(distDir, replacements) {
  for (const rel of walkFiles(distDir)) {
    if (!rel.endsWith('.html')) continue;
    const file = path.join(distDir, rel);
    const before = fs.readFileSync(file, 'utf8');
    const after = rewriteHtml(before, replacements);
    if (after !== before) fs.writeFileSync(file, after);
  }
}
