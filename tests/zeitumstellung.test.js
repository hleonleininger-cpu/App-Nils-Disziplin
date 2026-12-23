// Zeitumstellung (28.03.2027 Sommerzeit, 31.10.2027 Winterzeit) und Tageswechsel nach Mitternacht über Monats- und Jahresgrenzen.
// Die Tests laufen in Europe/Berlin (tests/zeitzone.setup.js).
import { describe, it, expect, beforeEach } from 'vitest';
import { addDays, diffDays, weekdayIdx, mondayOf, weekType, wallTs, dstShiftMin, ymd, parseYmd } from '../src/lib/dates.js';
import { sleepNight, sleepDebt } from '../src/engine/werkstatt.js';
import { buildDay } from '../src/engine/plan.js';
import { DEFAULT_SETTINGS } from '../src/core/defaults.js';
import { DEFAULT_TIMETABLE } from '../src/data/timetable.js';
import * as store from '../src/core/store.js';
import * as A from '../src/core/actions.js';
import { setSimulated, resetClock, todayStr, nowMin, setDayEnd } from '../src/lib/clock.js';

const SOMMER = '2027-03-28'; // Sonntag, 02:00 wird 03:00
const WINTER = '2027-10-31'; // Sonntag, 03:00 wird 02:00
const WINTER26 = '2026-10-25';

describe('Zeitzone der Tests', () => {
  it('läuft in Berlin, sonst sind die Zeitumstellungs-Tests wertlos', () => {
    expect(new Date(2027, 2, 27, 12).getTimezoneOffset()).toBe(-60);
    expect(new Date(2027, 2, 28, 12).getTimezoneOffset()).toBe(-120);
  });
});

describe('Datumsrechnung über die Zeitumstellung', () => {
  it('addDays und diffDays zählen Kalendertage, nicht 24-Stunden-Blöcke', () => {
    for (const tag of [SOMMER, WINTER, WINTER26]) {
      expect(addDays(addDays(tag, -1), 1)).toBe(tag);
      expect(addDays(tag, 1)).toBe(ymd(new Date(parseYmd(tag).getFullYear(), parseYmd(tag).getMonth(), parseYmd(tag).getDate() + 1)));
      expect(diffDays(addDays(tag, -1), tag)).toBe(1);
      expect(diffDays(tag, addDays(tag, 1))).toBe(1);
    }
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28');
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
    expect(addDays('2027-10-30', 2)).toBe('2027-11-01');
    expect(addDays('2027-03-01', 60)).toBe('2027-04-30');
    expect(diffDays('2027-03-01', '2027-04-01')).toBe(31);
  });
  it('Wochentag, Montag und Wochentyp A/B bleiben in der Umstellungswoche stabil', () => {
    expect(weekdayIdx(SOMMER)).toBe(6);
    expect(mondayOf(SOMMER)).toBe('2027-03-22');
    expect(weekdayIdx('2027-03-29')).toBe(0);
    for (let i = 0; i < 7; i++) expect(weekType(addDays('2027-03-22', i))).toBe(weekType('2027-03-22'));
    expect(weekType('2027-03-29')).not.toBe(weekType(SOMMER));
    expect(weekdayIdx(WINTER)).toBe(6);
    expect(mondayOf(WINTER)).toBe('2027-10-25');
    for (let i = 0; i < 7; i++) expect(weekType(addDays('2027-10-25', i))).toBe(weekType('2027-10-25'));
  });
  it('wallTs: 08:00 bleibt 08:00 Wanduhr, auch am Tag der Umstellung', () => {
    expect(new Date(wallTs('2027-03-27', 480)).toISOString()).toBe('2027-03-27T07:00:00.000Z'); // MEZ = UTC+1
    expect(new Date(wallTs(SOMMER, 480)).toISOString()).toBe('2027-03-28T06:00:00.000Z'); // MESZ = UTC+2 (nicht 07:00Z wie Mitternacht + 8 h)
    expect(new Date(wallTs(SOMMER, 60)).toISOString()).toBe('2027-03-28T00:00:00.000Z'); // 01:00 MEZ
    expect(new Date(wallTs(SOMMER, 150)).getHours()).toBe(3); // 02:30 gibt es nicht, es wird 03:30
    expect(new Date(wallTs(WINTER, 480)).toISOString()).toBe('2027-10-31T07:00:00.000Z'); // MEZ nach der Rückstellung
    expect(new Date(wallTs('2027-10-30', 480)).toISOString()).toBe('2027-10-30T06:00:00.000Z'); // noch MESZ
    expect(new Date(wallTs('2027-06-01', 1500)).toISOString()).toBe('2027-06-01T23:00:00.000Z'); // 01:00 am Folgetag, über Mitternacht hinaus
  });
  it('dstShiftMin: nur in der Nacht der Umstellung ungleich null', () => {
    expect(dstShiftMin(SOMMER)).toBe(-60);
    expect(dstShiftMin(WINTER)).toBe(60);
    expect(dstShiftMin(WINTER26)).toBe(60);
    expect(dstShiftMin('2027-03-27')).toBe(0);
    expect(dstShiftMin('2027-03-29')).toBe(0);
    expect(dstShiftMin('2027-07-15')).toBe(0);
    expect(dstShiftMin('2027-12-31')).toBe(0);
  });
});

