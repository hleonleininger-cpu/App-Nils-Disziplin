import { describe, it, expect, beforeEach } from 'vitest';
import * as store from '../src/core/store.js';
import * as A from '../src/core/actions.js';
import { setSimulated, resetClock } from '../src/lib/clock.js';
import { boardItems } from '../src/engine/woche.js';
import { goalPct } from '../src/engine/programm.js';

const HEUTE = '2027-01-04';
const MORGEN = '2027-01-05';
const eintraege = (d) => boardItems(store.getDay(d), A.carryList(), d, HEUTE);

beforeEach(() => {
  resetClock();
  store.resetAll();
  setSimulated(HEUTE, '10:00');
  A.startFresh();
  A.rollover();
});

describe('Woche zum Ziehen', () => {
  it('zeigt eigene Punkte und Nachholen des Tages, Undatiertes ohne Tag', () => {
    A.addCustom(HEUTE, { title: 'Zimmer', dur: 20 });
    A.addCarry({ kind: 'read', min: 30, when: HEUTE });
    A.addCarry({ kind: 'custom', title: 'Rad putzen', min: 15, when: '' });
    expect(eintraege(HEUTE).map((e) => [e.type, e.title, e.min])).toEqual([['custom', 'Zimmer', 20], ['carry', 'Lesen', 30]]);
    expect(eintraege('').map((e) => e.title)).toEqual(['Rad putzen']);
  });
  it('erledigte Punkte lassen sich nicht ziehen', () => {
    const { id } = A.addCustom(HEUTE, { title: 'Fertig', dur: 10 });
    store.updateDay(HEUTE, (d) => { d.done = { [`custom-${id}`]: true }; });
    expect(eintraege(HEUTE)).toEqual([]);
  });
  it('verschiebt einen eigenen Punkt auf einen anderen Tag und zurück', () => {
    A.addCustom(HEUTE, { title: 'Zimmer', start: '17:00', dur: 20 });
    expect(A.moveOwn(eintraege(HEUTE)[0], MORGEN).ok).toBe(true);
    expect(eintraege(HEUTE)).toEqual([]);
    expect(store.getDay(MORGEN).custom).toMatchObject([{ title: 'Zimmer', start: '17:00', dur: 20 }]);
    expect(A.moveOwn(eintraege(MORGEN)[0], HEUTE).ok).toBe(true);
    expect(eintraege(HEUTE)).toHaveLength(1);
  });
  it('eigener Punkt ohne Tag wird ein Nachhol-Eintrag', () => {
    A.addCustom(HEUTE, { title: 'Zimmer', dur: 20 });
    A.moveOwn(eintraege(HEUTE)[0], '');
    expect(store.getDay(HEUTE).custom).toEqual([]);
    expect(eintraege('').map((e) => [e.title, e.min])).toEqual([['Zimmer', 20]]);
  });
  it('verschiebt Nachhol-Einträge, aber nie in die Vergangenheit', () => {
    A.addCarry({ kind: 'learn', min: 30, when: MORGEN, whenTime: '15:00' });
    expect(A.moveOwn(eintraege(MORGEN)[0], '2027-01-01').ok).toBe(false);
    expect(A.moveOwn(eintraege(MORGEN)[0], '').ok).toBe(true);
    expect(A.carryList()[0]).toMatchObject({ when: '', whenTime: '' });
  });
});

describe('Ziele-Rad', () => {
  it('mittelt den Anteil je Ziel, damit große Zahlen nicht alles bestimmen', () => {
    expect(goalPct({ goals: [{ target: 4, done: 4 }, { target: 250, done: 0 }] })).toBe(50);
    expect(goalPct({ goals: [{ target: 4, done: 9 }] })).toBe(100);
    expect(goalPct({ goals: [] })).toBe(0);
    expect(goalPct(undefined)).toBe(0);
  });
});
