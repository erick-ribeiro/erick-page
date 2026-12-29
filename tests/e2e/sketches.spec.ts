// The pencil sketches carry hand-drawn labels in three languages. A translation that runs long
// can collide with another label or leave the drawing: this test measures every label as rendered.
import { test, expect } from '@playwright/test';
import { LANGS, LANG_KEYS, openAt } from './site';

type Box = { text: string; x: number; y: number; w: number; h: number };

for (const lang of LANG_KEYS) {
  test(`${lang}: sketch labels do not overlap and stay inside their drawing`, async ({ page }) => {
    await openAt(page, LANGS[lang].home);
    const sketches = await page.locator('figure svg, svg.ecg').evaluateAll((svgs) =>
      svgs
        .filter((svg) => svg.getBoundingClientRect().width > 0 && getComputedStyle(svg).display !== 'none')
        .map((svg) => {
          const frame = svg.getBoundingClientRect();
          const labels = [...svg.querySelectorAll('text')]
            .filter((t) => t.textContent?.trim())
            .map((t) => {
              const r = t.getBoundingClientRect();
              return { text: t.textContent!.trim(), x: r.x, y: r.y, w: r.width, h: r.height };
            });
          return { frame: { x: frame.x, y: frame.y, w: frame.width, h: frame.height }, labels };
        }),
    );
    expect(sketches.length).toBeGreaterThan(0);

    // Glyph boxes include ascenders, descenders and the per-letter tilt, so lines stacked in the same
    // column always share a few pixels (measured: up to 31% of the line height in the reviewed
    // Portuguese drawing). Labels in different columns get no such allowance.
    const intersection = (a: Box, b: Box) => ({
      w: Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x),
      h: Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y),
    });
    const collides = (a: Box, b: Box) => {
      const i = intersection(a, b);
      if (i.w <= 2 || i.h <= 2) return false;
      const stacked = i.w >= 0.5 * Math.min(a.w, b.w);
      return stacked ? i.h > 0.4 * Math.min(a.h, b.h) : true;
    };
    const problems: string[] = [];
    for (const { frame, labels } of sketches) {
      for (const l of labels) {
        const tolerance = 6;
        if (l.x < frame.x - tolerance || l.x + l.w > frame.x + frame.w + tolerance) {
          problems.push(`"${l.text}" leaves its drawing (${Math.round(l.x - frame.x)}…${Math.round(l.x + l.w - frame.x)} of ${Math.round(frame.w)})`);
        }
      }
      for (let i = 0; i < labels.length; i++) {
        for (let j = i + 1; j < labels.length; j++) {
          if (collides(labels[i], labels[j])) problems.push(`"${labels[i].text}" collides with "${labels[j].text}"`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
}
