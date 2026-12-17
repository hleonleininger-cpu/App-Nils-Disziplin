import { describe, it, expect, beforeEach } from 'vitest';
import * as store from '../src/core/store.js';
import * as A from '../src/core/actions.js';
import { routinesOn } from '../src/engine/plan.js';
import { setSimulated, resetClock } from '../src/lib/clock.js';

function boot(date, time = '10:00') {
  store.resetAll();
  setSimulated(date, time);
  A.startFresh();
  A.rollover();
}
beforeEach(() => resetClock());

describe('routinesOn', () => {
  const r = { id: 'a', title: 'Dehnen', start: '19:00', dur: 15, days: [0, 2], date: '2026-12-14', until: '' };
  it('gilt nur an gewählten Wochentagen ab Startdatum', () => {
    expect(routinesOn([r], '2026-12-14')).toHaveLength(1); // Mo
    expect(routinesOn([r], '2026-12-15')).toHaveLength(0); // Di
    expect(routinesOn([r], '2026-12-16')).toHaveLength(1); // Mi
    expect(routinesOn([r], '2026-12-07')).toHaveLength(0); // vor Start
  });
  it('endet am Enddatum', () => {
    const u = { ...r, until: '2026-12-16' };
    expect(routinesOn([u], '2026-12-16')).toHaveLength(1);
    expect(routinesOn([u], '2026-12-21')).toHaveLength(0);
  });
  it('ohne Wochentage nur am Datum', () => {
    const o = { ...r, days: [] };
    expect(routinesOn([o], '2026-12-14')).toHaveLength(1);
    expect(routinesOn([o], '2026-12-21')).toHaveLength(0);
  });
  it('verträgt kaputte Daten', () => {
    expect(routinesOn(undefined, '2026-12-14')).toEqual([]);
    expect(routinesOn([null, {}], '2026-12-14')).toEqual([]);
  });
});

describe('Routinen anlegen', () => {
  beforeEach(() => boot('2026-12-14'));
  it('prüft Name, Uhrzeit, Dauer und Datum', () => {
    expect(A.addRoutine({ title: '', start: '19:00' }).ok).toBe(false);
    expect(A.addRoutine({ title: 'X', start: '' }).ok).toBe(false);
    expect(A.addRoutine({ title: 'X', start: '19:00', dur: 2 }).ok).toBe(false);
    expect(A.addRoutine({ title: 'X', start: '19:00', date: 'morgen' }).ok).toBe(false);
    expect(A.addRoutine({ title: 'X', start: '19:00', days: [0], date: '2026-12-14', until: '2026-12-01' }).ok).toBe(false);
    expect(A.getRoutines()).toHaveLength(0);
  });
  it('speichert, ändert und löscht', () => {
    const r = A.addRoutine({ title: 'Dehnen', start: '19:30', dur: 20, days: [4, 0, 0], date: '2026-12-14' });
    expect(r.ok).toBe(true);
    expect(A.getRoutines()[0].days).toEqual([0, 4]);
    expect(A.updateRoutine(r.id, { title: 'Yoga', start: '19:30', dur: 20, days: [0], date: '2026-12-14' }).ok).toBe(true);
    expect(A.getRoutines()[0].title).toBe('Yoga');
    A.removeRoutine(r.id);
    expect(A.getRoutines()).toHaveLength(0);
  });
});

describe('Routinen im Plan', () => {
  beforeEach(() => boot('2026-12-14'));
  it('steht zur festen Uhrzeit im Plan, nur an den gewählten Tagen', () => {
    A.addRoutine({ title: 'Dehnen', start: '21:15', dur: 15, days: [0], date: '2026-12-14' });
    const mo = A.planFor('2026-12-14').blocks.find((b) => b.title === 'Dehnen');
    expect(mo).toBeTruthy();
    expect(mo.routine).toBe(true);
    expect(A.planFor('2026-12-15').blocks.some((b) => b.title === 'Dehnen')).toBe(false);
    expect(A.planFor('2026-12-21').blocks.some((b) => b.title === 'Dehnen')).toBe(true);
  });
  it('gibt keine Punkte', () => {
    A.addRoutine({ title: 'Dehnen', start: '21:15', dur: 15, days: [0], date: '2026-12-14' });
    const b = A.planFor('2026-12-14').blocks.find((x) => x.title === 'Dehnen');
    const before = store.getDay('2026-12-14').points || 0;
    A.finishBlock('2026-12-14', b);
    expect(store.getDay('2026-12-14').points || 0).toBe(before);
  });
  it('„Streichen“ trifft nur diesen Tag', () => {
    A.addRoutine({ title: 'Dehnen', start: '21:15', dur: 15, days: [0], date: '2026-12-14' });
    const b = A.planFor('2026-12-14').blocks.find((x) => x.title === 'Dehnen');
    A.removeBlock('2026-12-14', b.id);
    expect(store.getDay('2026-12-14').skipped?.[b.id]).toBe(true);
    expect(A.getRoutines()).toHaveLength(1);
    expect(A.planFor('2026-12-21').blocks.some((x) => x.title === 'Dehnen')).toBe(true);
  });
});
