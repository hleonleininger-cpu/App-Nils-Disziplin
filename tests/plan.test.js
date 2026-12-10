import { describe, it, expect } from 'vitest';
import { weekType, isoWeek, weekdayIdx } from '../src/lib/dates.js';
import { buildDay } from '../src/engine/plan.js';
import { DEFAULT_SETTINGS } from '../src/core/defaults.js';
import { DEFAULT_TIMETABLE } from '../src/data/timetable.js';

const S = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
S.autoSportTimes = true; // diese Tests prüfen die automatische Planung. Eigene Zeiten: siehe unten
const TT = DEFAULT_TIMETABLE;
const m = (h, mi = 0) => h * 60 + mi;

describe('Wochentyp', () => {
  it('KW46 B, KW47 A, KW48 B', () => {
    expect(isoWeek('2026-11-17').week).toBe(47);
    expect(weekType('2026-11-09')).toBe('B');
    expect(weekType('2026-11-16')).toBe('A');
    expect(weekType('2026-11-22')).toBe('A');
    expect(weekType('2026-11-23')).toBe('B');
    expect(weekType('2026-11-30')).toBe('A');
  });
  it('läuft über den Jahreswechsel fortlaufend weiter', () => {
    // 2026 hat KW 53; die Folgewoche ab 4.1.2027 muss B sein, weil 28.12. A ist
    expect(weekType('2026-12-28')).toBe('A');
    expect(weekType('2027-01-04')).toBe('B');
  });
  it('Flip dreht um', () => {
    expect(weekType('2026-11-23', true)).toBe('A');
  });
  it('Wochentage', () => {
    expect(weekdayIdx('2026-11-23')).toBe(0);
  });
});

describe('Plan Woche B, Montag 23.11.', () => {
  const date = '2026-11-23';
  it('hat Deutsch, Erdkunde, Freistunde 5/6 und Englisch', () => {
    const d = buildDay({ date, S, TT, now: null });
    const school = d.blocks.filter((b) => b.kind === 'school').map((b) => b.title);
    expect(school).toEqual(['Deutsch', 'Erdkunde', 'Englisch']);
    expect(d.windows).toHaveLength(1);
    expect(d.windows[0].start).toBe(m(11, 35));
    expect(d.windows[0].end).toBe(m(13, 10));
    const win = d.blocks.find((b) => b.window);
    expect(win.kind).toBe('learn');
    expect(win.dur).toBe(95);
  });
  it('Handball fest 18:30 bis 20:15, Abendcheck 21:30', () => {
    const d = buildDay({ date, S, TT, now: null });
    const h = d.blocks.find((b) => b.id === 'handball');
    expect([h.start, h.end]).toEqual([m(18, 30), m(20, 15)]);
    expect(d.blocks.find((b) => b.id === 'evening').start).toBe(m(21, 30));
  });
  it('kein Block überlappt einen festen Termin', () => {
    const d = buildDay({ date, S, TT, now: m(15, 30) });
    const fixed = d.blocks.filter((b) => b.fixed && b.dur > 0);
    for (const b of d.blocks.filter((x) => !x.fixed && x.dur > 0 && x.status === 'pending')) {
      for (const f of fixed) expect(b.start < f.end && f.start < b.end).toBe(false);
    }
  });
});

describe('Plan Woche A, Montag 16.11.', () => {
  it('keine Freistunde, Schule bis 15:20', () => {
    const d = buildDay({ date: '2026-11-16', S, TT, now: null });
    expect(d.windows).toHaveLength(0);
    expect(d.schoolEnd).toBe(m(15, 20));
  });
});

describe('Ausfall', () => {
  it('Ausfall der 3./4. Stunde an einem Dienstag (A) macht ein Fenster, aber ohne Gym (Gym liegt abends)', () => {
    const d = buildDay({ date: '2026-12-01', S, TT, D: { cancelled: [3, 4] }, now: null });
    expect(d.windows).toHaveLength(1);
    const w = d.windows[0];
    expect(w.start).toBe(m(9, 40));
    expect(w.minutes).toBe(95);
    expect(w.options.map((o) => o.kind)).toEqual(expect.arrayContaining(['learn', 'read']));
    expect(w.options.map((o) => o.kind)).not.toContain('sd'); // Selbstverteidigung ist standardmäßig aus
    expect(w.options.map((o) => o.kind)).not.toContain('sport');
    expect(w.options.map((o) => o.kind)).not.toContain('free');
    expect(w.source).toBe('ausfall');
  });
  it('Ausfall am Joggen-Tag: Joggen passt ins Fenster und wird dann nicht doppelt geplant', () => {
    // Mi 2.12. (Woche A) = Joggen; 5/6 fällt aus: 11:35-13:10
    const D = { cancelled: [5, 6], assign: { w695: 'sport' } };
    const Sj = { ...S, sport: { ...S.sport, 2: { type: 'jog' } } }; // Joggen ist wählbar, aber nicht mehr Standard
    const d = buildDay({ date: '2026-12-02', S: Sj, TT, D, now: null });
    const sports = d.blocks.filter((b) => b.kind === 'sport');
    expect(sports).toHaveLength(1);
    expect(sports[0].window).toBe(true);
    expect(sports[0].dur).toBe(45);
  });
  it('Schulschluss rückt vor, wenn die letzte Stunde ausfällt', () => {
    const d = buildDay({ date: '2026-11-16', S, TT, D: { cancelled: [7, 8] }, now: null });
    expect(d.schoolEnd).toBe(m(13, 10));
  });
});

