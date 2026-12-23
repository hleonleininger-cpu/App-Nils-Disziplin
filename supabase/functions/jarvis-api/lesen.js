// jarvis-api v1, lesende Aktionen: reine Funktionen ohne Datenbankzugriff, damit sie sich testen lassen.
// Vertrag: flache Felder mit Zahlen statt Fließtext, Listen gekappt, jede Antwort unter 2 KB.
// Freitext des Nutzers (Abendcheck-Worte, Begründungstexte, Notizen, Kartentexte) verlässt die Datenbank nie.
import { baueBericht, streakAt } from '../jarvis-tagesbericht/bericht.js';
// Geteiltes Modul: derselbe Plan-Bau wie in der App (src/engine/plan.js), reine Funktion ohne Speicherzugriff.
import { weekReview, moodInsights } from '../_shared/src/engine/werkstatt.js';
import { buildDay } from '../_shared/src/engine/plan.js';
import { DEFAULT_SETTINGS } from '../_shared/src/core/defaults.js';
import { DEFAULT_TIMETABLE } from '../_shared/src/data/timetable.js';
import { pickTopic, progressOf, statusOf } from '../_shared/src/engine/learning.js';
import { DEFAULT_TOPICS } from '../_shared/src/data/topics.js';
import { PACK_THEMEN } from '../_shared/src/data/pack-themen.js';

export const VERSION = 1;
export const MAX_BYTES = 2048;
export const LESEN = ['heute', 'tagesbericht', 'woche', 'ziele', 'klausuren', 'training', 'schlaf', 'karten', 'projekte', 'plan', 'analyse'];

