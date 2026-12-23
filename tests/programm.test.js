import { describe, it, expect } from 'vitest';
import * as P from '../src/engine/programm.js';

const prog = P.parseProgram(JSON.stringify({
  start: '2027-01-01',
  habits: [
    { id: 'lesen', name: 'Lesen', auto: 'read', voll: 30, lang: 30, notfall: 10 },
    { id: 'lernen', name: 'Lernen', auto: 'learn', voll: 30, lang: 30, notfall: 30 },
    { id: 'extra', name: 'Extra', voll: 60, lang: 30, notfall: 10 },
    { id: 'sport', name: 'Sport', auto: 'sport', voll: 90, lang: 90, notfall: 0 },
  ],
  months: { '2027-01': { theme: 'T', mission: 'M', skill: 'S', tasks: ['a', 'b'], goals: [{ text: 'G', target: 3 }] } },
})).program;
const nichts = { learnMin: 0, read: false, sport: false };

describe('Stufe', () => {
  it('langer Schultag wird von selbst „lang“, Wochenende und früher Schluss bleiben „voll“', () => {
    expect(P.levelFor({}, { weekend: false, schoolEnd: 15 * 60 + 20 })).toBe('lang');
    expect(P.levelFor({}, { weekend: false, schoolEnd: 13 * 60 })).toBe('voll');
    expect(P.levelFor({}, { weekend: true, schoolEnd: null })).toBe('voll');
  });
  it('die eigene Wahl gewinnt', () => {
    expect(P.levelFor({ program: { level: 'notfall' } }, { weekend: true })).toBe('notfall');
  });
});

describe('Tag', () => {
  it('zählt App-Stand und eigene Minuten zusammen', () => {
    const d = P.dayState(prog, { program: { min: { lernen: 10, extra: 30 } } }, { learnMin: 20, read: true, sport: false }, 'lang');
    expect(d.habits.map((h) => h.done)).toEqual([true, true, true, false]);
    expect([d.done, d.of]).toEqual([3, 4]);
  });
  it('was 0 Minuten verlangt, ist frei und zählt nicht', () => {
    const d = P.dayState(prog, {}, nichts, 'notfall');
    expect(d.habits[3].free).toBe(true);
    expect(d.of).toBe(3);
  });
});

describe('Monat', () => {
  const stateFor = (done) => (date) => P.dayState(prog, { program: { min: done[date] || {} } }, nichts, 'voll');
  it('bewertet nur Tage ab Programmstart bis gestern', () => {
    const r = P.monthReport(prog, '2027-01', '2027-01-05', stateFor({ '2027-01-01': { extra: 60 }, '2027-01-02': { extra: 60 } }), () => ({}));
    expect(r.days).toBe(4);
    expect(r.habits.find((h) => h.id === 'extra')).toMatchObject({ done: 2, of: 4, pct: 50 });
    expect(r.verdict).toBe('neu');
  });
  it('vor dem Start gibt es keine Bewertung', () => {
    expect(P.monthReport(prog, '2027-01', '2026-12-23', stateFor({}), () => ({})).days).toBe(0);
  });
  it('drei Tage in Folge ausgelassen wird gemeldet', () => {
    const all = { lesen: 30, lernen: 30, sport: 90 };
    const st = stateFor({ '2027-01-02': all, '2027-01-03': all, '2027-01-04': all });
    expect(P.slipping(prog, '2027-01-05', st).map((h) => h.id)).toEqual(['extra']);
    expect(P.slipping(prog, '2027-01-03', st)).toEqual([]);
  });
  it('Tagesaufgabe wechselt durch die Liste', () => {
    expect(['2027-01-01', '2027-01-02', '2027-01-03'].map((d) => P.taskFor(prog, d))).toEqual(['a', 'b', 'a']);
  });
});

describe('Einlesen', () => {
  it('meldet kaputte Dateien statt abzustürzen', () => {
    expect(P.parseProgram('nicht json').error).toMatch(/JSON/);
    expect(P.parseProgram('{"habits":[]}').error).toBeTruthy();
    expect(P.parseProgram('null').error).toBeTruthy();
  });
  it('gibt Zielen eine Nummer und klemmt Minuten', () => {
    expect(prog.months['2027-01'].goals[0]).toMatchObject({ id: 'z1', target: 3, done: 0 });
    const p = P.parseProgram('{"habits":[{"name":"X","voll":-5,"lang":"30"}]}').program;
    expect(p.habits[0]).toMatchObject({ voll: 0, lang: 30, notfall: 0 });
  });
});
