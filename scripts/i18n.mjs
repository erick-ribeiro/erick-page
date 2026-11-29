// Turns the hand-written Portuguese home page into a template plus translatable units,
// and renders it back in another language from a translation dictionary.
//
// Units:
//   html  inner HTML of a leaf block (h1, h2, h3, p, li, figcaption, dt, dd, button, summary) or a loose <a>
//   attr  aria-label / alt text
//   label text of a pencil label (<text>) inside a sketch; re-rendered with the same hand-drawn jitter
//   head  <title>, meta description, og:title, og:description
//
// Each unit has a stable key: `${kind}:${context}:${portuguese}`, with `#2`, `#3` for repeats.
// Editing one paragraph only invalidates that paragraph's translation.

const BLOCKS = 'h1|h2|h3|p|li|figcaption|dt|dd|button|summary';
const NESTED = new RegExp(`<(${BLOCKS}|div|ul|ol|section|article|svg|figure|nav)\\b`);
const MARK = (i) => `\u0000${i}\u0000`;

function zones(src, re) {
  return [...src.matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
}
const inside = (i, zs) => zs.some(([a, b]) => a <= i && i < b);
const stripTags = (s) => s.replace(/<[^>]+>/g, '');

/**
 * @param {string} src full Portuguese page
 * @returns {{ template: string, units: Array<{key: string, kind: string, pt: string, orig?: string}> }}
 */
export function extract(src) {
  const bodyStart = src.indexOf('<body');
  const svgs = zones(src, /<svg\b[\s\S]*?<\/svg>/g);
  const prot = [...zones(src, /<style\b[\s\S]*?<\/style>/g), ...zones(src, /<script\b[\s\S]*?<\/script>/g), ...svgs];
  const units = [];
  const reps = []; // [start, end, unitIndex]
  const seen = new Map();
  const add = (kind, ctx, pt, extra = {}) => {
    const base = `${kind}:${ctx}:${pt}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    units.push({ key: n === 1 ? base : `${base}#${n}`, kind, pt, ...extra });
    return units.length - 1;
  };

  // 1. pencil labels inside sketches
  svgs.forEach(([a, b], si) => {
    for (const m of src.slice(a, b).matchAll(/(<text\b[^>]*>)([\s\S]*?)(<\/text>)/g)) {
      const text = stripTags(m[2]);
      if (!text.trim()) continue;
      const start = a + m.index + m[1].length;
      const i = add('label', `svg${si}`, text, { orig: m[2] });
      reps.push([start, start + m[2].length, i]);
    }
  });

  // 2. screen-reader text
  for (const m of src.matchAll(/\b(aria-label|alt)="([^"]*)"/g)) {
    if (m.index < bodyStart || !m[2].trim()) continue;
    const start = m.index + m[0].length - m[2].length - 1;
    reps.push([start, start + m[2].length, add('attr', m[1], m[2])]);
  }

  // 3. leaf blocks outside sketches, styles and scripts (overlapping search: a skipped <li> does not hide its <h3>)
  const blocks = [];
  for (const st of src.matchAll(new RegExp(`<(${BLOCKS})\\b`, 'g'))) {
    if (st.index < bodyStart || inside(st.index, prot)) continue;
    const tag = st[1];
    const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'y');
    re.lastIndex = st.index;
    const m = re.exec(src);
    if (!m) continue;
    const inner = m[1];
    if (NESTED.test(inner) || !stripTags(inner).trim()) continue;
    const start = st.index + m[0].length - inner.length - `</${tag}>`.length;
    if (reps.some(([a, b]) => a >= start && b <= start + inner.length)) {
      throw new Error(`attribute inside a translatable block: ${inner.slice(0, 80)}`);
    }
    reps.push([start, start + inner.length, add('html', tag, inner)]);
    blocks.push([st.index, st.index + m[0].length]);
  }

  // 4. loose links (e.g. "skip to content")
  for (const m of src.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)) {
    if (m.index < bodyStart || inside(m.index, prot) || inside(m.index, blocks)) continue;
    if (m[1].includes('<') || !m[1].trim()) continue;
    const start = m.index + m[0].length - m[1].length - 4;
    reps.push([start, start + m[1].length, add('html', 'a', m[1])]);
  }

  // 5. closing line: "Vamos <span class="sub">conversar.<svg …>": the underlined word is its own unit
  const f = /(<p class="fecho">)([^<]*)(<span class="sub">)([^<]*)(<svg)/.exec(src);
  if (f) {
    const s1 = f.index + f[1].length;
    reps.push([s1, s1 + f[2].length, add('html', 'fecho-antes', f[2])]);
    const s2 = s1 + f[2].length + f[3].length;
    reps.push([s2, s2 + f[4].length, add('html', 'fecho-sub', f[4])]);
  }

  // 6. head
  for (const [ctx, re] of [
    ['title', /(<title>)([\s\S]*?)(<\/title>)/],
    ['description', /(<meta name="description" content=")([^"]*)(">)/],
    ['og:title', /(<meta property="og:title" content=")([^"]*)(">)/],
    ['og:description', /(<meta property="og:description" content=")([^"]*)(">)/],
  ]) {
    const m = re.exec(src);
    if (!m) throw new Error(`missing ${ctx} in <head>`);
    const start = m.index + m[1].length;
    reps.push([start, start + m[2].length, add('head', ctx, m[2])]);
  }

  reps.sort((x, y) => x[0] - y[0]);
  for (let i = 1; i < reps.length; i++) {
    if (reps[i][0] < reps[i - 1][1]) throw new Error(`overlapping units: ${units[reps[i][2]].key}`);
  }
  let template = src;
  for (const [a, b, i] of [...reps].reverse()) template = template.slice(0, a) + MARK(i) + template.slice(b);
  return { template, units };
}

const nums = (s) => s.trim().split(/\s+/).filter(Boolean).map(Number);
function fmt(x) {
  const v = x.toFixed(1);
  if (v === '0.0' || v === '-0.0') return '0';
  return v.replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * Re-renders a pencil label with new text. Each word becomes a <tspan>, reusing the original
 * per-word size and spacing and the original per-letter rotation and baseline wobble, cycled.
 * Baseline offsets are cycled as absolute positions, so the line never drifts.
 */
export function relabel(orig, text) {
  const ts = [...orig.matchAll(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/g)].map((m) => m[1]);
  if (!ts.length) return text;
  const styles = ts.map((a) => /style="([^"]*)"/.exec(a)?.[1] ?? null);
  const rot = ts.flatMap((a) => nums(/rotate="([^"]*)"/.exec(a)[1]));
  const dys = ts.flatMap((a) => nums(/dy="([^"]*)"/.exec(a)[1]));
  const abs = [];
  dys.reduce((acc, d) => (abs.push(acc + d), acc + d), 0);
  let k = 0;
  let prev = 0;
  return text
    .split(' ')
    .map((word, i) => {
      const chunk = i === 0 ? word : ` ${word}`;
      const r = [];
      const d = [];
      for (const _ of chunk) {
        r.push(rot[k % rot.length]);
        const a = abs[k % abs.length];
        d.push(a - prev);
        prev = a;
        k++;
      }
      const st = styles[i % styles.length];
      const sa = st ? ` style="${st}"` : '';
      return `<tspan${sa} rotate="${r.map(fmt).join(' ')}" dy="${d.map(fmt).join(' ')}">${chunk}</tspan>`;
    })
    .join('');
}

/**
 * @param {string} template
 * @param {ReturnType<typeof extract>['units']} units
 * @param {Record<string, string> | null} dict key -> translation; null renders Portuguese
 */
export function render(template, units, dict) {
  return template.replace(/\u0000(\d+)\u0000/g, (_, n) => {
    const u = units[Number(n)];
    const tr = dict ? dict[u.key] : u.pt;
    if (tr === undefined) throw new Error(`missing translation: ${u.key}`);
    if (u.kind === 'label') return tr === u.pt ? u.orig : relabel(u.orig, tr);
    return tr;
  });
}

/** Keys missing from a dictionary and keys no longer used by the page. */
export function coverage(units, dict) {
  const keys = new Set(units.map((u) => u.key));
  return {
    missing: units.filter((u) => !(u.key in dict)).map((u) => u.key),
    stale: Object.keys(dict).filter((k) => !keys.has(k)),
  };
}
