import { describe, it, expect } from 'vitest';
import { dayChecklist, dueAlarms, openCount } from '../src/engine/checklist.js';
import { buildDay } from '../src/engine/plan.js';
import { DEFAULT_SETTINGS } from '../src/core/defaults.js';
import { DEFAULT_TIMETABLE } from '../src/data/timetable.js';
import * as disc from '../src/engine/discipline.js';

const S = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
const TT = DEFAULT_TIMETABLE;
const m = (h, mi = 0) => h * 60 + mi;
const base = { wake: m(7), done: { lunch: { start: 920, end: 960, min: 40 } } };
const day = (D, now, date = '2026-11-25') => {
  const plan = buildDay({ date, S, TT, D: { ...base, ...D }, now });
  const stats = disc.dayStats({ date, S, TT, D: { ...base, ...D }, now });
  return { plan, goals: stats.goals };
};
const picks = { sport: { name: 'MMA', start: '18:30', dur: 90, travel: 40 }, learn: { mode: 'school', subject: 'Mathe', time: { start: '17:00', dur: 45 } }, read: { bookId: 'x', time: { start: '17:45', dur: 20 } } };

describe('Checkliste der drei Kernpunkte', () => {
  it('ohne Trainingszeit: Training ist "Zeit eintragen", Lernen und Lesen offen mit Uhrzeit', () => {
    const { plan, goals } = day({}, m(16, 10));
    const l = dayChecklist(plan, goals, m(16, 10));
    expect(l.items.map((i) => [i.id, i.state])).toEqual([['sport', 'unplanned'], ['learn', 'open'], ['read', 'open']]);
    expect(l.open).toBe(3);
    expect(l.items.find((i) => i.id === 'learn').time).toBeGreaterThanOrEqual(m(16));
  });
  it('eingeplant, aber noch nicht dran: offen mit Uhrzeit', () => {
    const { plan, goals } = day({ picks }, m(16, 10));
    const l = dayChecklist(plan, goals, m(16, 10));
    expect(l.items.find((i) => i.id === 'sport')).toMatchObject({ state: 'open', time: m(18, 30) });
    expect(l.items.find((i) => i.id === 'learn')).toMatchObject({ state: 'open', time: m(17) });
  });
  it('überfällig, wenn die eigene Zeit vorbei ist und nichts gestartet wurde', () => {
    const { plan, goals } = day({ picks }, m(17, 30));
    const l = dayChecklist(plan, goals, m(17, 30));
    expect(l.items.find((i) => i.id === 'learn').state).toBe('late');
  });
  it('läuft, erledigt und verpasst', () => {
    const run = day({ picks, started: { learn: { min: m(17), ts: 1 } } }, m(17, 20));
    expect(dayChecklist(run.plan, run.goals, m(17, 20)).items.find((i) => i.id === 'learn').state).toBe('running');
    const done = day({ picks, learnSec: 45 * 60, done: { ...base.done, learn: { start: m(17), end: m(17, 45), min: 45 } } }, m(17, 50));
    const ld = dayChecklist(done.plan, done.goals, m(17, 50));
    expect(ld.items.find((i) => i.id === 'learn').state).toBe('done');
    expect(ld.open).toBe(2);
    const missed = day({ picks }, m(21));
    const lm = dayChecklist(missed.plan, missed.goals, m(21));
    expect(lm.items.find((i) => i.id === 'sport').state).toBe('missed');
    expect(lm.missed.length).toBeGreaterThanOrEqual(1);
  });
  it('Zahl am Symbol: offene Kernpunkte plus verpasste Zusatzpunkte', () => {
    const { plan, goals } = day({ picks }, m(16));
    expect(openCount(dayChecklist(plan, goals, m(16)))).toBe(3);
  });
});

describe('Große Erinnerungen', () => {
  const alarms = (D, now, shown = new Set(), snooze = {}) => dueAlarms(day(D, now).plan, now, shown, snooze);
  it('Beginn eines eingeplanten Blocks: genau dann, einmal', () => {
    expect(alarms({ picks }, m(16, 59))).toHaveLength(0);
    const a = alarms({ picks }, m(17, 0));
    expect(a[0]).toMatchObject({ type: 'start', block: { kind: 'learn' } });
    expect(alarms({ picks }, m(17, 0), new Set([a[0].key]))).toHaveLength(0); // schon gezeigt
  });
  it('gestartete Blöcke lösen keinen Alarm aus', () => {
    expect(alarms({ picks, started: { learn: { min: m(17), ts: 1 } } }, m(17, 5)).some((x) => x.block.kind === 'learn')).toBe(false);
  });
  it('Training: Vorwarnung 10 Minuten vor Beginn des Hinwegs, vor dem Beginn selbst', () => {
    expect(alarms({ picks }, m(17, 49)).some((x) => x.type === 'soon')).toBe(false);
    const a = alarms({ picks }, m(18, 0));
    expect(a[0]).toMatchObject({ type: 'soon', block: { kind: 'sport' }, at: m(18, 10) });
  });
  it('Schlummern: nach 10 Minuten kommt er wieder', () => {
    const a = alarms({ picks }, m(17, 0))[0];
    expect(alarms({ picks }, m(17, 5), new Set(), { [a.key]: m(17, 10) })).toHaveLength(0);
    expect(alarms({ picks }, m(17, 10), new Set(), { [a.key]: m(17, 10) }).some((x) => x.key === a.key)).toBe(true);
  });
  it('Abendcheck ab der Richtzeit, solange er offen ist', () => {
    // Lernen und Lesen sind erledigt: dann ist der Abendcheck ab der Richtzeit dran
    const fin = { learnSec: 7200, done: { learn: { start: m(16), end: m(16, 45), min: 45 }, 'learn-2': { start: m(18), end: m(18, 45), min: 45 }, read: { start: m(17), end: m(17, 20), min: 20 } } };
    const ev = day(fin, m(21, 40)).plan.blocks.find((b) => b.id === 'evening');
    expect(alarms(fin, ev.start - 1).some((x) => x.type === 'evening')).toBe(false);
    expect(alarms(fin, ev.start + 1).some((x) => x.type === 'evening')).toBe(true);
    expect(alarms({ ...fin, evening: { done: true } }, ev.start + 1).some((x) => x.type === 'evening')).toBe(false);
  });
  it('höchstens ein Alarm zurzeit, wichtigster zuerst', () => {
    const a = alarms({ picks: { ...picks, learn: { mode: 'school', subject: 'Mathe', time: { start: '18:05', dur: 45 } } } }, m(18, 10));
    expect(a[0].type).toBe('soon');
  });
});