describe('Verschlafen', () => {
  it('Wochenende: alles verschiebt sich', () => {
    const date = '2026-11-28'; // Samstag
    const d1 = buildDay({ date, S, TT, now: null });
    const d2 = buildDay({ date, S, TT, D: { wake: m(11, 0), done: {} }, now: null });
    expect(d1.blocks.find((b) => b.id === 'morning').start).toBe(m(10));
    expect(d2.blocks.find((b) => b.id === 'morning').start).toBe(m(11));
    expect(d2.bockStart).toBe(m(11, 30));
  });
  it('Schulstunden vor der tatsächlichen Aufstehzeit werden als verschlafen markiert', () => {
    const d = buildDay({ date: '2026-11-23', S, TT, D: { wake: m(9, 0) }, now: m(9, 5) });
    const first = d.blocks.find((b) => b.kind === 'school');
    expect(first.status).toBe('slept');
  });
});

describe('Freizeit (neues Modell)', () => {
  it('jeder genommene 15-Minuten-Block steht vorn im Plan und schiebt den Rest nach hinten', () => {
    const D = { wake: m(7), done: { lunch: { start: 790, end: 800, min: 10 } } };
    const a = buildDay({ date: '2026-11-24', S, TT, D, now: m(15) });
    const b = buildDay({ date: '2026-11-24', S, TT, D: { ...D, freeSlots: 1 }, now: m(15) });
    const free = b.blocks.find((x) => x.kind === 'free');
    expect(free.dur).toBe(15);
    expect(free.start).toBe(m(15));
    const learnA = a.blocks.find((x) => x.id === 'learn');
    const learnB = b.blocks.find((x) => x.id === 'learn');
    expect(learnB.start).toBe(learnA.start + 15);
  });
  it('ohne Druck gibt es keinen Freizeitblock und kein Limit', () => {
    const d = buildDay({ date: '2026-11-24', S, TT, D: { wake: m(7) }, now: m(15) });
    expect(d.blocks.find((x) => x.kind === 'free')).toBeUndefined();
  });
});

