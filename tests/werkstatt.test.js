import { describe, it, expect } from 'vitest';
import * as W from '../src/engine/werkstatt.js';

describe('Karteikarten (Leitner)', () => {
  it('richtig: ein Fach höher und längerer Abstand, falsch: zurück in Fach 1, morgen wieder', () => {
    const a = W.srsAnswer(undefined, true, '2026-12-20');
    expect(a).toMatchObject({ box: 1, due: '2026-12-21', seen: 1, ok: 1 });
    const b = W.srsAnswer(a, true, '2026-12-21');
    expect(b).toMatchObject({ box: 2, due: '2026-12-24' });
    const c = W.srsAnswer({ box: 5, due: '2026-12-01', seen: 9, ok: 9 }, true, '2026-12-20');
    expect(c.box).toBe(5);
    expect(c.due).toBe('2027-01-24'); // 35 Tage
    const d = W.srsAnswer(b, false, '2026-12-24');
    expect(d).toMatchObject({ box: 1, due: '2026-12-25', seen: 3, ok: 2 });
  });
  it('fällig: überfällige zuerst, dann neue, nie künftige', () => {
    const cards = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
    const state = { a: { box: 2, due: '2026-12-18' }, b: { box: 1, due: '2026-12-15' }, c: { box: 3, due: '2026-12-30' } };
    expect(W.srsDue(cards, state, '2026-12-20').map((c) => c.id)).toEqual(['b', 'a', 'd', 'e']);
    expect(W.srsDue(cards, state, '2026-12-20', 2).map((c) => c.id)).toEqual(['b', 'a']);
  });
  it('Statistik zählt neu, fällig und je Fach', () => {
    const cards = ['a', 'b', 'c'].map((id) => ({ id }));
    const s = W.srsStats(cards, { a: { box: 5, due: '2027-01-01' }, b: { box: 1, due: '2026-12-20' }, alt: { box: 2, due: '2026-01-01' } }, '2026-12-20');
    expect(s).toMatchObject({ total: 3, fresh: 1, due: 1, known: 2, mastered: 1 });
  });
});

describe('Zinseszins', () => {
  it('ohne Zins und mit Sparrate: Summe der Einzahlungen', () => {
    const r = W.sparplan({ start: 1000, monthly: 100, ratePct: 0, years: 2 });
    expect(r.value).toBe(3400);
    expect(r.gain).toBe(0);
    expect(r.doubling).toBeNull();
  });
  it('einmalig angelegt: 5 % ergibt nach 10 Jahren 1628,89', () => {
    const r = W.sparplan({ start: 1000, monthly: 0, ratePct: 5, years: 10 });
    expect(r.value).toBeCloseTo(1628.89, 1);
    expect(r.doubling).toBe(14.4);
    expect(r.rows).toHaveLength(11);
  });
  it('begrenzt die Laufzeit und verträgt Unsinn', () => {
    expect(W.sparplan({ years: 500 }).rows).toHaveLength(61);
    expect(W.sparplan({ monthly: 'x', ratePct: 3, years: 1 }).value).toBe(0);
  });
});

describe('Klausuren', () => {
  it('verteilt den Aufwand auf die Tage davor', () => {
    const p = W.examPlan({ date: '2026-12-30', minutes: 300 }, '2026-12-20');
    expect(p.left).toBe(10);
    expect(p.rows).toHaveLength(10);
    expect(p.perDay).toBe(30);
    expect(p.todayMin).toBe(30);
    expect(p.rows.at(-1).date).toBe('2026-12-29'); // der Tag vor der Klausur
  });
  it('kurz vor knapp: wenige Tage, hoher Tagesaufwand wird gemeldet', () => {
    const p = W.examPlan({ date: '2026-12-22', minutes: 300 }, '2026-12-20');
    expect(p.rows).toHaveLength(2);
    expect(p.perDay).toBe(150);
    expect(p.tight).toBe(true);
  });
  it('vorbei: kein Plan; nächste Klausur wird gefunden', () => {
    expect(W.examPlan({ date: '2026-12-01' }, '2026-12-20').rows).toEqual([]);
    const e = [{ id: 1, date: '2026-12-01' }, { id: 2, date: '2027-01-10' }, { id: 3, date: '2026-12-25' }];
    expect(W.nextExam(e, '2026-12-20').id).toBe(3);
    expect(W.nextExam([], '2026-12-20')).toBeNull();
  });
});

describe('Projekte', () => {
  it('Meilensteine liegen aufsteigend zwischen heute und der Frist, der letzte ist die Abgabe', () => {
    const m = W.projectMilestones('2027-02-01', '2026-12-20');
    expect(m).toHaveLength(5);
    expect(m.at(-1)).toMatchObject({ title: 'Abgabe', date: '2027-02-01' });
    for (let i = 1; i < m.length; i++) expect(m[i].date >= m[i - 1].date).toBe(true);
    expect(m[0].date >= '2026-12-20').toBe(true);
  });
  it('bei kurzer Frist rutschen die Meilensteine zusammen, ohne die Frist zu überschreiten', () => {
    const m = W.projectMilestones('2026-12-22', '2026-12-20');
    expect(m.every((x) => x.date <= '2026-12-22' && x.date >= '2026-12-20')).toBe(true);
  });
  it('Fortschritt und nächster Schritt', () => {
    const p = { milestones: [{ done: true }, { done: false, title: 'B' }, { done: false, title: 'C' }] };
    const r = W.projectProgress(p);
    expect(r.done).toBe(1);
    expect(r.next.title).toBe('B');
  });
});