const STREAK_MIN = 5;
const day1 = (ms) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date, n) => day1(new Date(date + 'T12:00:00Z').getTime() + n * 86400000);
const diffDays = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400000);
const learnMin = (D) => (D?.learnSec || 0) / 60;
const r1 = (x) => Math.round(x * 10) / 10;
const sportDone = (D) => Boolean(D?.done?.sport || D?.done?.handball);
const kurz = (s, n) => String(s ?? '').slice(0, n);
const weekdayMon = (date) => (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7; // Montag = 0
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

export const gueltigeAktion = (a) => LESEN.includes(a);

/** Wert aus einer Zeile {data: {v}} lesen. Grabsteine ({v: null}) ergeben null. */
export const wert = (row) => row?.data?.v ?? null;

export function heute({ today, day, meta, days = {}, homework = [] }) {
  const offen = homework.filter((h) => h && !h.done);
  const erledigt = Object.entries(day?.done || {}).filter(([id]) => id !== 'lunch').map(([id]) => id).slice(0, 12);
  return {
    datum: today,
    serie: streakAt({ ...days, [today]: day || {} }, today, meta),
    punkte: meta?.points ?? null,
    lernen_min: r1(learnMin(day)),
    wasser_ml: day?.water || 0,
    seiten: day?.pages || 0,
    sport_erledigt: sportDone(day),
    abendcheck_erledigt: Boolean(day?.evening?.done),
    erledigt,
    hausaufgaben_offen: offen.length,
    hausaufgaben: offen
      .sort((a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')))
      .slice(0, 8)
      .map((h) => ({ id: kurz(h.id, 20), fach: kurz(h.subject, 30), titel: kurz(h.title, 40), faellig: h.due || null, rest_min: h.remaining ?? null })),
  };
}

export function tagesbericht({ tag, day, days, meta, homework }) {
  return baueBericht({ date: tag, day, days, meta, homework });
}

export function ziele({ today, day, settings }) {
  const we = weekdayMon(today) >= 5;
  const lernZiel = Number(settings?.learnTarget?.[we ? 'we' : 'wk']) || (we ? 60 : 45);
  const wasserZiel = Number(settings?.waterGoal) || 3000;
  const lernen = learnMin(day);
  const lesen = Boolean(day?.done?.read) || (day?.pages || 0) > 0;
  const sport = sportDone(day);
  const teile = [Math.min(1, lernen / lernZiel), sport ? 1 : 0, lesen ? 1 : 0];
  return {
    datum: today,
    lernen_min: r1(lernen),
    lernen_ziel_min: lernZiel,
    sport_erledigt: sport,
    lesen_erledigt: lesen,
    seiten: day?.pages || 0,
    wasser_ml: day?.water || 0,
    wasser_ziel_ml: wasserZiel,
    anteil_prozent: Math.round((teile.reduce((a, b) => a + b, 0) / 3) * 100),
    alle_erreicht: teile.every((t) => t >= 1),
  };
}

export function woche({ today, days, meta, settings }) {
  const mon = addDays(today, -weekdayMon(today));
  const wasserZiel = Number(settings?.waterGoal) || 3000;
  const tage = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter((d) => d <= today && d >= (meta?.startDate || '0000'));
  const zeile = (d) => {
    const D = days[d] || {};
    return { datum: d, lernen_min: Math.round(learnMin(D)), sport: sportDone(D), seiten: D.pages || 0, wasser_ml: D.water || 0, abendcheck: Boolean(D.evening?.done) };
  };
  const rows = tage.map(zeile);
  return {
    von: mon,
    tage: rows.length,
    lernen_min: rows.reduce((a, r) => a + r.lernen_min, 0),
    lerntage: rows.filter((r) => r.lernen_min >= STREAK_MIN).length,
    sport_tage: rows.filter((r) => r.sport).length,
    seiten: rows.reduce((a, r) => a + r.seiten, 0),
    wasser_ziel_tage: rows.filter((r) => r.wasser_ml >= wasserZiel).length,
    abendchecks: rows.filter((r) => r.abendcheck).length,
    verlauf: rows,
  };
}

/** Lernplan einer Klausur wie in der App (src/engine/werkstatt.js examPlan): bis zu 14 Tage, Klausurtag selbst nicht. */
const examPlan = (e, today) => {
  const left = diffDays(today, e.date);
  const span = Math.max(1, Math.min(14, left));
  const total = Math.max(15, Number(e.minutes) || 300);
  const perDay = Math.max(5, Math.ceil(total / span / 5) * 5);
  return { left, perDay, tight: perDay > 60 };
};
export function klausuren({ today, exams }) {
  const liste = (Array.isArray(exams) ? exams : [])
    .filter((e) => e && isDate(e.date) && e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 8)
    .map((e) => {
      const p = examPlan(e, today);
      return { id: kurz(e.id, 20), titel: kurz(e.title, 40), datum: e.date, in_tagen: p.left, aufwand_min: Number(e.minutes) || 300, pro_tag_min: p.perDay, knapp: p.tight };
    });
  return { anzahl: liste.length, klausuren: liste };
}

/** Projekte wie in der App (src/engine/werkstatt.js projectProgress): offene zuerst nach Abgabe, dann fertige. Titel gekürzt, Meilenstein-Id für meilenstein_erledigt. */
export function projekte({ today, projects }) {
  const alle = (Array.isArray(projects) ? projects : []).filter((p) => p && Array.isArray(p.milestones));
  const zeile = (p) => {
    const ms = p.milestones.filter((m) => m && typeof m === 'object');
    const gesamt = ms.length;
    const erledigt = ms.filter((m) => m.done).length;
    const offen = ms.filter((m) => !m.done);
    const next = offen[0] || null;
    return {
      id: kurz(p.id, 20),
      titel: kurz(p.title, 40),
      abgabe: isDate(p.due) ? p.due : null,
      in_tagen: isDate(p.due) ? diffDays(today, p.due) : null,
      erledigt,
      gesamt,
      anteil_prozent: Math.round((erledigt / (gesamt || 1)) * 100),
      ueberfaellig: offen.filter((m) => isDate(m.date) && m.date < today).length,
      naechster: next ? { id: kurz(next.id, 20), titel: kurz(next.title, 40), datum: isDate(next.date) ? next.date : null } : null,
    };
  };
  const liste = alle
    .map(zeile)
    .sort((a, b) => Number(a.naechster === null) - Number(b.naechster === null) || String(a.abgabe || '9999').localeCompare(String(b.abgabe || '9999')))
    .slice(0, 6);
  return { anzahl: liste.length, projekte: liste };
}

const tief = (basis, ueber) => {
  if (ueber == null || typeof ueber !== 'object' || Array.isArray(ueber)) return ueber ?? basis;
  const out = Array.isArray(basis) ? [...basis] : { ...basis };
  for (const k of Object.keys(ueber)) out[k] = basis && typeof basis[k] === 'object' && !Array.isArray(basis[k]) && typeof ueber[k] === 'object' && ueber[k] !== null && !Array.isArray(ueber[k]) ? tief(basis[k], ueber[k]) : ueber[k];
  return out;
};
const hm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const OFFEN = ['pending', 'running', 'missed'];

/**
 * Plan des Tages wie in der App: gleicher buildDay-Aufruf wie planFor. Antwort: Zähler und die nächsten offenen Blöcke.
 * Titel nur für feste Arten (nie Routinen-, Hausaufgaben- oder Eigen-Titel), Zeiten als HH:MM, Minuten nach Mitternacht über 24 Uhr als 00:xx.
 * `minuten` = Uhrzeit im App-Tag (nach Mitternacht über 1440); ohne Wert gibt es nur die Zeitleiste ohne Status "läuft".
 */
const objekt = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const liste = (x) => (Array.isArray(x) ? x : []);

/** Thema von heute, gewählt mit derselben Funktion wie in der App. Eigene Themen liefern nur die Kennung, nie den Namen. */
export function lernthema({ today, learn, eigeneThemen, eigenePakete, settings }) {
  try {
    const l = objekt(learn);
    const eigen = liste(eigeneThemen).filter((t) => t && typeof t === 'object' && typeof t.id === 'string');
    const topics = [...DEFAULT_TOPICS, ...eigen];
    const packs = [
      ...PACK_THEMEN.map((topic) => ({ id: 'eingebaut-' + topic, topic, title: topic, level: 1 })),
      ...liste(eigenePakete).filter((p) => p && typeof p === 'object' && typeof p.topic === 'string').map((p) => ({ ...p, title: String(p.title ?? ''), level: Number(p.level) || 1 })),
    ];
    const id = pickTopic({ date: today, learn: l, topics, packs, settings: objekt(settings) });
    if (!id) return null;
    const p = progressOf(l, id);
    return {
      id: kurz(id, 24),
      name: DEFAULT_TOPICS.find((t) => t.id === id)?.name ?? null,
      status: statusOf(p),
      wissen: Math.round(Number(p.k) || 0),
      tage_am_stueck: Number(p.runDays) || 0,
    };
  } catch {
    return null;
  }
}

/** Buch von heute wie `currentBook` der App: das heute gewählte, sonst das erste, das gelesen wird. Ohne Titel und Autor. */
export function buchHeute({ day, books }) {
  const alle = liste(books).filter((b) => b && typeof b === 'object');
  const gewaehlt = objekt(objekt(objekt(day).picks).read).bookId;
  const b = (gewaehlt && alle.find((x) => x.id === gewaehlt)) || alle.find((x) => !x.finished && x.reading !== false);
  if (!b) return null;
  const gesamt = Math.max(0, Number(b.pages) || 0);
  const gelesen = Math.max(0, Number(b.page) || 0);
  return { seiten_gelesen: gelesen, seiten_gesamt: gesamt, prozent: gesamt ? Math.min(100, Math.round((gelesen / gesamt) * 100)) : null };
}

const MIN_LUECKE = 20;

/** Freie Lücken zwischen den Blöcken, ab jetzt bis fünf Minuten vor dem Abendcheck, mit einem Vorschlag, wofür sie taugen. */
export function luecken({ blocks, von, bis, lernenOffenMin, lesenOffen }) {
  const belegt = liste(blocks).filter((b) => b && b.status !== 'skipped' && Number.isFinite(b.start) && Number.isFinite(b.end)).sort((a, b) => a.start - b.start);
  const out = [];
  let cur = von;
  for (const b of belegt) {
    if (b.end <= cur) continue;
    if (b.start >= bis) break;
    if (b.start - cur >= MIN_LUECKE) out.push([cur, b.start]);
    cur = Math.max(cur, b.end);
  }
  if (bis - cur >= MIN_LUECKE) out.push([cur, bis]);
  const brauche = [];
  if (lernenOffenMin > 0) brauche.push('lernen');
  if (lesenOffen) brauche.push('lesen');
  return out.slice(0, 4).map(([a, b], i) => ({ start: hm(a), ende: hm(b), dauer_min: b - a, vorschlag: brauche[i] || 'frei' }));
}

export function plan({ today, minuten = null, day, settings, timetable, meta, homework = [], learn, eigeneThemen, eigenePakete, books }) {
  const m = objekt(meta);
  const bau = (S, TT) =>
    buildDay({
      date: today,
      S,
      TT,
      D: objekt(day),
      now: Number.isFinite(minuten) ? minuten : null,
      carry: Array.isArray(m.carry) ? m.carry : [],
      comp: objekt(m.comps)[today] || null,
      topic: null,
      book: null,
      homework: (Array.isArray(homework) ? homework : []).filter((h) => h && !h.done),
    });
  let d;
  let S;
  try {
    S = tief(DEFAULT_SETTINGS, objekt(settings));
    d = bau(S, timetable && typeof timetable === 'object' ? timetable : DEFAULT_TIMETABLE);
  } catch {
    S = DEFAULT_SETTINGS; // kaputte Einstellungen oder Stundenplan: Standardplan statt Fehler
    d = bau(S, DEFAULT_TIMETABLE);
  }
  const alle = d.blocks;
  const offen = alle.filter((b) => OFFEN.includes(b.status)).sort((a, b) => a.start - b.start);
  const frei = (b) => !['custom', 'hw', 'comp', 'project'].includes(b.kind);
  const we = weekdayMon(today) >= 5;
  const lernZiel = Number(S?.learnTarget?.[we ? 'we' : 'wk']) || (we ? 60 : 45);
  const buch = buchHeute({ day, books });
  const von = Math.max(Number.isFinite(minuten) ? minuten : 0, Number(d.wake) || 0);
  return {
    datum: today,
    bloecke_gesamt: alle.length,
    erledigt: alle.filter((b) => b.status === 'done').length,
    offen: offen.length,
    naechste: offen.slice(0, 8).map((b) => ({ id: kurz(b.id, 24), art: kurz(b.kind, 12), titel: frei(b) ? kurz(b.title, 30) : null, start: hm(b.start), ende: hm(b.end), dauer_min: b.dur, status: b.status, fest: Boolean(b.fixed) })),
    lernthema: lernthema({ today, learn, eigeneThemen, eigenePakete, settings: S }),
    buch,
    luecken: luecken({
      blocks: alle,
      von,
      bis: Number(d.limitEnd) || 0,
      lernenOffenMin: d.frei?.art === 'urlaub' ? 0 : Math.max(0, Math.round(lernZiel - learnMin(objekt(day)))), // im Urlaub kein Lernziel
      lesenOffen: Boolean(buch) && !(Number(objekt(day).pages) > 0),
    }),
  };
}

/**
 * Zahlen für die lokale Analyse (JARVIS/Ollama formuliert nur): Woche gegen Vorwoche und Stimmungsvergleich,
 * gerechnet mit denselben Funktionen wie die Review-Seite der App. Nur Zahlen und feste Namen, kein Freitext.
 */
export function analyse({ today, days, meta, settings }) {
  const we = weekdayMon(today) >= 5;
  const r = weekReview(days || {}, meta || {}, today);
  const mood = moodInsights(days || {}, today, {
    sleepGoal: Number(settings?.sleepGoal) || 480,
    learnTarget: Number(settings?.learnTarget?.[we ? 'we' : 'wk']) || (we ? 60 : 45),
    waterGoal: Number(settings?.waterGoal) || 3000,
  });
  const w = (x) => ({ tage: x.days, lernen_min: x.learnMin, lerntage: x.learnDays, ausgefallen: x.missed, sport_tage: x.sport, wasser_ziel_tage: x.waterDays, seiten: x.pages, punkte: x.points, abendchecks: x.evenings });
  return {
    datum: today,
    woche: { ...w(r.cur), schon_erledigt: { anzahl: r.cur.early.n, min: r.cur.early.min, gut: r.cur.early.good, schwach: r.cur.early.weak, guete_schnitt: r.cur.early.avg } },
    vorwoche: w(r.prev),
    lernen_diff_min: r.prev.days ? r.cur.learnMin - r.prev.learnMin : null,
    bester_tag: r.cur.best ? { datum: r.cur.best.date, lernen_min: r.cur.best.min } : null,
    stimmung: { bewertete_abende: mood.rated, faktoren: mood.out.slice(0, 4).map((o) => ({ faktor: o.factor, mit: o.yes, ohne: o.no, tage_mit: o.nYes, tage_ohne: o.nNo, diff: o.diff })) },
  };
}

export function training({ sessions }) {
  const liste = (Array.isArray(sessions) ? sessions : [])
    .filter((s) => s && isDate(s.date))
    .slice(-20)
    .reverse()
    .map((s) => {
      const ex = s.exercises || [];
      const saetze = ex.reduce((a, e) => a + (e.sets || []).length, 0);
      const vol = ex.reduce((a, e) => a + (e.sets || []).reduce((b, x) => b + (x.kg || 0) * (x.reps || 0), 0), 0);
      return { datum: s.date, uebungen: ex.length, saetze, volumen_kg: Math.round(vol) };
    });
  return { anzahl: liste.length, einheiten: liste };
}

export function schlaf({ today, days, settings }) {
  const ziel = Number(settings?.sleepGoal) || 480;
  const nachte = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, -i);
    const bed = days[addDays(d, -1)]?.sleep?.bed;
    const wake = days[d]?.wake;
    if (typeof bed !== 'number' || typeof wake !== 'number') continue;
    const dur = wake + 1440 - bed;
    if (dur >= 120 && dur <= 960) nachte.push({ datum: d, dauer_min: dur });
  }
  const schuld = nachte.reduce((a, n) => a + Math.max(0, ziel - n.dauer_min), 0);
  const schnitt = nachte.length ? Math.round(nachte.reduce((a, n) => a + n.dauer_min, 0) / nachte.length) : null;
  return { ziel_min: ziel, naechte: nachte.length, schnitt_min: schnitt, schuld_min: schuld, verlauf: nachte };
}

export function karten({ today, srs }) {
  const st = Object.values(srs || {}).filter((s) => s && typeof s.box === 'number');
  const boxen = [0, 0, 0, 0, 0];
  let faellig = 0;
  for (const s of st) {
    if (s.box >= 1 && s.box <= 5) boxen[s.box - 1]++;
    if (String(s.due || '') <= today) faellig++;
  }
  return { gelernt: st.length, faellig, gemeistert: boxen[4], boxen };
}

export const antwort = (daten) => ({ ok: true, v: VERSION, daten });
export const fehler = (code, hinweis) => ({ ok: false, v: VERSION, fehler: { code, hinweis } });
export const groesse = (o) => new TextEncoder().encode(JSON.stringify(o)).length;