describe('Selbstverteidigung, Gym, Handball', () => {
  const D0 = { wake: m(7), done: { lunch: { start: 790, end: 800, min: 10 } } };
  it('Selbstverteidigung ist standardmäßig aus und taucht im Plan nicht auf', () => {
    for (const date of ['2026-11-24', '2026-11-26', '2026-11-29', '2026-11-23']) {
      const d = buildDay({ date, S, TT, D: D0, now: m(15) });
      expect(d.blocks.some((x) => x.kind === 'sd'), date).toBe(false);
    }
  });
  it('Selbstverteidigung (wenn eingeschaltet): jeden Tag 15 Minuten, auch an Gym-Tagen, und fällt nicht aus dem Plan', () => {
    const Sd = { ...S, sdMinutes: 15 };
    for (const date of ['2026-11-24', '2026-11-26', '2026-11-29', '2026-11-23']) {
      const d = buildDay({ date, S: Sd, TT, D: D0, now: m(15) });
      const sd = d.blocks.find((x) => x.kind === 'sd');
      expect(sd, date).toBeDefined();
      expect(sd.dur).toBe(15);
      expect(sd.sub).toMatch(/Seilspringen/);
      expect(d.overflow.some((o) => o.kind === 'sd'), date).toBe(false);
    }
  });
  it('Gym liegt frühestens ab 19:00, hat überall dieselbe Dauer und eine Beschreibung nach Uhrzeit', () => {
    const d = buildDay({ date: '2026-11-24', S, TT, D: D0, now: m(15) }); // Di = Gym
    const g = d.blocks.find((x) => x.id === 'sport');
    expect(g.title).toBe('Gym');
    expect(g.start).toBeGreaterThanOrEqual(m(19));
    expect(g.dur).toBe(75);
    expect(g.sub).toBe('Training am Abend, inklusive Hin- und Rückweg');
    expect(g.sub).not.toMatch(/Min/);
    const mid = buildDay({ date: '2026-11-24', S, TT, D: D0, now: m(18) });
    expect(mid.blocks.find((x) => x.id === 'sport').sub).toMatch(/^Training am Abend/);
    // Um 20:32 passen 75 Minuten vor den Abendcheck nicht mehr: Gym fällt nicht gekürzt oder falsch beschriftet an, sondern wandert auf morgen
    const late = buildDay({ date: '2026-11-24', S, TT, D: D0, now: m(20, 32) });
    expect(late.blocks.find((x) => x.id === 'sport')).toBeUndefined();
    expect(late.overflow.some((o) => o.id === 'sport')).toBe(true);
  });
  it('Joggen darf schon um 16:00 liegen', () => {
    const d = buildDay({ date: '2026-11-25', S: { ...S, sport: { ...S.sport, 2: { type: 'jog' } } }, TT, D: D0, now: m(15) }); // Mi auf Joggen gestellt
    const j = d.blocks.find((x) => x.id === 'sport');
    expect(j.title).toBe('Joggen');
    expect(j.start).toBeLessThan(m(19));
    expect(j.start).toBeGreaterThanOrEqual(m(16));
  });
  it('Handball: Hin- und Rückweg je 20 Minuten fest eingeplant (Mo und Fr)', () => {
    const mo = buildDay({ date: '2026-11-23', S, TT, now: null });
    const hin = mo.blocks.find((x) => x.id === 'handball-hin');
    const rueck = mo.blocks.find((x) => x.id === 'handball-rueck');
    expect([hin.start, hin.end]).toEqual([m(18, 10), m(18, 30)]);
    expect([rueck.start, rueck.end]).toEqual([m(20, 15), m(20, 35)]);
    const fr = buildDay({ date: '2026-11-27', S, TT, now: null });
    expect(fr.blocks.find((x) => x.id === 'handball-hin').start).toBe(m(17, 40));
  });
  it('Handball an anderen Tagen als Mo/Fr wird ignoriert', () => {
    const S2 = JSON.parse(JSON.stringify(S));
    S2.sport[2] = { type: 'handball', start: '18:00', end: '20:00' };
    const d = buildDay({ date: '2026-11-25', S: S2, TT, now: null });
    expect(d.blocks.find((x) => x.id === 'handball')).toBeUndefined();
  });
});

describe('Hausaufgaben', () => {
  it('werden mit Aufwand eingeplant, in Stücken von höchstens 60 Minuten, vor dem Lernen', () => {
    const hw = [{ id: 'h1', subject: 'Mathe', title: 'Blatt 4', due: '2026-11-26', effort: 120, remaining: 120 }];
    const D = { wake: m(7), done: { lunch: { start: 790, end: 800, min: 10 } } };
    const d = buildDay({ date: '2026-11-24', S, TT, D, homework: hw, now: m(15) });
    const b = d.blocks.find((x) => x.kind === 'hw');
    expect(b.dur).toBe(60);
    expect(b.title).toMatch(/Mathe/);
    // Hausaufgaben zählen zum Lernziel (45 Min): 60 Minuten Hausaufgaben ersetzen den Themenblock
    expect(d.blocks.find((x) => x.id === 'learn')).toBeUndefined();
  });
  it('kürzere Hausaufgaben lassen Platz für ein kürzeres Thema (Gesamtziel bleibt 45 Min)', () => {
    const hw = [{ id: 'h2', subject: 'Englisch', title: 'Vokabeln', effort: 20, remaining: 20 }];
    const D = { wake: m(7), done: { lunch: { start: 790, end: 800, min: 10 } } };
    const d = buildDay({ date: '2026-11-24', S, TT, D, homework: hw, now: m(16) });
    const h = d.blocks.find((x) => x.kind === 'hw');
    const l = d.blocks.find((x) => x.id === 'learn');
    expect(h.dur + l.dur).toBe(45);
  });
  it('nach einem erledigten Stück kommt das nächste', () => {
    const hw = [{ id: 'h1', subject: 'Mathe', title: 'Blatt 4', effort: 120, remaining: 60 }];
    const D = { wake: m(7), hwChunks: { h1: 1 }, done: { lunch: { start: 790, end: 800, min: 10 }, 'hw-h1-1': { start: 900, end: 960, min: 60 } } };
    const d = buildDay({ date: '2026-11-24', S, TT, D, homework: hw, now: m(16, 5) });
    expect(d.blocks.filter((x) => x.kind === 'hw').map((x) => x.status)).toEqual(['done', 'pending']);
  });
});