describe('Schlaf', () => {
  const days = {
    '2026-12-17': { sleep: { bed: 1380 } }, // 23:00
    '2026-12-18': { wake: 420, sleep: { bed: 1470 } }, // 07:00, danach 00:30
    '2026-12-19': { wake: 480, sleep: { bed: 1320 } },
    '2026-12-20': { wake: 400 },
  };
  it('Dauer von der Einschlafzeit des Vortags bis zum Aufstehen, auch nach Mitternacht', () => {
    expect(W.sleepNight(days, '2026-12-18')).toBe(480);
    expect(W.sleepNight(days, '2026-12-19')).toBe(450); // 1470 -> 480 (08:00)
    expect(W.sleepNight(days, '2026-12-20')).toBe(520);
  });
  it('unbekannte oder unplausible Nächte zählen nicht', () => {
    expect(W.sleepNight({}, '2026-12-20')).toBeNull();
    expect(W.sleepNight({ '2026-12-19': { sleep: { bed: 100 } }, '2026-12-20': { wake: 200 } }, '2026-12-20')).toBeNull();
  });
  it('Schlafschuld summiert nur das Fehlende zum Ziel', () => {
    const r = W.sleepDebt(days, '2026-12-20', 480, 7);
    expect(r.nights).toHaveLength(3);
    expect(r.debt).toBe(30);
    expect(r.avg).toBe(483);
  });
});