describe('Schlaf über die Zeitumstellung', () => {
  const nacht = (tag, bed, wake) => ({ [addDays(tag, -1)]: { sleep: { bed } }, [tag]: { wake } });
  it('Sommerzeit: 23:00 bis 07:00 sind nur 7 Stunden', () => {
    expect(sleepNight(nacht(SOMMER, 1380, 420), SOMMER)).toBe(420);
  });
  it('Winterzeit: 23:00 bis 07:00 sind 9 Stunden', () => {
    expect(sleepNight(nacht(WINTER, 1380, 420), WINTER)).toBe(540);
  });
  it('normale Nächte bleiben unverändert, auch direkt davor und danach', () => {
    expect(sleepNight(nacht('2027-03-27', 1380, 420), '2027-03-27')).toBe(480);
    expect(sleepNight(nacht('2027-03-29', 1380, 420), '2027-03-29')).toBe(480);
    expect(sleepNight(nacht('2027-07-01', 1380, 420), '2027-07-01')).toBe(480);
  });
  it('Wer erst nach der Umstellung einschläft oder davor aufwacht, bekommt keine Korrektur', () => {
    expect(sleepNight(nacht(SOMMER, 1680, 600), SOMMER)).toBe(360); // Bett 04:00, die Umstellung war schon vorbei
    expect(sleepNight(nacht(SOMMER, 1380, 100), SOMMER)).toBe(160); // wach um 01:40, vor der Umstellung
  });
  it('Schlafschuld in der Umstellungswoche: die kurze Nacht zählt als 7 Stunden', () => {
    const days = {};
    for (let i = 20; i <= 28; i++) {
      const d = `2027-03-${i}`;
      days[d] = { sleep: { bed: 1380 }, wake: 420 };
    }
    const r = sleepDebt(days, SOMMER, 480, 7);
    expect(r.nights.find((n) => n.date === SOMMER).dur).toBe(420);
    expect(r.debt).toBe(60);
  });
});

describe('Tagesplan am Tag der Umstellung', () => {
  const ctx = (date, now) => ({ date, S: DEFAULT_SETTINGS, TT: DEFAULT_TIMETABLE, D: {}, now, carry: [], comp: null, topic: null, book: null, homework: [] });
  for (const tag of [SOMMER, '2027-03-29', WINTER, WINTER26, '2027-03-27']) {
    it(`${tag}: Plan ohne Absturz, Blöcke geordnet, jeder Block hat Dauer`, () => {
      for (const now of [null, 0, 119, 180, 600, 1300, 1500]) {
        const d = buildDay(ctx(tag, now));
        expect(d.blocks.length).toBeGreaterThan(0);
        for (const b of d.blocks) {
          expect(Number.isFinite(b.start) && Number.isFinite(b.end), `${b.id} ohne Zeiten`).toBe(true);
          expect(b.end).toBeGreaterThanOrEqual(b.start); // der Platzhalter "Worauf hast du Bock?" hat bewusst 0 Minuten
        }
        expect(new Set(d.blocks.map((b) => b.id)).size).toBe(d.blocks.length);
      }
    });
  }
});