describe('Aktuell', () => {
  it('um 7:00 ist Aufstehen dran', () => {
    const d = buildDay({ date: '2026-11-23', S, TT, now: m(7, 0) });
    expect(d.current.id).toBe('morning');
  });
  it('nach dem Mittag kommt zuerst "Worauf hast du Bock?"', () => {
    const D = { wake: m(7), done: { lunch: { start: 790, end: 820, min: 30 } } };
    const d = buildDay({ date: '2026-11-24', S, TT, D, now: m(13, 40) });
    expect(d.current.id).toBe('bock');
  });
  it('mit Wahl "lernen" beginnt die Lernaufgabe sofort', () => {
    const D = { wake: m(7), done: { lunch: { start: 790, end: 820, min: 30 } }, choice: { kind: 'learn' } };
    const d = buildDay({ date: '2026-11-24', S, TT, D, now: m(13, 45) });
    expect(d.current.kind).toBe('learn');
    expect(d.current.start).toBe(m(13, 45));
  });
  it('ab 21:30 ist der Abendcheck dran, wenn Lernen und Lesen erledigt sind', () => {
    const D = { wake: m(7), learnSec: 7200, done: { learn: { start: m(16), end: m(16, 45), min: 45 }, 'learn-2': { start: m(18), end: m(18, 45), min: 45 }, read: { start: m(17), end: m(17, 20), min: 20 } } };
    const d = buildDay({ date: '2026-11-24', S, TT, D, now: m(21, 40) });
    expect(d.current.id).toBe('evening');
  });
  it('ab 21:30 kommen offenes Lernen und Lesen vor den Abendcheck, er rückt dahinter', () => {
    const d = buildDay({ date: '2026-11-24', S, TT, D: { wake: m(7) }, now: m(21, 40) });
    expect(d.overflow.some((o) => o.kind === 'learn' || o.kind === 'read')).toBe(false);
    const lastTask = Math.max(...d.blocks.filter((b) => ['learn', 'read'].includes(b.kind)).map((b) => b.end));
    expect(d.blocks.find((b) => b.id === 'evening').start).toBeGreaterThanOrEqual(lastTask);
  });
  it('Aufgaben, die nicht mehr passen, landen im Overflow', () => {
    const d = buildDay({ date: '2026-11-24', S, TT, D: { wake: m(7), choice: { kind: 'free' } }, now: m(21, 0) });
    expect(d.overflow.length).toBeGreaterThan(0);
  });
});

describe('Regressionen aus dem E2E-Lauf', () => {
  it('verpasste Freistunde ersetzt nicht den Lernblock am Nachmittag', () => {
    // Mo 23.11. (Woche B): 5/6 frei, es ist 15:40 und nichts gelernt
    const D = { wake: m(7), choice: { kind: 'learn' }, done: { lunch: { start: 15 * 60 + 20, end: 15 * 60 + 35, min: 15 } } };
    const d = buildDay({ date: '2026-11-23', S, TT, D, now: m(15, 40) });
    expect(d.blocks.find((b) => b.window).status).toBe('missed');
    expect(d.current.kind).toBe('learn');
  });
  it('vorzeitig abgehaktes Mittag bringt die Bock-Frage nach vorn', () => {
    const D = { wake: m(7), done: { lunch: { start: 15 * 60 + 20, end: 15 * 60 + 35, min: 15 } } };
    const d = buildDay({ date: '2026-11-23', S, TT, D, now: m(15, 40) });
    expect(d.current.id).toBe('bock');
  });
  it('wer nach 2 Stunden nicht aufgestanden meldet, bleibt nicht im Aufsteh-Block hängen', () => {
    const d = buildDay({ date: '2026-11-28', S, TT, now: m(14, 0) });
    expect(d.current.id).not.toBe('morning');
  });
  it('nach einer kurzen Lernsitzung kommt weiteres Lernen dran, bis das Ziel erreicht ist', () => {
    const D = { wake: m(7), learnSec: 6 * 60, done: { learn: { start: 900, end: 906, min: 6 }, lunch: { start: 900, end: 905, min: 5 } }, choice: { kind: 'learn' } };
    const d = buildDay({ date: '2026-11-24', S, TT, D, now: m(16) });
    expect(d.blocks.some((b) => b.id === 'learn-2' && b.status === 'pending')).toBe(true);
  });
});

describe('Tauschen über Block-ID', () => {
  it('wählt den regulären Sport-Block, auch wenn ein Nachhol-Sport existiert', () => {
    const D = { wake: m(7), choice: { kind: 'sport', id: 'sport' }, done: { lunch: { start: 790, end: 800, min: 10 } } };
    const carry = [{ id: 'abc', kind: 'sport', min: 30, from: '2026-11-23' }];
    const d = buildDay({ date: '2026-12-01', S, TT, D, carry, now: m(15) });
    expect(d.current.id).toBe('sport');
    expect(d.blocks.some((b) => b.id === 'carry-abc')).toBe(true);
  });
});

