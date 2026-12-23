import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { zaehle, standZeile, lies } = require('../scripts/ziel-zaehlen.cjs');

describe('docs/nacht/ZIEL-100.md', () => {
  it('die Prozentzahl ist fertig geteilt durch gesamt, ohne gestrichene Punkte', () => {
    const text = lies();
    const r = zaehle(text);
    expect(r.fertig + r.offen + r.Ja + r.Gerät).toBe(r.gesamt);
    expect(r.gesamt).toBeGreaterThanOrEqual(60); // Punkte werden nicht gestrichen, um die Zahl zu heben
    expect(text).toContain(standZeile(r));
  });
  it('jede ID kommt nur einmal vor', () => {
    const ids = lies().split('\n').map((z) => z.split('|')[1]?.trim()).filter((x) => /^[A-Z]+\d+$/.test(x || ''));
    expect(new Set(ids).size).toBe(ids.length);
  });
});
