import { describe, it, expect } from 'vitest';
import * as L from '../supabase/functions/jarvis-api/lesen.js';

const TODAY = '2026-12-20'; // Sonntag
const lern = (min, extra = {}) => ({ learnSec: min * 60, ...extra });
const kb = (o) => L.groesse(L.antwort(o));

describe('jarvis-api v1: Hülle', () => {
  it('kennt genau die acht lesenden Aktionen', () => {
    expect(L.LESEN).toEqual(['heute', 'tagesbericht', 'woche', 'ziele', 'klausuren', 'training', 'schlaf', 'karten']);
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