describe('Abendcheck ohne feste Uhrzeit, Gym 75 Minuten inklusive Weg', () => {
  const D = { wake: m(7), learnSec: 3600, done: { lunch: { start: 790, end: 800, min: 10 }, learn: { start: 900, end: 960, min: 60 }, sd: { start: 960, end: 975, min: 15 }, read: { start: 975, end: 995, min: 20 } } };
  it('Gym darf auch um 20:10 beginnen und dauert unverändert 75 Minuten', () => {
    const d = buildDay({ date: '2026-11-24', S, TT, D: { ...D, choice: { kind: 'sport', id: 'sport' } }, now: m(20, 10) });
    const g = d.blocks.find((x) => x.id === 'sport');
    expect(g.start).toBe(m(20, 10));
    expect(g.dur).toBe(75);
    expect(g.end).toBe(m(21, 25));
  });
  it('Heute und Plan zeigen dieselbe Dauer: die Beschreibung enthält keine Minutenzahl', () => {
    const d = buildDay({ date: '2026-11-24', S, TT, D, now: m(18) });
    const g = d.blocks.find((x) => x.id === 'sport');
    expect(g.dur).toBe(75);
    expect(g.sub).not.toMatch(/\d/);
  });
  it('der Abendcheck wird nach dem Gym reserviert und startet nicht vor dem Ende des Gym', () => {
    const d = buildDay({ date: '2026-11-24', S, TT, D: { ...D, choice: { kind: 'sport', id: 'sport' } }, now: m(20, 10) });
    const e = d.blocks.find((x) => x.id === 'evening');
    expect(e.start).toBeGreaterThanOrEqual(m(21, 25));
    expect(e.fixed).toBe(false);
  });
  it('wird nicht als verpasst gewertet und drängt nicht, bevor Nils zu Hause sein kann', () => {
    // Gym läuft bis 21:25, um 21:30 ist der Abendcheck erst "bereit", Status bleibt offen
    const d = buildDay({ date: '2026-11-24', S, TT, D: { ...D, started: { sport: { min: m(20, 10), ts: 1 } } }, now: m(21, 0) });
    expect(d.current.id).toBe('sport');
    const late = buildDay({ date: '2026-11-24', S, TT, D: { ...D, done: { ...D.done, sport: { start: m(20, 10), end: m(21, 25), min: 75 } } }, now: m(23, 59) });
    expect(late.blocks.find((x) => x.id === 'evening').status).toBe('pending');
  });
  it('der Abendcheck zählt nicht als "nächster fester Termin"', () => {
    const d = buildDay({ date: '2026-11-24', S, TT, D, now: m(18) });
    expect(d.nextFixed?.kind).not.toBe('evening');
  });
});


describe('Eigener Sport', () => {
  it('erscheint mit eigenem Namen und eigener Dauer im Plan', () => {
    const S2 = JSON.parse(JSON.stringify(S));
    S2.sport[1] = { type: 'custom', name: 'Boxen', dur: 50 };
    const day = buildDay({ date: '2026-11-24', S: S2, TT, now: m(7) });
    const b = day.blocks.find((x) => x.kind === 'sport');
    expect(b).toBeTruthy();
    expect(b.title).toBe('Boxen');
    expect(b.dur).toBe(50);
  });
  it('ohne Namen heißt er Sport', () => {
    const S2 = JSON.parse(JSON.stringify(S));
    S2.sport[1] = { type: 'custom', name: '  ', dur: 40 };
    const b = buildDay({ date: '2026-11-24', S: S2, TT, now: m(7) }).blocks.find((x) => x.kind === 'sport');
    expect(b.title).toBe('Sport');
  });
});

describe('Projekt-Block', () => {
  it('Dauer und Text stammen aus derselben Quelle, auch wenn der Block gekürzt wird', () => {
    const S2 = JSON.parse(JSON.stringify(S));
    S2.project = 'Euro Wellness: Produktliste anlegen';
    for (const date of ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28']) {
      for (const now of [m(7), m(15), m(18), m(20)]) {
        const b = buildDay({ date, S: S2, TT, now }).blocks.find((x) => x.kind === 'project');
        if (b) expect(b.sub).toBe(`${b.dur} Min dranbleiben`);
      }
    }
  });
});


