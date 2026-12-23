// Kontrast der Farbpaare (WCAG AA, 4,5:1 für Text) aus den Variablen in styles.css, hell und dunkel.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const block = (start) => {
  const i = css.indexOf(start);
  return css.slice(i, css.indexOf('}', i));
};
const vars = (b) => Object.fromEntries([...b.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2]]));
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const dunkel = vars(block(':root {'));
const hell = { ...dunkel, ...vars(block(":root[data-theme='light'] {")) };

describe.each([['dunkel', dunkel], ['hell', hell]])('Kontrast %s', (_n, v) => {
  it('Text auf Hintergrund und Karte', () => {
    expect(ratio(v.text, v.bg)).toBeGreaterThanOrEqual(7);
    expect(ratio(v.text, v.s1)).toBeGreaterThanOrEqual(7);
  });
  it('Gedämpfter Text auf Hintergrund und Karte', () => {
    expect(ratio(v.muted, v.bg)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(v.muted, v.s1)).toBeGreaterThanOrEqual(4.5);
  });
  it('Akzentfarbe als Text auf Karte und Schrift auf Akzentfläche', () => {
    expect(ratio(v.accent, v.s1)).toBeGreaterThanOrEqual(3); // große/fette Schrift und Symbole
    expect(ratio(v['accent-ink'], v.accent)).toBeGreaterThanOrEqual(4.5);
  });
  it('Fehlerfarbe lesbar', () => {
    expect(ratio(v.bad, v.s1)).toBeGreaterThanOrEqual(3);
  });
});
