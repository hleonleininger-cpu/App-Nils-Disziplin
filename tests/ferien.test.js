import { describe, it, expect, beforeEach } from 'vitest';
import * as store from '../src/core/store.js';
import * as A from '../src/core/actions.js';
import { setSimulated, resetClock } from '../src/lib/clock.js';
import { freiAm, freiBloecke, naechsteFerien } from '../src/engine/frei.js';
import { buildDay } from '../src/engine/plan.js';
import { computeStreak, dayStatus, dayStats } from '../src/engine/discipline.js';
import { dayChecklist } from '../src/engine/checklist.js';
import { levelFor } from '../src/engine/programm.js';
import { dayStatus as serverStatus } from '../supabase/functions/jarvis-tagesbericht/bericht.js';
import { plan as serverPlan } from '../supabase/functions/jarvis-api/lesen.js';
import { DEFAULT_SETTINGS as S } from '../src/core/defaults.js';
import { DEFAULT_TIMETABLE as TT } from '../src/data/timetable.js';

const plan = (date, D = {}, extra = {}) => buildDay({ date, S, TT, D, ...extra });
const ids = (p) => p.blocks.map((b) => b.id);
const arten = (p) => new Set(p.blocks.map((b) => b.kind));

describe('Ferien und Feiertage NRW', () => {
  it('Weihnachtsferien vom 23.12.2026 bis 6.1.2027, danach Schule', () => {
    expect(freiAm('2026-12-22')).toBeNull();
    expect(freiAm('2026-12-23')).toEqual({ art: 'frei', name: 'Weihnachtsferien' });
    expect(freiAm('2027-01-06').name).toBe('Weihnachtsferien');
    expect(freiAm('2027-01-07')).toBeNull();
  });
  it('Feiertag, selbst eingetragener freier Tag und Urlaub', () => {
    expect(freiAm('2027-05-06')).toEqual({ art: 'frei', name: 'Feiertag' });
    expect(freiAm('2027-02-08', { frei: 'frei' })).toEqual({ art: 'frei', name: 'Schulfrei' });
    expect(freiAm('2027-01-04', { frei: 'urlaub' })).toEqual({ art: 'urlaub', name: 'Urlaub' });
  });
  it('nächste Ferien', () => {
    expect(naechsteFerien('2027-01-10')).toMatchObject({ name: 'Osterferien', von: '2027-03-22', bis: '2027-04-03' });
  });
});

describe('Plan in den Ferien und im Urlaub', () => {
  it('Ferientag: keine Schule, kein Heimweg, Ferienzeiten, Lernen und Lesen bleiben', () => {
    const p = plan('2026-12-23');
    expect(p.frei).toEqual({ art: 'frei', name: 'Weihnachtsferien' });
    expect(arten(p).has('school')).toBe(false);
    expect(ids(p)).not.toContain('lunch');
    expect(p.planWake).toBe(10 * 60);
    expect(p.eveTarget).toBe(23 * 60 + 30);
    expect(ids(p)).toEqual(expect.arrayContaining(['learn', 'read']));
  });
  it('Schultag bleibt wie bisher', () => {
    const p = plan('2027-01-07');
    expect(p.frei).toBeNull();
    expect(arten(p).has('school')).toBe(true);
    expect(p.planWake).toBe(7 * 60);
  });
  it('Urlaub: nur Aufstehen, Lesen, Abendcheck und eigene Punkte', () => {
    const p = plan('2027-01-11', { frei: 'urlaub', custom: [{ id: 'a', title: 'Museum', dur: 60 }] }, {
      carry: [{ id: 'c', kind: 'learn', min: 30, from: '2027-01-08' }],
      comp: { freeMinus: 30, punish: true },
      homework: [{ id: 'h', subject: 'Mathe', title: 'Blatt', remaining: 30 }],
    });
    expect(p.blocks.filter((b) => b.kind !== 'bock').map((b) => b.id).sort()).toEqual(['custom-a', 'evening', 'morning', 'read']);
    expect(p.sportNeedsPick).toBe(false);
  });
  it('Urlaub: selbst eingetragenes Training bleibt', () => {
    const p = plan('2027-01-11', { frei: 'urlaub', picks: { sport: { start: '15:00', dur: 45 } } });
    expect(ids(p)).toContain('sport');
  });
});