describe('Drei Kernaufgaben und Heimweg', () => {
  it('Schule bis 15:20, Heimweg 40 Minuten: zu Hause um 16:00, danach beginnt der freie Teil des Tages', () => {
    for (const date of ['2026-11-23', '2026-11-25', '2026-11-26', '2026-11-27']) { // Mo, Mi, Do, Fr
      const d = buildDay({ date, S, TT, D: { wake: m(7) }, now: m(8) });
      const way = d.blocks.find((x) => x.id === 'lunch');
      expect(way.title).toBe('Heimweg');
      expect(way.start).toBe(m(15, 20));
      expect(way.end).toBe(m(16));
      expect(d.bockStart, date).toBe(m(16));
      const first = d.blocks.filter((x) => ['learn', 'read', 'hw'].includes(x.kind) && !x.window && x.status === 'pending').sort((a, b) => a.start - b.start)[0];
      expect(first.start, date).toBeGreaterThanOrEqual(m(16));
    }
  });
  it('Dienstag endet die Schule um 13:10, zu Hause um 13:50', () => {
    const d = buildDay({ date: '2026-11-24', S, TT, D: { wake: m(7) }, now: m(8) });
    expect(d.schoolEnd).toBe(m(13, 10));
    expect(d.bockStart).toBe(m(13, 50));
  });
  it('der Heimweg ist einstellbar', () => {
    const d = buildDay({ date: '2026-11-23', S: { ...S, commute: 25 }, TT, D: { wake: m(7) }, now: m(8) });
    expect(d.bockStart).toBe(m(15, 45));
  });
  it('pro Tag genau drei Kernaufgaben: Lernen, Sport, Lesen (ohne Selbstverteidigung, ohne Projekt)', () => {
    for (const date of ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']) {
      const d = buildDay({ date, S, TT, D: { wake: m(7) }, now: m(8) });
      // Lernen kann auch als Block in einer Freistunde stehen (dann gibt es nachmittags keinen zweiten)
      const kinds = [...new Set(d.blocks.filter((x) => !['morning', 'school', 'lunch', 'bock', 'evening', 'travel'].includes(x.kind)).map((x) => x.kind))].sort();
      expect(kinds, date).toEqual(['learn', 'read', 'sport']);
      expect(d.blocks.filter((x) => x.kind === 'learn').reduce((a, x) => a + x.dur, 0), date).toBeLessThanOrEqual(100);
      expect(d.overflow, date).toEqual([]);
    }
  });
});

describe('Verzögerung melden', () => {
  const D0 = { wake: m(7), done: { lunch: { start: 920, end: 960, min: 40 } } };
  it('alles, was nach der Meldung geplant ist, rückt um die genannte Zeit nach hinten', () => {
    const vorher = buildDay({ date: '2026-11-25', S, TT, D: D0, now: m(16, 5) });
    const dl = { id: 'd1', reason: 'Esse noch', min: 20, at: m(16, 5) };
    const nachher = buildDay({ date: '2026-11-25', S, TT, D: { ...D0, delays: [dl] }, now: m(16, 5) });
    const b = nachher.blocks.find((x) => x.kind === 'delay');
    expect(b.title).toBe('Esse noch');
    expect(b.start).toBe(m(16, 5));
    expect(b.end).toBe(m(16, 25));
    for (const kind of ['learn', 'read', 'sport']) {
      const v = vorher.blocks.find((x) => x.kind === kind && x.status === 'pending');
      const n = nachher.blocks.find((x) => x.kind === kind && x.status === 'pending');
      expect(n.start, kind).toBeGreaterThanOrEqual(v.start);
    }
    const first = nachher.blocks.filter((x) => ['learn', 'read', 'hw'].includes(x.kind) && x.status === 'pending').sort((a, c) => a.start - c.start)[0];
    expect(first.start).toBeGreaterThanOrEqual(m(16, 25));
    // nichts überlappt
    const real = nachher.blocks.filter((x) => x.dur > 0 && x.status !== 'skipped' && x.kind !== 'bock' && x.kind !== 'evening').sort((a, c) => a.start - c.start);
    for (let i = 1; i < real.length; i++) expect(real[i].start, `${real[i - 1].id} -> ${real[i].id}`).toBeGreaterThanOrEqual(real[i - 1].end);
  });
  it('die laufende Verzögerung ist das Aktuelle, danach geht es mit der nächsten Aufgabe weiter', () => {
    const dl = { id: 'd1', reason: 'Esse noch', min: 20, at: m(16, 5) };
    const mid = buildDay({ date: '2026-11-25', S, TT, D: { ...D0, delays: [dl] }, now: m(16, 10) });
    expect(mid.current.kind).toBe('delay');
    const after = buildDay({ date: '2026-11-25', S, TT, D: { ...D0, delays: [dl] }, now: m(16, 30) });
    expect(after.current.kind).not.toBe('delay');
  });
  it('vorzeitig beendet rückt der Rest wieder vor', () => {
    const lang = buildDay({ date: '2026-11-25', S, TT, D: { ...D0, delays: [{ id: 'd1', reason: 'x', min: 40, at: m(16, 5) }] }, now: m(16, 5) });
    const kurz = buildDay({ date: '2026-11-25', S, TT, D: { ...D0, delays: [{ id: 'd1', reason: 'x', min: 10, at: m(16, 5), ended: true }] }, now: m(16, 15) });
    const f = (d) => d.blocks.find((x) => x.kind === 'learn' && x.status === 'pending').start;
    expect(f(kurz)).toBeLessThan(f(lang));
  });
  it('eine sehr lange Verzögerung am Abend schiebt Aufgaben in den Überlauf statt sie zu überlagern', () => {
    const d = buildDay({ date: '2026-11-25', S, TT, D: { ...D0, delays: [{ id: 'd1', reason: 'Besuch', min: 120, at: m(19) }] }, now: m(19) });
    const real = d.blocks.filter((x) => x.dur > 0 && x.status !== 'skipped' && x.kind !== 'bock' && x.kind !== 'evening').sort((a, c) => a.start - c.start);
    for (let i = 1; i < real.length; i++) expect(real[i].start).toBeGreaterThanOrEqual(real[i - 1].end);
  });
});

