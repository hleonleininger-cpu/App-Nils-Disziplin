import { describe, it, expect } from 'vitest';
import { parseAktion } from '../src/core/aktion.js';
import { heatmap } from '../src/engine/discipline.js';

describe('Kurzbefehl-Adressen', () => {
  it('liest Wasser mit fester Menge und mit Parameter', () => {
    expect(parseAktion('#/aktion/wasser250')).toEqual({ type: 'wasser', ml: 250 });
    expect(parseAktion('#/aktion/wasser-500')).toEqual({ type: 'wasser', ml: 500 });
    expect(parseAktion('#/aktion/wasser?ml=300')).toEqual({ type: 'wasser', ml: 300 });
    expect(parseAktion('#aktion/WASSER250')).toEqual({ type: 'wasser', ml: 250 });
  });
  it('lehnt unsinnige Mengen und unbekannte Aktionen ab, ohne etwas auszuführen', () => {
    expect(parseAktion('#/aktion/wasser0').type).toBe('ungueltig');
    expect(parseAktion('#/aktion/wasser5000').grund).toMatch(/Wasser/);
    expect(parseAktion('#/aktion/wasser99999').grund).toMatch(/Wasser/);
    expect(parseAktion('#/aktion/wasser').type).toBe('ungueltig');
    expect(parseAktion('#/aktion/wasser?ml=abc').type).toBe('ungueltig');
    expect(parseAktion('#/aktion/loeschen').type).toBe('ungueltig');
  });
  it('erkennt Mini-Lektion und ignoriert alle anderen Adressen', () => {
    expect(parseAktion('#/aktion/mini')).toEqual({ type: 'mini' });
    expect(parseAktion('#/heute')).toBeNull();
    expect(parseAktion('')).toBeNull();
    expect(parseAktion(undefined)).toBeNull();
  });
});

describe('Lern-Raster', () => {
  const meta = { startDate: '2026-11-01' };
  const lern = (min, extra = {}) => ({ learnSec: min * 60, ...extra });
  it('hat Spalten zu je sieben Tagen, Mo bis So, älteste Woche zuerst', () => {
    const r = heatmap({}, '2026-12-20', meta, 4); // 20.12.2026 ist ein Sonntag
    expect(r).toHaveLength(4);
    expect(r.every((c) => c.length === 7)).toBe(true);
    expect(r[3][6].date).toBe('2026-12-20');
    expect(r[0][0].date).toBe('2026-11-23');
  });
  it('stuft nach Lernminuten ein und markiert verpasste, entschuldigte und künftige Tage', () => {
    const days = {
      '2026-12-14': lern(5), '2026-12-15': lern(25), '2026-12-16': lern(45), '2026-12-17': lern(90),
      '2026-12-18': {}, '2026-12-19': { excuse: { accepted: true } },
    };
    const w = heatmap(days, '2026-12-20', meta, 1)[0];
    expect(w.map((c) => c.level)).toEqual([1, 2, 3, 4, 0, 0, 0]);
    expect(w[4].status).toBe('missed');
    expect(w[5].status).toBe('excused');
    expect(w[6].status).toBe('open'); // heute, noch nichts gelernt
    const mitte = heatmap(days, '2026-12-16', meta, 1)[0];
    expect(mitte[3].future).toBe(true);
    expect(mitte[3].status).toBe('none');
  });
  it('stimmt mit dem Streak überein: genau die Tage mit status done zählen', () => {
    const days = { '2026-12-18': lern(10), '2026-12-19': lern(10), '2026-12-20': lern(10) };
    const done = heatmap(days, '2026-12-20', meta, 2).flat().filter((c) => c.status === 'done').length;
    expect(done).toBe(3);
  });
});