describe('Stimmung und Leistung', () => {
  const mk = (n, sport, rating) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-11-${String(i + 1 + (sport ? 0 : 10)).padStart(2, '0')}`, { learnSec: 3000, done: sport ? { sport: {} } : {}, evening: { done: true, rating } }]));
  it('braucht je Gruppe mindestens drei Tage', () => {
    expect(W.moodInsights({ ...mk(2, true, 5), ...mk(2, false, 2) }, '2026-12-20').out.find((o) => o.factor === 'Sport')).toBeUndefined();
  });
  it('findet den Unterschied zwischen Tagen mit und ohne Sport', () => {
    const r = W.moodInsights({ ...mk(4, true, 5), ...mk(4, false, 3) }, '2026-12-20');
    expect(r.rated).toBe(8);
    expect(r.out.find((o) => o.factor === 'Sport')).toMatchObject({ yes: 5, no: 3, diff: 2 });
  });
});

describe('Wochenreview', () => {
  it('vergleicht mit der Vorwoche', () => {
    const days = {
      '2026-12-07': { learnSec: 1800 }, '2026-12-08': { learnSec: 1800 },
      '2026-12-14': { learnSec: 3600, done: { sport: {} } }, '2026-12-15': { learnSec: 600 },
    };
    const r = W.weekReview(days, { startDate: '2026-12-01' }, '2026-12-15');
    expect(r.cur.learnMin).toBe(70);
    expect(r.prev.learnMin).toBe(60);
    expect(r.cur.sport).toBe(1);
    expect(r.cur.best).toEqual({ date: '2026-12-14', min: 60 });
    expect(r.lines[0]).toContain('+10 Min zur Vorwoche');
  });
});

describe('Wochenreview: Schon erledigt', () => {
  it('wertet Dauer und Güte aus, ignoriert normale Einträge und Müll', () => {
    const days = {
      '2026-12-14': { done: { a: { early: true, quality: 3, min: 30 }, b: { min: 20 }, c: null } },
      '2026-12-15': { done: { a: { early: true, quality: 1, min: 15 }, b: { early: true, min: 10 } } },
    };
    const r = W.weekReview(days, { startDate: '2026-12-01' }, '2026-12-15');
    expect(r.cur.early).toEqual({ n: 3, min: 55, good: 1, weak: 1, avg: 2 });
    expect(r.lines.find((l) => l.startsWith('Schon erledigt'))).toBe('Schon erledigt: 3 Mal, 55 Minuten, Güte im Schnitt 2 von 3 (1 gut, 1 schwach).');
  });
  it('keine Zeile ohne Einträge', () => {
    const r = W.weekReview({ '2026-12-14': { learnSec: 600 } }, { startDate: '2026-12-01' }, '2026-12-15');
    expect(r.cur.early.n).toBe(0);
    expect(r.lines.some((l) => l.startsWith('Schon erledigt'))).toBe(false);
  });
});

describe('Skills und Training', () => {
  it('Level wächst mit Sitzungen und Wissensstand, endet bei Mark X', () => {
    expect(W.skillOf({}).level).toBe(0);
    expect(W.markName(0)).toBe('Prototyp');
    const s = W.skillOf({ sessions: 6, k: 60, teachPassed: 1 });
    expect(s.level).toBe(3);
    expect(W.markName(3)).toBe('Mark III');
    expect(W.skillOf({ sessions: 500, k: 100, teachPassed: 5 }).level).toBe(10);
  });
  const hist = [{ date: '2026-12-10', exercises: [{ name: 'Bankdrücken', sets: [{ kg: 60, reps: 8 }, { kg: 60, reps: 8 }, { kg: 50, reps: 10 }] }] }];
  it('Training: alle schweren Sätze geschafft, dann 2,5 kg mehr', () => {
    expect(W.trainingSuggest(hist, ' bankdrücken ')).toMatchObject({ last: 60, next: 62.5, up: true });
    hist.push({ date: '2026-12-13', exercises: [{ name: 'Bankdrücken', sets: [{ kg: 62.5, reps: 8 }, { kg: 62.5, reps: 6 }] }] });
    expect(W.trainingSuggest(hist, 'Bankdrücken')).toMatchObject({ last: 62.5, next: 62.5, up: false });
    expect(W.trainingSuggest(hist, 'Kniebeuge')).toBeNull();
    expect(W.volume(hist[0])).toBe(60 * 8 * 2 + 50 * 10);
  });
});

describe('Sprachbefehle', () => {
  it('ordnet Sätze Befehlen zu', () => {
    expect(W.parseSprache('Next')).toEqual({ cmd: 'next' });
    expect(W.parseSprache('was jetzt?')).toEqual({ cmd: 'next' });
    expect(W.parseSprache('Status')).toEqual({ cmd: 'status' });
    expect(W.parseSprache('Guten Morgen')).toEqual({ cmd: 'morning' });
    expect(W.parseSprache('ich habe 500 ml Wasser getrunken')).toEqual({ cmd: 'wasser', ml: 500 });
    expect(W.parseSprache('Wasser')).toEqual({ cmd: 'wasser', ml: 250 });
    expect(W.parseSprache('trinke 5000 ml')).toEqual({ cmd: 'wasser', ml: 1000 });
    expect(W.parseSprache('Done')).toEqual({ cmd: 'done' });
    expect(W.parseSprache('Abendcheck')).toEqual({ cmd: 'evening' });
  });
  it('lässt Unverständliches liegen', () => {
    expect(W.parseSprache('blablabla')).toBeNull();
    expect(W.parseSprache('')).toBeNull();
    expect(W.parseSprache(null)).toBeNull();
  });
});

describe('Training einlesen', () => {
  it('liest Übungen mit Sätzen in verschiedenen Schreibweisen', () => {
    const r = W.parseTrainingText('Bankdrücken 60x8 60 x 8, 50×10\nKniebeuge: 80kg x 5 82,5x5\n');
    expect(r.errors).toEqual([]);
    expect(r.exercises).toEqual([
      { name: 'Bankdrücken', sets: [{ kg: 60, reps: 8 }, { kg: 60, reps: 8 }, { kg: 50, reps: 10 }] },
      { name: 'Kniebeuge', sets: [{ kg: 80, reps: 5 }, { kg: 82.5, reps: 5 }] },
    ]);
  });
  it('meldet Zeilen ohne Namen oder ohne Satz, statt sie still zu verwerfen', () => {
    const r = W.parseTrainingText('Klimmzüge\n60x8\nRudern 40x10');
    expect(r.errors).toEqual(['Klimmzüge', '60x8']);
    expect(r.exercises).toHaveLength(1);
  });
  it('lehnt unsinnige Zahlen ab', () => {
    expect(W.parseTrainingText('Bank 9999x8').errors).toHaveLength(1);
    expect(W.parseTrainingText('Bank 60x0').errors).toHaveLength(1);
  });
});

describe('Morgenbriefing', () => {
  it('zeigt nur, was zutrifft', () => {
    const l = W.briefingLines({ today: '2026-12-21', streak: 4, exam: { title: 'Mathe', date: '2026-12-23' }, cardsDue: 3, homeworkOpen: 1, debt: 120, weekday: 6, next: 'Lernen (16:00)' });
    expect(l).toEqual(['Serie: 4 Tage.', 'Als Nächstes: Lernen (16:00).', 'Mathe: in 2 Tagen.', '3 Karteikarten warten.', '1 Hausaufgabe offen.', 'Du hast diese Woche 2 Std Schlaf zu wenig. Geh heute früher ins Bett.', 'Sonntag: Wirf einen Blick auf deinen Wochenrückblick.']);
  });
  it('lässt weit entfernte Klausuren weg und beginnt ohne Serie neu', () => {
    const l = W.briefingLines({ today: '2026-12-21', streak: 0, exam: { title: 'Bio', date: '2027-02-01' } });
    expect(l).toEqual(['Serie: heute fängst du neu an.']);
  });
});