describe('Eigene Zeiten für Training, Lernen und Lesen', () => {
  const Sm = { ...S, autoSportTimes: false }; // Standard: keine automatischen Trainingszeiten
  const D0 = { wake: m(7), done: { lunch: { start: 920, end: 960, min: 40 } } };
  const real = (d) => d.blocks.filter((x) => x.dur > 0 && x.status !== 'skipped' && x.kind !== 'bock' && x.kind !== 'evening').sort((a, c) => a.start - c.start);
  it('ohne Eintrag gibt es keine Trainingszeit im Plan, aber der Hinweis zum Auswählen', () => {
    const d = buildDay({ date: '2026-11-25', S: Sm, TT, D: D0, now: m(16) }); // Mi = Gym
    expect(d.blocks.some((x) => x.kind === 'sport')).toBe(false);
    expect(d.sportNeedsPick).toBe(true);
    const mo = buildDay({ date: '2026-11-23', S: Sm, TT, D: D0, now: m(16) }); // Mo = Handball
    expect(mo.blocks.some((x) => x.kind === 'sport' || x.kind === 'travel')).toBe(false);
  });
  it('Training mit Beginn, Dauer und Fahrzeit: Hinweg, Training, Rückweg genau dort, der Rest drumherum', () => {
    const picks = { sport: { name: 'Boxen', start: '18:30', dur: 90, travel: 40 } };
    const d = buildDay({ date: '2026-11-25', S: Sm, TT, D: { ...D0, picks }, now: m(16) });
    const sp = d.blocks.find((x) => x.kind === 'sport');
    expect([sp.title, sp.start, sp.end]).toEqual(['Boxen', m(18, 30), m(20)]);
    const hin = d.blocks.find((x) => x.id === 'sport-hin');
    const back = d.blocks.find((x) => x.id === 'sport-rueck');
    expect([hin.start, hin.end]).toEqual([m(18, 10), m(18, 30)]);
    expect([back.start, back.end]).toEqual([m(20), m(20, 20)]);
    const r = real(d);
    for (let i = 1; i < r.length; i++) expect(r[i].start, `${r[i - 1].id}->${r[i].id}`).toBeGreaterThanOrEqual(r[i - 1].end);
    expect(d.sportNeedsPick).toBe(false);
  });
  it('Handball geht genauso, mit anderer Fahrzeit', () => {
    const d = buildDay({ date: '2026-11-23', S: Sm, TT, D: { ...D0, picks: { sport: { name: 'Handball', start: '18:00', dur: 120, travel: 60 } } }, now: m(16) });
    expect(d.blocks.find((x) => x.id === 'sport-hin').dur).toBe(30);
    expect(d.blocks.find((x) => x.id === 'sport-rueck').start).toBe(m(20));
    expect(d.blocks.find((x) => x.kind === 'sport').icon).toBe('ball');
  });
  it('Lernen und Lesen mit eigener Zeit stehen genau dort als Fenster', () => {
    const picks = { learn: { mode: 'school', subject: 'Mathe', what: 'Blatt 4', time: { start: '17:00', dur: 50 } }, read: { bookId: 'x', time: { start: '20:30', dur: 25 } }, sport: { name: 'Gym', start: '18:30', dur: 75, travel: 30 } };
    const d = buildDay({ date: '2026-11-25', S: Sm, TT, D: { ...D0, picks }, now: m(16) });
    const l = d.blocks.find((x) => x.kind === 'learn');
    const r = d.blocks.find((x) => x.kind === 'read');
    expect([l.start, l.dur, l.scheduled]).toEqual([m(17), 50, true]);
    expect([r.start, r.dur, r.scheduled]).toEqual([m(20, 30), 25, true]);
    const all = real(d);
    for (let i = 1; i < all.length; i++) expect(all[i].start).toBeGreaterThanOrEqual(all[i - 1].end);
  });
  it('mit Eintrag sieht der Tag aus wie vorher, nur zu deinen Zeiten: Lernen, Sport, Lesen', () => {
    const d = buildDay({ date: '2026-11-25', S: Sm, TT, D: { ...D0, picks: { sport: { name: 'Gym', start: '19:00', dur: 75, travel: 40 } } }, now: m(16) });
    const kinds = [...new Set(d.blocks.filter((x) => !['morning', 'school', 'lunch', 'bock', 'evening', 'travel'].includes(x.kind)).map((x) => x.kind))].sort();
    expect(kinds).toEqual(['learn', 'read', 'sport']);
    expect(d.overflow).toEqual([]);
  });
  it('gestartet und erledigt wird das Training wie jede andere Aufgabe', () => {
    const picks = { sport: { name: 'MMA', start: '18:00', dur: 60, travel: 20 } };
    const run = buildDay({ date: '2026-11-25', S: Sm, TT, D: { ...D0, picks, started: { sport: { min: m(18, 5), ts: 1 } } }, now: m(18, 30) });
    expect(run.blocks.find((x) => x.kind === 'sport').status).toBe('running');
    const done = buildDay({ date: '2026-11-25', S: Sm, TT, D: { ...D0, picks, done: { ...D0.done, sport: { start: m(18, 5), end: m(19, 5), min: 60 } } }, now: m(19, 10) });
    expect(done.sportDone).toBe(true);
  });
  it('mit eingeschalteten automatischen Zeiten bleibt alles wie früher (Gym ab 19:00)', () => {
    const d = buildDay({ date: '2026-11-25', S, TT, D: D0, now: m(16) });
    expect(d.blocks.find((x) => x.kind === 'sport').start).toBeGreaterThanOrEqual(m(19));
    expect(d.sportNeedsPick).toBe(false);
  });
});

