// Translation integrity: the dictionaries match the Portuguese page, and translated text keeps
// the markup, links and conventions of the original.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extract, render, relabel, coverage } from '../../scripts/i18n.mjs';

const read = (p) => fs.readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8');
const source = read('pages/home.pt.html');
const { template, units } = extract(source);
const dicts = { en: JSON.parse(read('i18n/home.en.json')), es: JSON.parse(read('i18n/home.es.json')) };

test('extract then render without a dictionary gives back the Portuguese page byte for byte', () => {
  assert.equal(render(template, units, null), source);
});

test('every unit has a unique key', () => {
  assert.equal(new Set(units.map((u) => u.key)).size, units.length);
});

for (const [lang, dict] of Object.entries(dicts)) {
  test(`${lang}: dictionary covers every unit and has no stale entries`, () => {
    const { missing, stale } = coverage(units, dict);
    assert.deepEqual(missing, [], 'translate these units');
    assert.deepEqual(stale, [], 'these entries no longer exist in the Portuguese page');
  });

  test(`${lang}: translated blocks keep the same links and markup`, () => {
    const tags = (s) =>
      [...s.matchAll(/<(\/?[a-z0-9]+)\b[^>]*>/g)]
        .filter((m) => !/class="w"/.test(m[0]) && m[1] !== 'span' && m[1] !== '/span')
        .map((m) => m[1])
        .join(' ');
    const hrefs = (s) => [...s.matchAll(/href="([^"]*)"/g)].map((m) => m[1]).join(' ');
    for (const u of units.filter((x) => x.kind === 'html')) {
      assert.equal(tags(dict[u.key]), tags(u.pt), `${u.key}: tags differ`);
      assert.equal(hrefs(dict[u.key]), hrefs(u.pt), `${u.key}: links differ`);
      const spans = (s) => (s.match(/<span\b/g) || []).length;
      if (!u.pt.includes('class="w"')) assert.equal(spans(dict[u.key]), spans(u.pt), `${u.key}: spans differ`);
    }
  });

  test(`${lang}: pencil labels keep their case, and attributes and labels stay plain text`, () => {
    for (const u of units.filter((x) => x.kind === 'label')) {
      const tr = dict[u.key];
      if (u.pt === u.pt.toUpperCase()) assert.equal(tr, tr.toUpperCase(), `${u.key}: should be uppercase`);
      assert.doesNotMatch(tr, /[<>]/, u.key);
    }
    for (const u of units.filter((x) => x.kind === 'attr' || x.kind === 'head')) {
      assert.doesNotMatch(dict[u.key], /["<>]/, `${u.key}: quotes or tags would break the attribute`);
    }
  });

  test(`${lang}: house style, no em dashes`, () => {
    for (const [key, tr] of Object.entries(dict)) assert.doesNotMatch(tr, /—/, key);
  });

  test(`${lang}: renders a page with no leftover markers`, () => {
    const html = render(template, units, dict);
    assert.doesNotMatch(html, /\u0000/);
  });
}

const RELABEL_FIXTURE =
  '<tspan style="font-size:18px" rotate="-0.5 0.7 -0.8" dy="0 0.3 0.6">ABC</tspan><tspan style="font-size:18px" rotate="0.5 -0.5" dy="-0.4 0.2"> DE</tspan>';

test('relabel: one rotation and one baseline offset per character, and the baseline never drifts', () => {
  const labels = units.filter((u) => u.kind === 'label' && u.orig.includes('<tspan'));
  const samples = labels.length ? labels : [{ key: 'fixture', orig: RELABEL_FIXTURE }];
  for (const u of samples) {
    for (const text of ['A', 'SHORT', 'A MUCH LONGER LABEL THAN THE ORIGINAL ONE']) {
      const out = relabel(u.orig, text);
      let offset = 0;
      const spans = [...out.matchAll(/<tspan[^>]*rotate="([^"]*)" dy="([^"]*)">([^<]*)<\/tspan>/g)];
      assert.equal(spans.map((m) => m[3]).join(''), text);
      for (const [, rotate, dy, chunk] of spans) {
        const r = rotate.split(' ');
        const d = dy.split(' ').map(Number);
        assert.equal(r.length, [...chunk].length);
        assert.equal(d.length, [...chunk].length);
        offset += d.reduce((a, b) => a + b, 0);
      }
      assert.ok(Math.abs(offset) < 4, `${u.key}: baseline drifted ${offset}`);
    }
  }
});

test('relabel: an unchanged label renders exactly as drawn', () => {
  const u = units.find((x) => x.kind === 'label' && x.orig.includes('<tspan')) ?? {
    key: 'fixture',
    kind: 'label',
    pt: 'ABC DE',
    orig: RELABEL_FIXTURE,
  };
  assert.equal(render(`\u00000\u0000`, [u], { [u.key]: u.pt }), u.orig);
});
