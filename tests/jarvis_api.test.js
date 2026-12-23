import { describe, it, expect } from 'vitest';
import * as L from '../supabase/functions/jarvis-api/lesen.js';
import * as S from '../supabase/functions/jarvis-api/schreiben.js';
import { buildDay } from '../src/engine/plan.js';
import { DEFAULT_SETTINGS } from '../src/core/defaults.js';
import { DEFAULT_TIMETABLE } from '../src/data/timetable.js';
import { weekReview, moodInsights } from '../src/engine/werkstatt.js';
import { pickTopic, progressOf, statusOf } from '../src/engine/learning.js';
import { DEFAULT_TOPICS } from '../src/data/topics.js';
import { BUILTIN_PACKS } from '../src/data/packs/index.js';
import { listKey, suppKey } from '../src/engine/alltag.js';
import { parseTrainingText, projectMilestones, projectProgress } from '../src/engine/werkstatt.js';

const TODAY = '2026-12-20'; // Sonntag
const lern = (min, extra = {}) => ({ learnSec: min * 60, ...extra });
const kb = (o) => L.groesse(L.antwort(o));

describe('jarvis-api v1: Hülle', () => {
  it('kennt genau die elf lesenden Aktionen', () => {
    expect(L.LESEN).toEqual(['heute', 'tagesbericht', 'woche', 'ziele', 'klausuren', 'training', 'schlaf', 'karten', 'projekte', 'plan', 'analyse']);
    expect(L.gueltigeAktion('hausaufgabe')).toBe(false);
    expect(L.gueltigeAktion('')).toBe(false);
  });
  it('Antwort und Fehler tragen v=1 und feste Felder', () => {
    expect(L.antwort({ a: 1 })).toEqual({ ok: true, v: 1, daten: { a: 1 } });
    expect(L.fehler('verboten', 'x')).toEqual({ ok: false, v: 1, fehler: { code: 'verboten', hinweis: 'x' } });
  });
});

describe('jarvis-api v1: heute und ziele', () => {
  const day = lern(47, { water: 1500, pages: 12, done: { sport: { min: 60 }, lunch: { min: 5 } } });
  it('heute: flache Zahlen, offene Hausaufgaben begrenzt, ohne Freitext', () => {
    const hw = Array.from({ length: 20 }, (_, i) => ({ id: 'h' + i, subject: 'Mathe', title: 'Aufgabe ' + i, due: '2026-12-2' + (i % 10), remaining: 30, done: i === 0 }));
    const h = L.heute({ today: TODAY, day, meta: { points: 640 }, days: { [TODAY]: day }, homework: hw });
    expect(h).toMatchObject({ datum: TODAY, serie: 1, punkte: 640, lernen_min: 47, wasser_ml: 1500, seiten: 12, sport_erledigt: true, hausaufgaben_offen: 19 });
    expect(h.erledigt).toEqual(['sport']);
    expect(h.hausaufgaben).toHaveLength(8);
    expect(kb(h)).toBeLessThan(L.MAX_BYTES);
  });
  it('ziele: Wochenendziel, Anteil und "alle erreicht" wie die drei Ringe der App', () => {
    const S = { learnTarget: { wk: 45, we: 60 }, waterGoal: 3000 };
    const z = L.ziele({ today: TODAY, day, settings: S });
    expect(z.lernen_ziel_min).toBe(60); // Sonntag = Wochenende
    expect(z.anteil_prozent).toBe(Math.round(((47 / 60 + 1 + 1) / 3) * 100));
    expect(z.alle_erreicht).toBe(false);
    expect(L.ziele({ today: TODAY, day: lern(60, { pages: 1, done: { sport: {} } }), settings: S }).alle_erreicht).toBe(true);
  });
  it('ziele ohne Tag und ohne Einstellungen fällt auf die Standardwerte', () => {
    const z = L.ziele({ today: '2026-12-21', day: undefined, settings: undefined });
    expect([z.lernen_ziel_min, z.wasser_ziel_ml, z.anteil_prozent]).toEqual([45, 3000, 0]);
  });
});

