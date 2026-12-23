import { describe, it, expect } from 'vitest';
import { disziplinIndex, indexTrend, tageBisLevel, tageBisRekord, sucheBefehle } from '../src/engine/leistung.js';

const tag = (gelernt, frac = 0, zaehlt = true) => ({ gelernt, frac, zaehlt });
const reihe = (n, t) => Array.from({ length: n }, () => t);

describe('Disziplin-Index', () => {
  it('liegt zwischen 0 und 100', () => {
    expect(disziplinIndex(reihe(14, tag(true, 1)))).toBe(100);
    expect(disziplinIndex(reihe(14, tag(false, 0)))).toBe(0);
    expect(disziplinIndex([tag(true, 7)])).toBe(100);
  });
  it('ohne zählende Tage gibt es keinen Wert', () => {
    expect(disziplinIndex([])).toBe(null);
    expect(disziplinIndex([tag(true, 1, false)])).toBe(null);
  });
  it('nur gelernt sind 60, entschuldigte Tage ändern nichts', () => {
    expect(disziplinIndex(reihe(5, tag(true, 0)))).toBe(60);
    expect(disziplinIndex([...reihe(5, tag(true, 0)), tag(false, 0, false)])).toBe(60);
  });
  it('ein frischer Aussetzer wiegt schwerer als ein alter', () => {
    const gut = reihe(9, tag(true, 1));
    expect(disziplinIndex([...gut, tag(false)])).toBeLessThan(disziplinIndex([tag(false), ...gut]));
  });
  it('der Trend vergleicht mit dem Stand vor einer Woche', () => {
    expect(indexTrend([...reihe(7, tag(false)), ...reihe(7, tag(true, 1))])).toBeGreaterThan(0);
    expect(indexTrend([...reihe(7, tag(true, 1)), ...reihe(7, tag(false))])).toBeLessThan(0);
    expect(indexTrend(reihe(5, tag(true, 1)))).toBe(null);
  });
});

describe('Prognosen', () => {
  it('Tage bis zum Level werden aufgerundet, ohne Punkte gibt es keine', () => {
    expect(tageBisLevel(100, 40)).toBe(3);
    expect(tageBisLevel(1, 500)).toBe(1);
    expect(tageBisLevel(100, 0)).toBe(null);
  });
  it('Rekord: einen Tag mehr als der alte', () => {
    expect(tageBisRekord(9, 12)).toBe(4);
    expect(tageBisRekord(12, 12)).toBe(0);
  });
});

describe('Suche der Kommandozentrale', () => {
  const liste = [{ titel: 'Lernen' }, { titel: 'Bücher', worte: 'lesen' }, { titel: 'Fokus starten' }, { titel: 'Übersicht Lernzeit' }];
  const t = (q) => sucheBefehle(liste, q).map((b) => b.titel);
  it('leer zeigt alles, Anfang kommt vor Mitte', () => {
    expect(t('')).toHaveLength(4);
    expect(t('lern')).toEqual(['Lernen', 'Übersicht Lernzeit']);
  });
  it('findet Umlaute ohne Punkte, Stichworte und Kürzel', () => {
    expect(t('bucher')).toEqual(['Bücher']);
    expect(t('lesen')).toEqual(['Bücher']);
    expect(t('fkst')).toEqual(['Fokus starten']);
    expect(t('xyz')).toEqual([]);
  });
});
