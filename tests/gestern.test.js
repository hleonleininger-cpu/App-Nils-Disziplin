import { describe, it, expect, beforeEach } from 'vitest';
import * as store from '../src/core/store.js';
import * as A from '../src/core/actions.js';
import { setSimulated, resetClock, setDayEnd } from '../src/lib/clock.js';

const Y = '2026-11-25';
const T = '2026-11-26';
function missedYesterday() {
  store.resetAll();
  setSimulated(Y, '09:00');
  A.startFresh();
  A.rollover();
  store.updateSettings((s) => (s.autoSportTimes = false));
  A.setSportPick(Y, { name: 'MMA', start: '18:00', dur: 60, travel: 0 });
  setSimulated(T, '10:00');
  A.rollover();
}
beforeEach(() => {
  resetClock();
  setDayEnd(0);
});

describe('Gestern nachtragen', () => {
  it('nur der Vortag lässt sich nachtragen', () => {
    missedYesterday();
    expect(A.canLateEdit(Y)).toBe(true);
    expect(A.canLateEdit(T)).toBe(false);
    expect(A.canLateEdit('2026-11-24')).toBe(false);
  });
  it('Lernzeit am verpassten Tag holt Meldung, Strafe und Wiedereinstieg zurück und gibt Streak-Punkte', () => {
    missedYesterday();
    const m = store.getMeta();
    expect(m.alerts.some((a) => a.type === 'missed' && a.date === Y)).toBe(true);
    expect(m.comps[T]?.punish).toBe(true);
    expect(m.recovery?.missDate).toBe(Y);
    const pts = m.points;
    const r = A.correctLearnTime(Y, 30);
    expect(r).toMatchObject({ ok: true, changed: true, streakGained: true });
    const m2 = store.getMeta();
    expect(m2.alerts.some((a) => a.type === 'missed' && a.date === Y)).toBe(false);
    expect(m2.comps[T]).toBeUndefined();
    expect(m2.recovery).toBeNull();
    expect(m2.points).toBeGreaterThan(pts);
    expect(store.getDay(Y).streakCounted).toBe(true);
  });
  it('angenommene Begründung nimmt die Folgen ebenfalls zurück', () => {
    missedYesterday();
    const v = A.submitExcuse(Y, { cat: 'krank', text: 'Ich hatte gestern Abend starke Kopfschmerzen und lag im Bett.' });
    if (v.ok) {
      expect(store.getMeta().alerts.some((a) => a.type === 'missed' && a.date === Y)).toBe(false);
      expect(store.getMeta().comps[T]).toBeUndefined();
    } else {
      expect(store.getMeta().alerts.some((a) => a.type === 'missed' && a.date === Y)).toBe(true);
    }
  });
  it('Aufgabe von gestern mit echter Uhrzeit abhaken, Punkte und Zeit stimmen, Nachhol-Eintrag fällt weg', () => {
    missedYesterday();
    const b = A.planFor(Y).blocks.find((x) => x.kind === 'sport');
    expect(b).toBeTruthy();
    const p0 = store.getMeta().points;
    const r = A.finishPast(Y, b.id, { start: '23:30', min: 60 });
    expect(r.ok).toBe(true);
    expect(store.getDay(Y).done[b.id]).toMatchObject({ start: 23 * 60 + 30, end: 24 * 60 + 30, min: 60, late: true });
    expect(store.getMeta().points).toBeGreaterThan(p0);
    expect(store.getMeta().carry.some((c) => c.from === Y && c.kind === 'sport')).toBe(false);
    expect(A.finishPast(Y, b.id, { start: '10:00', min: 30 }).ok).toBe(false); // schon erledigt
  });
  it('lehnt falsche Eingaben und andere Tage ab', () => {
    missedYesterday();
    const b = A.planFor(Y).blocks.find((x) => x.kind === 'sport');
    expect(A.finishPast(Y, b.id, { start: 'abc', min: 30 }).ok).toBe(false);
    expect(A.finishPast(Y, b.id, { start: '10:00', min: 2 }).ok).toBe(false);
    expect(A.finishPast('2026-11-20', b.id, { start: '10:00', min: 30 }).ok).toBe(false);
  });
  it('Wasser von gestern setzen, Ziel gibt einmal Punkte', () => {
    missedYesterday();
    const p0 = store.getMeta().points;
    expect(A.setWaterTotal(Y, 1500)).toMatchObject({ ok: true, goal: false });
    expect(store.getMeta().points).toBe(p0);
    expect(A.setWaterTotal(Y, 3200)).toMatchObject({ ok: true, goal: true });
    const p1 = store.getMeta().points;
    expect(p1).toBeGreaterThan(p0);
    A.setWaterTotal(Y, 3500);
    expect(store.getMeta().points).toBe(p1);
    expect(store.getDay(Y).water).toBe(3500);
    expect(A.setWaterTotal(Y, -5).ok).toBe(false);
    expect(A.setWaterTotal('2026-11-20', 1000).ok).toBe(false);
  });
  it('Abendcheck für gestern wird im Vortag gespeichert', () => {
    missedYesterday();
    A.saveEvening(Y, { rating: 3, words: 'spät, aber gemacht' });
    expect(store.getDay(Y).evening.done).toBe(true);
    expect(store.getDay(T).evening).toBeUndefined();
  });
});