describe('Plan selbst verändern', () => {
  const D0 = { wake: m(7), done: { lunch: { start: 920, end: 960, min: 40 } } };
  it('geänderter Beginn, Dauer und Titel gelten für den Tag, der Rest wird drumherum geplant', () => {
    const d = buildDay({ date: '2026-11-25', S, TT, D: { ...D0, edits: { read: { start: '17:30', dur: 35, title: 'Lesen: Kapitel 3' } } }, now: m(16) });
    const r = d.blocks.find((x) => x.kind === 'read');
    expect([r.title, r.start, r.dur, r.scheduled]).toEqual(['Lesen: Kapitel 3', m(17, 30), 35, true]);
    const all = d.blocks.filter((x) => x.dur > 0 && x.status !== 'skipped' && !['bock', 'evening'].includes(x.kind)).sort((a, c) => a.start - c.start);
    for (let i = 1; i < all.length; i++) expect(all[i].start).toBeGreaterThanOrEqual(all[i - 1].end);
  });
  it('eigene Punkte stehen im Plan, mit und ohne Uhrzeit', () => {
    const custom = [{ id: 'c1', title: 'Zimmer aufräumen', start: '17:00', dur: 25 }, { id: 'c2', title: 'Friseur anrufen', start: '', dur: 10 }];
    const d = buildDay({ date: '2026-11-25', S, TT, D: { ...D0, custom }, now: m(16) });
    const a = d.blocks.find((x) => x.id === 'custom-c1');
    const b = d.blocks.find((x) => x.id === 'custom-c2');
    expect([a.title, a.start, a.dur]).toEqual(['Zimmer aufräumen', m(17), 25]);
    expect(b.start).toBeGreaterThanOrEqual(m(16));
  });
  it('Nachholen: Eintrag mit Tag erscheint nur an diesem Tag, zur gewählten Uhrzeit', () => {
    const carry = [{ id: 'x1', kind: 'learn', title: 'Vokabeln', min: 30, from: '2026-11-20', when: '2026-11-26', whenTime: '17:00', manual: true }];
    const vorher = buildDay({ date: '2026-11-25', S, TT, D: D0, carry, now: m(16) });
    expect(vorher.blocks.some((x) => x.carryId === 'x1')).toBe(false);
    const dann = buildDay({ date: '2026-11-26', S, TT, D: { wake: m(7) }, carry, now: m(16) });
    const c = dann.blocks.find((x) => x.carryId === 'x1');
    expect([c.title, c.start, c.dur]).toEqual(['Nachholen: Vokabeln', m(17), 30]);
  });
  it('Nachholen ohne Tag bleibt automatisch, wie bisher', () => {
    const carry = [{ id: 'y1', kind: 'read', min: 20, from: '2026-11-20' }];
    const d = buildDay({ date: '2026-11-25', S, TT, D: D0, carry, now: m(16) });
    expect(d.blocks.some((x) => x.carryId === 'y1')).toBe(true);
  });
});
