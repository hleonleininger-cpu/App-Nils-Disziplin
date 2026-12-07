import { describe, it, expect, beforeEach } from 'vitest';
import * as store from '../src/core/store.js';
import * as A from '../src/core/actions.js';
import { setSimulated, resetClock, todayStr, nowMin, setDayEnd } from '../src/lib/clock.js';
import { fmt } from '../src/lib/dates.js';

beforeEach(() => {
  resetClock();
  setDayEnd(0);
});

describe('Tagesende nach Mitternacht', () => {
  it('ohne Einstellung wechselt der Tag um Mitternacht, wie bisher', () => {
    setSimulated('2026-11-26', '00:30');
    expect(todayStr()).toBe('2026-11-26');
    expect(nowMin()).toBeCloseTo(30);
  });
  it('mit 03:00 gehört 00:30 noch zum Vortag und zählt über 24 Uhr hinaus', () => {
    setDayEnd(180);
    setSimulated('2026-11-26', '00:30');
    expect(todayStr()).toBe('2026-11-25');
    expect(nowMin()).toBeCloseTo(1470);
    expect(fmt(nowMin())).toBe('00:30');
  });
  it('ab dem Tagesende beginnt der neue Tag, davor und davon unberührt der Abend', () => {
    setDayEnd(180);
    setSimulated('2026-11-25', '23:59');
    expect(todayStr()).toBe('2026-11-25');
    setSimulated('2026-11-26', '02:59');
    expect(todayStr()).toBe('2026-11-25');
    setSimulated('2026-11-26', '03:00');
    expect(todayStr()).toBe('2026-11-26');
    expect(nowMin()).toBeCloseTo(180);
    setSimulated('2026-11-26', '07:00');
    expect(todayStr()).toBe('2026-11-26');
  });
  it('Monatswechsel: 00:10 am 1. gehört zum 30. des Vormonats', () => {
    setDayEnd(120);
    setSimulated('2026-12-01', '00:10');
    expect(todayStr()).toBe('2026-11-30');
  });
  it('ungültige Werte schalten die Funktion aus', () => {
    setDayEnd(-5);
    setSimulated('2026-11-26', '00:30');
    expect(todayStr()).toBe('2026-11-26');
    setDayEnd(9999);
    expect(todayStr()).toBe('2026-11-26');
  });
  it('Lernen und Abendcheck um 00:30 landen im Vortag, danach beginnt der neue Tag sauber', () => {
    setDayEnd(180);
    store.resetAll();
    setSimulated('2026-11-25', '20:00');
    A.startFresh();
    A.rollover();
    setSimulated('2026-11-26', '00:30');
    A.rollover();
    expect(todayStr()).toBe('2026-11-25');
    A.addLearnSeconds(todayStr(), 600, { silent: false, future: false });
    expect(store.getDay('2026-11-25').learnSec).toBe(600);
    expect(store.getDay('2026-11-26').learnSec || 0).toBe(0);
    expect(A.planFor(todayStr()).blocks.length).toBeGreaterThan(0);
    A.saveEvening(todayStr(), { rating: 4, words: 'ok' });
    expect(store.getDay('2026-11-25').evening.done).toBe(true);
    expect(store.getDay('2026-11-26').evening).toBeUndefined();
    setSimulated('2026-11-26', '07:00');
    A.rollover();
    expect(todayStr()).toBe('2026-11-26');
    expect(store.getMeta().alerts.filter((a) => a.type === 'missed').length).toBe(0);
  });
});
