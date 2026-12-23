import { describe, it, expect } from 'vitest';
import * as T from '../src/engine/alltag.js';

describe('Listen', () => {
  it('Zeilen werden gesäubert, ohne Leerzeilen und Doppelte, höchstens 20', () => {
    expect(T.lines('  Zähne putzen \n\nBett machen\nZähne putzen\n')).toEqual(['Zähne putzen', 'Bett machen']);
    expect(T.lines(Array.from({ length: 30 }, (_, i) => `p${i}`).join('\n'))).toHaveLength(20);
    expect(T.lines(undefined)).toEqual([]);
  });
  it('leere Liste fällt weg, Liste ohne Namen heißt "Liste"', () => {
    const a = T.cleanAlltag({ lists: [{ id: 'x', name: '', items: 'a\nb' }, { id: 'y', name: '', items: '' }, { id: 'z', name: 'Abend', items: ['c'] }], supps: 'Eins\nZwei' });
    expect(a.lists).toEqual([{ id: 'x', name: 'Liste', items: ['a', 'b'] }, { id: 'z', name: 'Abend', items: ['c'] }]);
    expect(a.supps).toEqual(['Eins', 'Zwei']);
    expect(T.cleanAlltag(null)).toEqual({ lists: [], supps: [] });
  });
  it('zählt nur Haken von Punkten, die es noch gibt', () => {
    const checks = { [T.suppKey('a')]: true, [T.suppKey('weg')]: true };
    expect(T.progress(['a', 'b'], T.suppKey, checks)).toEqual({ done: 1, total: 2 });
    expect(T.progress([], T.suppKey, undefined)).toEqual({ done: 0, total: 0 });
  });
});

describe('Stimmung', () => {
  it('füllt die Bewertung für die Auswertung, ohne einen Abendcheck zu überschreiben', () => {
    const days = { '2027-01-01': { evening: { rating: 2 } }, '2027-01-02': { water: 5 } };
    const out = T.withMood(days, { '2027-01-01': { mood: 5 }, '2027-01-02': { mood: 4 }, '2027-01-03': { mood: 1 }, '2027-01-04': { text: 'nur Text' } });
    expect(out['2027-01-01'].evening.rating).toBe(2);
    expect(out['2027-01-02']).toEqual({ water: 5, evening: { rating: 4 } });
    expect(out['2027-01-03'].evening.rating).toBe(1);
    expect(out['2027-01-04']).toBeUndefined();
    expect(days['2027-01-02'].evening).toBeUndefined();
  });
});

describe('Tipps', () => {
  it('nach Stand', () => {
    expect(T.tipSupps(0, 0)).toMatch(/Trag/);
    expect(T.tipSupps(1, 3)).toBe('Noch 2 offen.');
    expect(T.tipSupps(3, 3)).toMatch(/Alles/);
    expect(T.tipEssen(0)).toMatch(/gegessen/);
    expect(T.tipEssen(3)).toMatch(/Drei/);
    expect(T.tipStimmung(null)).toMatch(/Tipp/);
    expect(T.tipStimmung(1)).toMatch(/jemand/);
  });
});