describe('Serie, Ziele und Programm', () => {
  const meta = { startDate: '2027-01-01', restores: {} };
  const gelernt = { learnSec: 600 };
  it('Urlaub pausiert die Serie, in Ferien muss man weiter lernen', () => {
    const days = { '2027-01-07': gelernt, '2027-01-08': { frei: 'urlaub' }, '2027-01-09': { frei: 'urlaub' }, '2027-01-10': gelernt };
    expect(computeStreak(days, '2027-01-10', meta)).toBe(2);
    expect(dayStatus({ frei: 'frei' }, '2027-01-08', '2027-01-10', meta)).toBe('missed');
    expect(dayStatus({ frei: 'urlaub', learnSec: 600 }, '2027-01-08', '2027-01-10', meta)).toBe('done');
    expect(serverStatus({ frei: 'urlaub' }, '2027-01-08', '2027-01-10', meta)).toBe('excused');
  });
  it('im Urlaub zählt für den Ring nur Lesen', () => {
    const s = dayStats({ date: '2027-01-11', S, TT, D: { frei: 'urlaub', pages: 5 } });
    expect(s.goals.map((g) => g.id)).toEqual(['read']);
    expect(s.allDone).toBe(true);
  });
  it('Programm: im Urlaub die Notfall-Stufe, Ferien voll', () => {
    expect(levelFor({ frei: 'urlaub' }, plan('2027-01-11', { frei: 'urlaub' }))).toBe('notfall');
    expect(levelFor({}, plan('2026-12-23'))).toBe('voll');
  });
});

describe('Leiste oben', () => {
  it('im Urlaub nur Lesen', () => {
    const p = plan('2027-01-11', { frei: 'urlaub' });
    const s = dayStats({ date: '2027-01-11', S, TT, D: { frei: 'urlaub' } });
    expect(dayChecklist(p, s.goals, 600).items.map((i) => i.id)).toEqual(['read']);
  });
});

describe('Plan für JARVIS', () => {
  it('schlägt im Urlaub in freien Lücken kein Lernen vor', () => {
    const vorschlaege = (day) => serverPlan({ today: '2027-01-11', minuten: 700, day, settings: {}, meta: {} }).luecken.map((l) => l.vorschlag);
    expect(vorschlaege({})).toContain('lernen');
    expect(vorschlaege({ frei: 'urlaub' })).not.toContain('lernen');
  });
});

describe('Zeiträume für die Anzeige', () => {
  it('fasst zusammenhängende Tage gleicher Art zusammen und lässt Vergangenes weg', () => {
    const days = { '2027-01-01': { frei: 'urlaub' }, '2027-02-01': { frei: 'urlaub' }, '2027-02-02': { frei: 'urlaub' }, '2027-02-03': { frei: 'frei' }, '2027-02-10': { water: 1 } };
    expect(freiBloecke(days, '2027-01-15')).toEqual([
      { art: 'urlaub', von: '2027-02-01', bis: '2027-02-02' },
      { art: 'frei', von: '2027-02-03', bis: '2027-02-03' },
    ]);
  });
});

describe('Eintragen in der App', () => {
  beforeEach(() => {
    resetClock();
    store.resetAll();
    setSimulated('2027-01-10', '09:00');
    A.startFresh();
    A.rollover();
  });
  it('trägt jeden Tag des Zeitraums ein und nimmt ihn wieder weg', () => {
    expect(A.setFrei('urlaub', '2027-01-12', '2027-01-14').ok).toBe(true);
    expect(['2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15'].map((d) => store.getDay(d).frei)).toEqual(['urlaub', 'urlaub', 'urlaub', undefined]);
    A.clearFrei('2027-01-13', '2027-01-14');
    expect(freiBloecke(store.allDays(), '2027-01-10')).toEqual([{ art: 'urlaub', von: '2027-01-12', bis: '2027-01-12' }]);
  });
  it('lehnt Vergangenes, verdrehte und zu lange Zeiträume ab', () => {
    for (const [art, von, bis] of [['urlaub', '2027-01-09', '2027-01-12'], ['urlaub', '2027-01-14', '2027-01-12'], ['urlaub', '2027-01-12', '2027-06-12'], ['party', '2027-01-12', '2027-01-12'], ['frei', '', '']]) {
      expect(A.setFrei(art, von, bis).ok).toBe(false);
    }
  });
  it('im Urlaub fragt die App nichts ab', () => {
    A.setFrei('urlaub', '2027-01-10', '2027-01-12');
    expect(A.picksMissing('2027-01-11')).toEqual([]);
    expect(A.picksMissing('2027-01-13')).not.toEqual([]);
  });
  it('nach dem Urlaub: Serie steht noch, nichts bestraft, nichts nachzuholen', () => {
    store.updateDay('2027-01-10', (D) => { D.learnSec = 900; });
    A.setFrei('urlaub', '2027-01-11', '2027-01-13');
    setSimulated('2027-01-14', '09:00');
    A.rollover();
    const m = store.getMeta();
    expect(A.streakNow()).toBe(1);
    expect(m.alerts.filter((a) => a.type === 'missed')).toEqual([]);
    expect(m.comps['2027-01-14']).toBeUndefined();
    expect(m.carry.filter((c) => c.from >= '2027-01-11')).toEqual([]);
  });
});