describe('jarvis-api v1: projekte', () => {
  const proj = (id, title, due, done = 0) => ({ id, title, due, milestones: projectMilestones(due, '2026-12-01').map((m, i) => ({ ...m, done: i < done })) });
  it('projekte: Fortschritt wie die App, nächster Meilenstein mit Id, Überfälliges gezählt', () => {
    const p = proj('p1', 'Facharbeit', '2027-01-31', 2);
    const r = L.projekte({ today: TODAY, projects: [p] });
    const app = projectProgress(p);
    expect(r.projekte[0]).toMatchObject({ id: 'p1', titel: 'Facharbeit', abgabe: '2027-01-31', in_tagen: 42, erledigt: app.done, gesamt: app.total, anteil_prozent: 40 });
    expect(r.projekte[0].naechster).toEqual({ id: app.next.id, titel: app.next.title, datum: app.next.date });
    expect(r.projekte[0].ueberfaellig).toBe(p.milestones.filter((m) => !m.done && m.date < TODAY).length);
  });
  it('projekte: offene nach Abgabe, fertige zuletzt, Müll und Grabstein ergeben leere Liste', () => {
    const r = L.projekte({ today: TODAY, projects: [proj('f', 'Fertig', '2026-12-25', 5), proj('b', 'Spät', '2027-03-01'), proj('a', 'Früh', '2027-01-10'), null, { id: 'x' }] });
    expect(r.projekte.map((p) => p.id)).toEqual(['a', 'b', 'f']);
    expect(r.projekte[2].naechster).toBeNull();
    expect(r.projekte[2].anteil_prozent).toBe(100);
    expect(L.projekte({ today: TODAY, projects: null })).toEqual({ anzahl: 0, projekte: [] });
    expect(L.projekte({ today: TODAY, projects: [{ id: 'k', title: 'K', milestones: [] }] }).projekte[0].anteil_prozent).toBe(0);
  });
  it('projekte: Titel gekürzt, Antwort bleibt unter 2 KB, Id passt zu meilenstein_erledigt', () => {
    const viele = Array.from({ length: 12 }, (_, i) => proj('p' + i + 'x'.repeat(30), 'T'.repeat(80), '2027-02-01'));
    const r = L.projekte({ today: TODAY, projects: viele });
    expect(r.projekte).toHaveLength(6);
    expect(r.projekte[0].titel).toHaveLength(40);
    expect(kb(r)).toBeLessThan(L.MAX_BYTES);
    const p = proj('p1', 'Facharbeit', '2027-01-31');
    const n = L.projekte({ today: TODAY, projects: [p] }).projekte[0];
    expect(S.plane({ aktion: 'meilenstein_erledigt', projekt: n.id, meilenstein: n.naechster.id }, { projects: [p] }).daten).toEqual({ projekt: 'p1', meilenstein: n.naechster.id });
  });
});
describe('jarvis-api v1: plan', () => {
  const ctx = { date: '2026-12-21', S: DEFAULT_SETTINGS, TT: DEFAULT_TIMETABLE, D: {}, now: 17 * 60, carry: [], comp: null, topic: null, book: null, homework: [] };
  it('plan: gleiche Blöcke wie die App (buildDay), nur offene, zeitlich sortiert', () => {
    const app = buildDay(ctx);
    const r = L.plan({ today: '2026-12-21', minuten: 17 * 60 });
    const offen = app.blocks.filter((b) => ['pending', 'running', 'missed'].includes(b.status));
    expect(r.bloecke_gesamt).toBe(app.blocks.length);
    expect(r.offen).toBe(offen.length);
    expect(r.erledigt).toBe(app.blocks.filter((b) => b.status === 'done').length);
    expect(r.naechste.map((b) => b.id)).toEqual(offen.sort((a, b) => a.start - b.start).slice(0, 8).map((b) => b.id));
    const starts = r.naechste.map((b) => b.start);
    expect([...starts].sort()).toEqual(starts);
    expect(kb(r)).toBeLessThan(L.MAX_BYTES);
  });
  it('plan: Einstellungen werden über die Standardwerte gelegt, Müll stürzt nicht ab', () => {
    const a = L.plan({ today: '2026-12-21', minuten: 300, settings: { wake: { wk: '06:00' } } });
    const b = L.plan({ today: '2026-12-21', minuten: 300 });
    expect(a.naechste[0].start === b.naechste[0].start).toBe(false);
    expect(() => L.plan({ today: '2026-12-21', minuten: null, day: null, settings: null, meta: { carry: 'x' }, homework: [null, { title: 'x' }] })).not.toThrow();
  });
  it('plan: keine Freitext-Titel von Routinen, Hausaufgaben oder eigenen Blöcken', () => {
    const r = L.plan({ today: '2026-12-21', minuten: 480, settings: { routines: [{ id: 'r1', title: 'GEHEIM-ROUTINE', start: '09:00', dur: 20, days: [0], date: '2026-12-14' }] }, homework: [{ id: 'h1', subject: 'Mathe', title: 'GEHEIM-HA', remaining: 30, due: '2026-12-22' }] });
    expect(JSON.stringify(r)).not.toContain('GEHEIM');
  });
});
describe('jarvis-api v1: plan mit Lernthema, Buch und Lücken', () => {
  const D = '2026-12-21';
  const learn = { topics: { programmieren: { sessions: 2, k: 55, runDays: 1, lastDate: '2026-12-20' } }, plan: {}, current: 'programmieren' };
  const buecher = [{ id: 'b1', title: 'GEHEIMES-BUCH', author: 'GEHEIMER-AUTOR', pages: 200, page: 50, finished: false, reading: true }];

  it('Lernthema: dieselbe Wahl wie topicFor der App (gleiche Funktion, echte Pakete)', () => {
    const topics = [...DEFAULT_TOPICS];
    const soll = pickTopic({ date: D, learn, topics, packs: BUILTIN_PACKS, settings: { topicDays: { min: 3, max: 10 } } });
    const r = L.plan({ today: D, minuten: 600, learn, books: buecher });
    expect(r.lernthema.id).toBe(soll);
    expect(r.lernthema.name).toBe(topics.find((t) => t.id === soll).name);
    expect(r.lernthema.status).toBe(statusOf(progressOf(learn, soll)));
  });
  it('Lernthema: ohne Lernstand kommt trotzdem ein Thema, bei Müll null statt Absturz', () => {
    expect(L.plan({ today: D, minuten: 600 }).lernthema.id).toBeTruthy();
    for (const m of [null, 5, 'x', [], [1], { topics: 'x', plan: 3, current: {} }]) {
      expect(() => L.plan({ today: D, minuten: 600, learn: m, eigeneThemen: m, eigenePakete: m })).not.toThrow();
    }
  });
  it('Eigene Themen und Buchtitel verlassen die Datenbank nicht', () => {
    const eigen = [{ id: 'mein-thema', name: 'GEHEIMES-THEMA', hint: 'GEHEIM' }];
    const l = { topics: {}, plan: { [D]: 'mein-thema' }, current: 'mein-thema' };
    const r = L.plan({ today: D, minuten: 600, learn: l, eigeneThemen: eigen, eigenePakete: [{ id: 'p', topic: 'mein-thema', title: 'GEHEIM-PAKET' }], books: buecher });
    expect(r.lernthema.id).toBe('mein-thema');
    expect(r.lernthema.name).toBeNull();
    expect(JSON.stringify(r)).not.toMatch(/GEHEIM/);
    expect(r.buch).toEqual({ seiten_gelesen: 50, seiten_gesamt: 200, prozent: 25 });
  });
  it('Buch: heute gewähltes Buch, sonst erstes laufendes, sonst null', () => {
    const zwei = [{ id: 'a', pages: 100, page: 10, reading: false }, { id: 'b', pages: 300, page: 30, finished: false }, { id: 'c', pages: 50, page: 5, finished: true }];
    expect(L.buchHeute({ day: {}, books: zwei }).seiten_gesamt).toBe(300);
    expect(L.buchHeute({ day: { picks: { read: { bookId: 'a' } } }, books: zwei }).seiten_gesamt).toBe(100);
    expect(L.buchHeute({ day: {}, books: [{ id: 'c', finished: true }] })).toBeNull();
    expect(L.buchHeute({ day: null, books: 'x' })).toBeNull();
    expect(L.buchHeute({ day: {}, books: [{ id: 'x', pages: 0, page: -4 }] })).toEqual({ seiten_gelesen: 0, seiten_gesamt: 0, prozent: null });
  });
  it('Lücken: liegen zwischen den Blöcken, mindestens 20 Minuten, nicht in der Vergangenheit', () => {
    const jetzt = 12 * 60;
    const app = buildDay({ date: D, S: DEFAULT_SETTINGS, TT: DEFAULT_TIMETABLE, D: {}, now: jetzt, carry: [], comp: null, topic: null, book: null, homework: [] });
    const r = L.plan({ today: D, minuten: jetzt, books: buecher });
    const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    expect(r.luecken.length).toBeGreaterThan(0);
    for (const g of r.luecken) {
      expect(g.dauer_min).toBeGreaterThanOrEqual(20);
      expect(min(g.start)).toBeGreaterThanOrEqual(jetzt);
      expect(min(g.ende)).toBeLessThanOrEqual(app.limitEnd);
      for (const b of app.blocks.filter((x) => x.status !== 'skipped')) expect(min(g.start) >= b.end || min(g.ende) <= b.start, `Lücke ${g.start}-${g.ende} überlappt ${b.id}`).toBe(true);
    }
    const starts = r.luecken.map((g) => min(g.start));
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(kb(r)).toBeLessThan(L.MAX_BYTES);
  });
  it('Lücken: Vorschlag Lernen, solange das Ziel offen ist, dann Lesen, sonst frei', () => {
    const voll = L.luecken({ blocks: [], von: 600, bis: 900, lernenOffenMin: 0, lesenOffen: false });
    expect(voll).toEqual([{ start: '10:00', ende: '15:00', dauer_min: 300, vorschlag: 'frei' }]);
    const zwei = L.luecken({ blocks: [{ start: 700, end: 760, status: 'pending' }], von: 600, bis: 900, lernenOffenMin: 30, lesenOffen: true });
    expect(zwei.map((g) => g.vorschlag)).toEqual(['lernen', 'lesen']);
    expect(L.luecken({ blocks: [{ start: 610, end: 890, status: 'pending' }], von: 600, bis: 900, lernenOffenMin: 30, lesenOffen: true })).toEqual([]);
    expect(L.luecken({ blocks: [null, { start: 'x' }], von: 0, bis: 100, lernenOffenMin: 0, lesenOffen: false }).length).toBe(1);
  });
  it('Lücken: nach dem Abendlimit gibt es keine', () => {
    expect(L.plan({ today: D, minuten: 23 * 60 }).luecken).toEqual([]);
  });
});
describe('jarvis-api v1: analyse', () => {
  const days = {};
  for (let i = 0; i < 14; i++) {
    const d = L.addDays('2026-12-07', i);
    days[d] = lern(i % 2 ? 60 : 10, { done: i % 2 ? { sport: {}, a: { early: true, quality: 3, min: 20 } } : {}, evening: { done: true, rating: i % 2 ? 5 : 2 }, water: 3000 });
  }
  const meta = { startDate: '2026-12-01' };
  it('analyse: Zahlen stimmen mit der Review-Seite der App überein', () => {
    const a = L.analyse({ today: '2026-12-20', days, meta, settings: {} });
    const r = weekReview(days, meta, '2026-12-20');
    const m = moodInsights(days, '2026-12-20', { sleepGoal: 480, learnTarget: 60, waterGoal: 3000 });
    expect(a.woche).toMatchObject({ tage: 7, lernen_min: r.cur.learnMin, sport_tage: r.cur.sport, schon_erledigt: { anzahl: 4, min: 80, gut: 4, schwach: 0, guete_schnitt: 3 } });
    expect(a.vorwoche.lernen_min).toBe(r.prev.learnMin);
    expect(a.lernen_diff_min).toBe(r.cur.learnMin - r.prev.learnMin);
    expect(a.stimmung.bewertete_abende).toBe(m.rated);
    expect(a.stimmung.faktoren.find((f) => f.faktor === 'Sport')).toMatchObject({ mit: 5, ohne: 2, diff: 3 });
    expect(kb(a)).toBeLessThan(L.MAX_BYTES);
  });
  it('analyse ohne Daten: leer statt Absturz', () => {
    const a = L.analyse({ today: '2026-12-20', days: undefined, meta: undefined, settings: undefined });
    expect(a.woche.lernen_min).toBe(0);
    expect(a.lernen_diff_min).toBe(0);
    expect(L.analyse({ today: '2026-12-20', days: {}, meta: { startDate: '2026-12-20' }, settings: {} }).lernen_diff_min).toBeNull();
    expect(a.bester_tag).toBeNull();
    expect(a.stimmung).toEqual({ bewertete_abende: 0, faktoren: [] });
  });
});
describe('jarvis-api v1: Müll in den Daten', () => {
  const muell = [undefined, null, 0, 'x', [], {}, [null, 1, 'a'], { v: null }, { done: 'x', learnSec: 'abc', water: {}, evening: 5 }];
  it('keine lesende Aktion stürzt bei kaputten Eingaben ab und jede Antwort bleibt unter 2 KB', () => {
    for (const m of muell) {
      const days = { '2026-12-20': m, '2026-12-19': { learnSec: m } };
      const out = [
        L.heute({ today: TODAY, day: m, meta: m, days, homework: Array.isArray(m) ? m : [] }),
        L.ziele({ today: TODAY, day: m, settings: m }),
        L.woche({ today: TODAY, days, meta: m && typeof m === 'object' ? m : {}, settings: m }),
        L.analyse({ today: TODAY, days, meta: m && typeof m === 'object' ? m : {}, settings: m }),
        L.klausuren({ today: TODAY, exams: m }),
        L.projekte({ today: TODAY, projects: m }),
        L.training({ sessions: m }),
        L.schlaf({ today: TODAY, days, settings: m }),
        L.karten({ today: TODAY, srs: m }),
        L.plan({ today: TODAY, minuten: 600, day: m, settings: m && typeof m === 'object' ? m : {}, meta: m, homework: Array.isArray(m) ? m : [], learn: m, eigeneThemen: m, eigenePakete: m, books: m }),
      ];
      for (const o of out) expect(kb(o)).toBeLessThan(L.MAX_BYTES);
    }
  });
});
describe('jarvis-api v1: plan bei kaputten Einstellungen', () => {
  it('fällt auf den Standardplan zurück statt zu scheitern', () => {
    const r = L.plan({ today: TODAY, minuten: 300, settings: { wake: 'kaputt', evening: null }, timetable: 'x' });
    expect(r.bloecke_gesamt).toBe(L.plan({ today: TODAY, minuten: 300 }).bloecke_gesamt);
  });
});
describe('jarvis-api v1: schreibende Aktionen mit Müll in den Daten', () => {
  it('meilenstein_erledigt: kaputte Projektliste ergibt einen Fehlercode statt eines Absturzes', () => {
    for (const projects of [0, 'x', {}, [null], [{ id: 'p', title: 'P', milestones: 'x' }], [null, { id: 'p', title: 'P', milestones: [null, { id: 'm1', title: 'M' }] }]]) {
      const r = S.plane({ aktion: 'meilenstein_erledigt', projekt: 'p' }, { projects });
      expect(r.fehler || r.speichern).toBeTruthy();
    }
    const ok = S.plane({ aktion: 'meilenstein_erledigt', projekt: 'p' }, { projects: [null, { id: 'p', title: 'P', milestones: [null, { id: 'm1', title: 'M' }] }] });
    expect(ok.daten).toEqual({ projekt: 'p', meilenstein: 'm1' });
  });
  it('alle Aktionen: Müll in Zeilen und Eingaben stürzt nie ab', () => {
    const junk = [undefined, null, 0, -5, 'x', '', [], {}, [null], { v: null }, NaN, 1e9, '2026-13-45'];
    for (const a of S.SCHREIBEN) for (const j of junk) for (const k of junk) {
      const ctx = { today: '2026-12-22', minutes: 600, newId: () => 'id12345678', homework: j, day: j, vortag: k, training: j, projects: k };
      expect(() => S.plane({ aktion: a, id: k, fach: 'M', titel: j, minuten: k, ml: j, text: k, projekt: j, meilenstein: k, faellig: k }, ctx)).not.toThrow();
    }
  });
});
describe('jarvis-api v1: woche, klausuren, training, schlaf, karten', () => {
  it('woche zählt Montag bis heute', () => {
    const days = { '2026-12-14': lern(30, { done: { sport: {} }, pages: 5 }), '2026-12-15': lern(2), '2026-12-20': lern(50, { water: 3200, evening: { done: true } }) };
    const w = L.woche({ today: TODAY, days, meta: {}, settings: { waterGoal: 3000 } });
    expect(w.von).toBe('2026-12-14');
    expect(w.tage).toBe(7);
    expect(w).toMatchObject({ lernen_min: 82, lerntage: 2, sport_tage: 1, seiten: 5, wasser_ziel_tage: 1, abendchecks: 1 });
    expect(kb(w)).toBeLessThan(L.MAX_BYTES);
  });
  it('klausuren: nächste zuerst, Vergangenes fällt weg, Plan wie in der App', () => {
    const k = L.klausuren({ today: TODAY, exams: [{ id: 'b', title: 'Bio', date: '2027-01-10', minutes: 300 }, { id: 'a', title: 'Mathe', date: '2026-12-30', minutes: 600 }, { id: 'o', title: 'Alt', date: '2026-12-01', minutes: 60 }] });
    expect(k.anzahl).toBe(2);
    expect(k.klausuren[0]).toMatchObject({ titel: 'Mathe', in_tagen: 10, aufwand_min: 600, pro_tag_min: 60, knapp: false });
    expect(k.klausuren[1].in_tagen).toBe(21);
    const viele = L.klausuren({ today: TODAY, exams: Array.from({ length: 30 }, (_, i) => ({ id: 'x' + i, title: 'T'.repeat(80), date: '2027-02-01', minutes: 100 })) });
    expect(viele.klausuren).toHaveLength(8);
    expect(kb(viele)).toBeLessThan(L.MAX_BYTES);
  });
  it('training: höchstens 20 Einheiten, neueste zuerst, nur Zahlen', () => {
    const sessions = Array.from({ length: 50 }, (_, i) => ({ id: 's' + i, date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`, exercises: [{ name: 'Geheim', sets: [{ kg: 60, reps: 8 }, { kg: 60, reps: 8 }] }] }));
    const t = L.training({ sessions });
    expect(t.einheiten).toHaveLength(20);
    expect(t.einheiten[0]).toEqual({ datum: sessions[49].date, uebungen: 1, saetze: 2, volumen_kg: 960 });
    expect(JSON.stringify(t)).not.toContain('Geheim');
    expect(kb(t)).toBeLessThan(L.MAX_BYTES);
  });
  it('schlaf: Dauer aus Einschlafzeit und Aufstehen, Schuld gegen das Ziel', () => {
    const days = { '2026-12-19': { sleep: { bed: 23 * 60 } }, '2026-12-20': { wake: 7 * 60 }, '2026-12-18': { sleep: { bed: 100 } } };
    const s = L.schlaf({ today: TODAY, days, settings: { sleepGoal: 480 } });
    expect(s).toMatchObject({ ziel_min: 480, naechte: 1, schnitt_min: 480, schuld_min: 0 });
    const schlecht = L.schlaf({ today: TODAY, days: { '2026-12-19': { sleep: { bed: 23 * 60 } }, '2026-12-20': { wake: 5 * 60 } }, settings: {} });
    expect(schlecht).toMatchObject({ naechte: 1, schnitt_min: 360, schuld_min: 120, ziel_min: 480 });
    expect(L.schlaf({ today: TODAY, days: {}, settings: {} })).toMatchObject({ naechte: 0, schnitt_min: null, schuld_min: 0 });
  });
  it('karten: fällige, gelernte und gemeisterte Karten', () => {
    const srs = { a: { box: 1, due: '2026-12-20' }, b: { box: 5, due: '2027-02-01' }, c: { box: 3, due: '2026-12-19' }, d: null, e: { foo: 1 } };
    expect(L.karten({ today: TODAY, srs })).toEqual({ gelernt: 3, faellig: 2, gemeistert: 1, boxen: [1, 0, 1, 0, 1] });
    expect(L.karten({ today: TODAY, srs: undefined })).toEqual({ gelernt: 0, faellig: 0, gemeistert: 0, boxen: [0, 0, 0, 0, 0] });
  });
});

describe('jarvis-api v1: tagesbericht', () => {
  it('gibt es erst nach dem Abendcheck, danach unter 2 KB', () => {
    expect(L.tagesbericht({ tag: TODAY, day: lern(30), days: {}, meta: null, homework: [] })).toBeNull();
    const b = L.tagesbericht({ tag: TODAY, day: lern(30, { evening: { done: true, words: 'privat' } }), days: {}, meta: null, homework: [] });
    expect(b.datum).toBe(TODAY);
    expect(kb(b)).toBeLessThan(L.MAX_BYTES);
    expect(JSON.stringify(b)).not.toContain('privat');
  });
});

describe('jarvis-api v1: schreiben', () => {
  const ctx = (extra = {}) => ({ today: TODAY, minutes: 7 * 60, newId: () => 'abc123', ...extra });
  const p = (body, extra) => S.plane(body, ctx(extra));
  it('unbekannte Aktion und fehlende Angaben werden abgelehnt', () => {
    expect(p({ aktion: 'alles_loeschen' }).fehler.status).toBe(400);
    expect(p({ aktion: 'hausaufgabe' }).fehler.code).toBe('ungueltig');
    expect(p({ aktion: 'wasser', ml: 5000 }).fehler.code).toBe('ungueltig');
    expect(p({ aktion: 'hausaufgabe_erledigt', id: 'x1' }).fehler.code).toBe('nicht_gefunden');
  });
  it('hausaufgabe anlegen, abhaken, löschen (Grabstein)', () => {
    const neu = p({ aktion: 'hausaufgabe', fach: 'Mathe', faellig: '2026-12-22', minuten: 45 });
    expect(neu.speichern.wert).toMatchObject({ id: 'abc123', subject: 'Mathe', remaining: 45, done: false, created: TODAY });
    const hw = neu.speichern.wert;
    expect(p({ aktion: 'hausaufgabe_erledigt', id: 'abc123' }, { homework: hw }).speichern.wert).toMatchObject({ done: true, remaining: 0 });
    expect(p({ aktion: 'hausaufgabe_loeschen', id: 'abc123' }, { homework: hw }).speichern.wert).toBeNull();
  });
  it('wasser zählt dazu und ändert den alten Stand nicht', () => {
    const day = { water: 500, waterLog: [{ t: 1, ml: 500 }] };
    const r = p({ aktion: 'wasser', ml: 250 }, { day });
    expect(r.daten.wasser_ml).toBe(750);
    expect(r.speichern.wert.waterLog).toHaveLength(2);
    expect(day.water).toBe(500);
  });
  it('training: gleiche Zerlegung wie die App, Liste bleibt bei 200', () => {
    const text = 'Bankdrücken 60x8 60x8 50x10\nKniebeuge: 80,5x5\nnur Text';
    expect(S.parseTraining(text)).toEqual(parseTrainingText(text));
    const r = p({ aktion: 'training_eintragen', text }, { training: Array.from({ length: 200 }, (_, i) => ({ id: 'o' + i })) });
    expect(r.daten).toMatchObject({ uebungen: 2, saetze: 4 });
    expect(r.speichern.wert).toHaveLength(200);
    expect(r.wirkung).not.toContain('Bank');
    expect(p({ aktion: 'training_eintragen', text: 'x', datum: '2027-01-01' }).fehler.code).toBe('ungueltig');
  });
  it('schlaf: Start einmal am Tag, Ende nur mit plausibler Dauer', () => {
    expect(p({ aktion: 'schlaf_start' }, { minutes: 1380 }).speichern.wert.sleep).toEqual({ bed: 1380 });
    expect(p({ aktion: 'schlaf_start' }, { day: { sleep: { bed: 1300 } } }).fehler.code).toBe('konflikt');
    expect(p({ aktion: 'schlaf_ende' }, { vortag: { sleep: { bed: 1380 } } }).daten.dauer_min).toBe(480);
    expect(p({ aktion: 'schlaf_ende' }).fehler.code).toBe('konflikt');
    expect(p({ aktion: 'schlaf_ende' }, { vortag: { sleep: { bed: 1380 } }, day: { wake: 400 } }).fehler.code).toBe('konflikt');
  });
  it('meilenstein: nächster offener, mehrdeutig und fertig werden abgelehnt', () => {
    const projects = [{ id: 'p1', title: 'Facharbeit', milestones: [{ id: 'm1', title: 'Thema', done: true }, { id: 'm2', title: 'Quellen', done: false }] }, { id: 'p2', title: 'Facharbeit Bio', milestones: [] }];
    expect(p({ aktion: 'meilenstein_erledigt', projekt: 'Facharbeit' }, { projects }).fehler.code).toBe('konflikt');
    const r = p({ aktion: 'meilenstein_erledigt', projekt: 'p1' }, { projects });
    expect(r.daten).toEqual({ projekt: 'p1', meilenstein: 'm2' });
    expect(r.speichern.wert[0].milestones[1].done).toBe(true);
    expect(p({ aktion: 'meilenstein_erledigt', projekt: 'p1', meilenstein: 'm1' }, { projects }).fehler.code).toBe('konflikt');
    expect(p({ aktion: 'meilenstein_erledigt', projekt: 'Chemie' }, { projects }).fehler.code).toBe('nicht_gefunden');
  });
  it('schritte und schlafdauer setzen den Wert des Tages', () => {
    const day = { water: 250 };
    expect(p({ aktion: 'schritte', schritte: 8500 }, { day }).speichern).toEqual({ tabelle: 'day_log', schluessel: TODAY, wert: { water: 250, steps: 8500 } });
    expect(p({ aktion: 'schlaf_dauer', minuten: 452 }, { day }).speichern.wert.sleepMin).toBe(450);
    expect(p({ aktion: 'schritte', schritte: -1 }).fehler.code).toBe('ungueltig');
    expect(p({ aktion: 'schlaf_dauer', minuten: 30 }).fehler.code).toBe('ungueltig');
  });
  it('abhaken: ein Treffer aus Supplements oder Listen, mit denselben Schlüsseln wie die App', () => {
    const alltag = { supps: ['2 Kapseln A', 'Pulver B'], lists: [{ id: 'm', name: 'Morgen', items: ['Bett machen', 'Kapseln sortieren'] }] };
    const r = p({ aktion: 'abhaken', was: 'pulver' }, { alltag, day: { checks: { x: true } } });
    expect(r.speichern.wert.checks).toEqual({ x: true, [suppKey('Pulver B')]: true });
    expect(p({ aktion: 'abhaken', was: 'bett' }, { alltag }).speichern.wert.checks).toEqual({ [listKey('m')('Bett machen')]: true });
    expect(Object.keys(p({ aktion: 'abhaken', was: 'supplements' }, { alltag }).speichern.wert.checks)).toEqual(alltag.supps.map(suppKey));
    expect(p({ aktion: 'abhaken', was: 'kapseln' }, { alltag }).fehler.code).toBe('konflikt');
    expect(p({ aktion: 'abhaken', was: 'Zahnseide' }, { alltag }).fehler.code).toBe('nicht_gefunden');
    expect(p({ aktion: 'abhaken', was: '' }, { alltag }).fehler.code).toBe('ungueltig');
    expect(p({ aktion: 'abhaken', was: 'supplements' }).fehler.code).toBe('nicht_gefunden');
  });
  it('essen trägt eine Mahlzeit ein, die Wirkung nennt den Text nicht', () => {
    const r = p({ aktion: 'essen', mahlzeit: 'mittag', text: 'Nudeln' }, { day: { food: { frueh: 'Brot' } } });
    expect(r.speichern.wert.food).toEqual({ frueh: 'Brot', mittag: 'Nudeln' });
    expect(r.wirkung).not.toContain('Nudeln');
    expect(p({ aktion: 'essen', mahlzeit: 'nachts', text: 'x' }).fehler.code).toBe('ungueltig');
    expect(p({ aktion: 'essen', mahlzeit: 'mittag' }).fehler.code).toBe('ungueltig');
  });
  it('gewohnheit zählt Minuten im Programm dazu, höchstens 600', () => {
    const program = { habits: [{ id: 'e', name: 'Persönliche Entwicklung', auto: null }, { id: 'j', name: 'JARVIS-Entwicklung', auto: null }, { id: 'l', name: 'Lesen', auto: 'read' }] };
    const r = p({ aktion: 'gewohnheit', name: 'jarvis', minuten: 30 }, { program, day: { program: { level: 'lang', min: { j: 580 } } } });
    expect(r.speichern.wert.program).toEqual({ level: 'lang', min: { j: 600 } });
    expect(p({ aktion: 'gewohnheit', name: 'entwicklung', minuten: 30 }, { program }).fehler.code).toBe('konflikt');
    expect(p({ aktion: 'gewohnheit', name: 'Sport', minuten: 30 }, { program }).fehler.code).toBe('nicht_gefunden');
    expect(p({ aktion: 'gewohnheit', name: 'jarvis', minuten: 0 }, { program }).fehler.code).toBe('ungueltig');
  });
  it('tagebuch und stimmung kann JARVIS nicht anfassen', () => {
    for (const aktion of ['tagebuch', 'stimmung', 'diary']) expect(p({ aktion, text: 'x' }).fehler.status).toBe(400);
    expect(S.SCHREIBEN.some((a) => /tagebuch|stimmung|diary/.test(a))).toBe(false);
  });
});