describe('Uhr und Tageswechsel', () => {
  beforeEach(() => {
    resetClock();
    setDayEnd(0);
  });
  it('Umstellung bei Tagesende 03:00: um 01:30 noch Vortag, um 03:00 der neue Tag', () => {
    setDayEnd(180);
    setSimulated('2027-03-28', '01:30');
    expect(todayStr()).toBe('2027-03-27');
    expect(nowMin()).toBeCloseTo(1530);
    setSimulated('2027-03-28', '03:00'); // erste Minute nach der Umstellung
    expect(todayStr()).toBe(SOMMER);
    expect(nowMin()).toBeCloseTo(180);
    setSimulated('2027-03-28', '03:01');
    expect(todayStr()).toBe(SOMMER);
  });
  it('ohne Tagesende wechselt der Tag in der Umstellungsnacht genau um Mitternacht', () => {
    setSimulated('2027-03-27', '23:59');
    expect(todayStr()).toBe('2027-03-27');
    setSimulated('2027-03-28', '00:00');
    expect(todayStr()).toBe(SOMMER);
    setSimulated('2027-03-28', '03:00');
    expect(todayStr()).toBe(SOMMER);
    expect(nowMin()).toBeCloseTo(180);
  });
  it('Jahreswechsel mit Tagesende 03:00: 00:30 am 1. Januar gehört noch zum 31. Dezember', () => {
    setDayEnd(180);
    setSimulated('2027-01-01', '00:30');
    expect(todayStr()).toBe('2026-12-31');
    expect(nowMin()).toBeCloseTo(1470);
    setSimulated('2027-01-01', '03:00');
    expect(todayStr()).toBe('2027-01-01');
  });
  it('Schaltjahr: 00:10 am 1. März 2028 gehört zum 29. Februar', () => {
    setDayEnd(120);
    setSimulated('2028-03-01', '00:10');
    expect(todayStr()).toBe('2028-02-29');
  });
});

describe('Tagesabschluss über Mitternacht, Monats-, Jahres- und Zeitumstellungsgrenze', () => {
  beforeEach(() => {
    resetClock();
    setDayEnd(0);
    store.resetAll();
  });
  const lerne = (tag, min) => A.addLearnSeconds(tag, min * 60, { silent: false, future: false });

  it('drei Tage über den Jahreswechsel: Serie läuft durch, nichts gilt als verpasst', () => {
    setDayEnd(180);
    setSimulated('2026-12-30', '20:00');
    A.startFresh();
    A.rollover();
    lerne('2026-12-30', 20);
    setSimulated('2026-12-31', '21:00');
    A.rollover();
    lerne('2026-12-31', 20);
    setSimulated('2027-01-01', '00:40'); // noch der 31.12.
    A.rollover();
    expect(todayStr()).toBe('2026-12-31');
    lerne(todayStr(), 5);
    expect(store.getDay('2027-01-01').learnSec || 0).toBe(0);
    setSimulated('2027-01-01', '18:00');
    A.rollover();
    lerne('2027-01-01', 20);
    expect(A.streakNow()).toBe(3);
    expect(store.getMeta().alerts.filter((a) => a.type === 'missed')).toHaveLength(0);
  });

  it('über die Sommerzeit-Nacht: Serie bleibt, Tag 28.03. wird normal geführt', () => {
    setDayEnd(180);
    setSimulated('2027-03-26', '19:00');
    A.startFresh();
    A.rollover();
    lerne('2027-03-26', 20);
    setSimulated('2027-03-27', '21:00');
    A.rollover();
    lerne('2027-03-27', 20);
    setSimulated('2027-03-28', '01:30'); // vor der Umstellung, noch der 27.
    A.rollover();
    expect(todayStr()).toBe('2027-03-27');
    setSimulated('2027-03-28', '03:05'); // nach der Umstellung
    A.rollover();
    expect(todayStr()).toBe(SOMMER);
    lerne(SOMMER, 20);
    expect(A.streakNow()).toBe(3);
    setSimulated('2027-03-29', '09:00');
    A.rollover();
    expect(store.getMeta().alerts.filter((a) => a.type === 'missed')).toHaveLength(0);
  });

  it('App tagelang nicht geöffnet: jeder ausgefallene Tag wird genau einmal gewertet', () => {
    setSimulated('2027-03-25', '19:00');
    A.startFresh();
    A.rollover();
    lerne('2027-03-25', 20);
    setSimulated('2027-03-30', '09:00'); // 26. bis 29. liegen dazwischen, darunter die Zeitumstellung
    A.rollover();
    const m1 = JSON.stringify(store.getMeta().lastProcessed);
    expect(store.getMeta().lastProcessed).toBe('2027-03-29');
    A.rollover();
    A.rollover();
    expect(JSON.stringify(store.getMeta().lastProcessed)).toBe(m1); // wiederholtes Aufrufen ändert nichts
    expect(A.streakNow()).toBe(0);
  });
});
