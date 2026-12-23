// Werkstatt: reine Rechenlogik für die zusätzlichen Funktionen (Karteikarten-Wiederholung, Klausuren, Projekte,
// Schlaf, Auswertungen, Zinseszins, Sprachbefehle). Kein Speicherzugriff, alles testbar.
import { addDays, diffDays, mondayOf, weekdayIdx, dstShiftMin } from '../lib/dates.js';
import { learnMinutes, dayStatus } from './discipline.js';

// ---------- Karteikarten-Wiederholung (Leitner) ----------
/** Abstand in Tagen bis zur nächsten Abfrage, je Fach (Fach 1 bis 5). */
export const BOX_DAYS = [1, 3, 7, 16, 35];
export const MAX_BOX = BOX_DAYS.length;

/** Neuer Stand einer Karte nach einer Antwort. Richtig: ein Fach höher. Falsch: zurück in Fach 1, morgen wieder. */
export function srsAnswer(entry, ok, today) {
  const box = ok ? Math.min(MAX_BOX, (entry?.box || 0) + 1) : 1;
  return { box, due: addDays(today, BOX_DAYS[box - 1]), seen: (entry?.seen || 0) + 1, ok: (entry?.ok || 0) + (ok ? 1 : 0) };
}

/** Fällige Karten: zuerst die am längsten überfälligen, dann neue. cards: [{id,...}], state: id -> { box, due }. */
export function srsDue(cards, state, today, limit = 10) {
  const dueOld = cards.filter((c) => state[c.id] && state[c.id].due <= today).sort((a, b) => state[a.id].due.localeCompare(state[b.id].due));
  const fresh = cards.filter((c) => !state[c.id]);
  return [...dueOld, ...fresh].slice(0, limit);
}

export function srsStats(cards, state, today) {
  const ids = new Set(cards.map((c) => c.id));
  let due = 0;
  let fresh = 0;
  const boxes = Array(MAX_BOX).fill(0);
  for (const c of cards) {
    const s = state[c.id];
    if (!s) fresh++;
    else {
      boxes[s.box - 1]++;
      if (s.due <= today) due++;
    }
  }
  const known = Object.keys(state).filter((id) => ids.has(id)).length;
  return { total: cards.length, fresh, due, boxes, known, mastered: boxes[MAX_BOX - 1] };
}

// ---------- Zinseszins ----------
/** Monatliche Sparrate mit jährlichem Zins (nominal, monatlich verzinst). Rückgabe: Verlauf je Jahr und Endwerte. */
export function sparplan({ start = 0, monthly = 0, ratePct = 0, years = 1 }) {
  const n = Math.max(0, Math.min(60, Math.round(years)));
  const i = Math.pow(1 + ratePct / 100, 1 / 12) - 1; // gleichwertiger Monatszins
  let value = Number(start) || 0;
  let paid = value;
  const rows = [{ year: 0, paid, value }];
  for (let y = 1; y <= n; y++) {
    for (let m = 0; m < 12; m++) {
      value = value * (1 + i) + (Number(monthly) || 0);
      paid += Number(monthly) || 0;
    }
    rows.push({ year: y, paid: Math.round(paid * 100) / 100, value: Math.round(value * 100) / 100 });
  }
  const last = rows[rows.length - 1];
  return { rows, paid: last.paid, value: last.value, gain: Math.round((last.value - last.paid) * 100) / 100, doubling: ratePct > 0 ? Math.round((72 / ratePct) * 10) / 10 : null };
}

// ---------- Klausuren ----------
/** Verteilt den Lernaufwand einer Klausur auf die Tage davor (höchstens die letzten 14). Rückgabe: Zeilen je Tag. */
export function examPlan(exam, today) {
  const left = diffDays(today, exam.date);
  if (left < 0) return { left, rows: [], perDay: 0, todayMin: 0, tight: false };
  const span = Math.max(1, Math.min(14, left)); // Tage zum Lernen, Klausurtag selbst nicht
  const total = Math.max(15, Number(exam.minutes) || 300);
  const perDay = Math.max(5, Math.ceil(total / span / 5) * 5);
  const rows = [];
  for (let k = span; k >= 1; k--) rows.push({ date: addDays(exam.date, -k), min: perDay });
  const mine = rows.filter((r) => r.date >= today);
  return { left, rows: mine, perDay, todayMin: mine.find((r) => r.date === today)?.min || 0, tight: perDay > 60 };
}
export function nextExam(exams, today) {
  return [...exams].filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
}

// ---------- Projekte (zum Beispiel Facharbeit) ----------
const STEPS = [
  [0.12, 'Thema und Gliederung festlegen'],
  [0.35, 'Quellen sammeln und lesen'],
  [0.7, 'Rohfassung schreiben'],
  [0.88, 'Überarbeiten und Quellen prüfen'],
  [1, 'Abgabe'],
];
/** Meilensteine rückwärts von der Frist, gleichmäßig zwischen heute und Abgabe. */
export function projectMilestones(due, today) {
  const span = Math.max(STEPS.length, diffDays(today, due));
  let prev = today;
  return STEPS.map(([frac, title], i) => {
    let date = i === STEPS.length - 1 ? due : addDays(today, Math.round(span * frac));
    if (date < prev) date = prev;
    if (date > due) date = due;
    prev = date;
    return { id: `m${i + 1}`, title, date, done: false };
  });
}
export function projectProgress(p) {
  const total = p.milestones.length || 1;
  const done = p.milestones.filter((m) => m.done).length;
  const next = p.milestones.find((m) => !m.done) || null;
  return { done, total, frac: done / total, next };
}

// ---------- Schlaf ----------
/** Schlafdauer der Nacht vor `date` in Minuten: Einschlafzeit des Vortags bis Aufstehzeit. null, wenn unplausibel oder unbekannt. */
export function sleepNight(days, date) {
  if (typeof days[date]?.sleepMin === 'number') return days[date].sleepMin; // mit dem Regler eingetragen
  const bed = days[addDays(date, -1)]?.sleep?.bed;
  const wake = days[date]?.wake;
  if (typeof bed !== 'number' || typeof wake !== 'number') return null;
  // Nacht über die Zeitumstellung (02:00 bis 03:00 im Datum `date`): die Uhr zeigt eine Stunde mehr bzw. weniger, als geschlafen wurde
  const dur = wake + 1440 - bed + (bed < 1560 && wake >= 180 ? dstShiftMin(date) : 0);
  return dur >= 120 && dur <= 960 ? dur : null;
}
export function sleepDebt(days, today, goal = 480, n = 7) {
  const nights = [];
  for (let i = 0; i < n; i++) {
    const date = addDays(today, -i);
    const dur = sleepNight(days, date);
    if (dur != null) nights.push({ date, dur });
  }
  const debt = nights.reduce((a, x) => a + Math.max(0, goal - x.dur), 0);
  const avg = nights.length ? Math.round(nights.reduce((a, x) => a + x.dur, 0) / nights.length) : null;
  return { nights, debt, avg };
}

// ---------- Auswertung: Stimmung und Leistung ----------
const sportDone = (D) => Boolean(D?.done?.sport || D?.done?.handball);
const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
/** Vergleicht die Abendbewertung (1 bis 5) an Tagen mit und ohne Sport, Schlafziel, Lernziel, Wasserziel. Braucht mindestens 3 Tage je Gruppe. */
export function moodInsights(days, today, { sleepGoal = 480, learnTarget = 45, waterGoal = 3000 } = {}) {
  const rated = Object.entries(days).filter(([d, D]) => d <= today && typeof D?.evening?.rating === 'number');
  const factors = [
    ['Sport', ([, D]) => sportDone(D)],
    ['Schlaf', ([d]) => { const s = sleepNight(days, d); return s == null ? null : s >= sleepGoal - 30; }],
    ['Lernziel', ([, D]) => learnMinutes(D) >= learnTarget],
    ['Wasserziel', ([, D]) => (D.water || 0) >= waterGoal],
  ];
  const out = [];
  for (const [name, test] of factors) {
    const yes = [];
    const no = [];
    for (const e of rated) {
      const t = test(e);
      if (t === null) continue;
      (t ? yes : no).push(e[1].evening.rating);
    }
    if (yes.length >= 3 && no.length >= 3) out.push({ factor: name, yes: avg(yes), no: avg(no), nYes: yes.length, nNo: no.length, diff: Math.round((avg(yes) - avg(no)) * 10) / 10 });
  }
  return { rated: rated.length, out: out.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)) };
}

// ---------- Wochenreview ----------
/** "Schon erledigt"-Einträge eines Tages: Anzahl, Minuten und Güte (1 schwach bis 3 gut). */
export function earlyStats(D) {
  const e = Object.values(D?.done || {}).filter((x) => x && x.early);
  const q = e.map((x) => x.quality).filter((x) => [1, 2, 3].includes(x));
  return { n: e.length, min: e.reduce((a, x) => a + (Number(x.min) || 0), 0), q };
}
export function weekSummary(days, meta, mon, today) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter((d) => d <= today && d >= (meta?.startDate || '0000'));
  const learn = dates.map((d) => learnMinutes(days[d] || {}));
  const status = dates.map((d) => dayStatus(days[d], d, today, meta));
  const sum = (f) => dates.reduce((a, d) => a + f(days[d] || {}), 0);
  const early = dates.map((d) => earlyStats(days[d]));
  const qs = early.flatMap((e) => e.q);
  const best = dates.length ? dates[learn.indexOf(Math.max(...learn))] : null;
  return {
    days: dates.length,
    learnMin: Math.round(learn.reduce((a, b) => a + b, 0)),
    learnDays: status.filter((s) => s === 'done').length,
    missed: status.filter((s) => s === 'missed').length,
    sport: dates.filter((d) => sportDone(days[d])).length,
    waterDays: dates.filter((d) => (days[d]?.water || 0) >= 3000).length,
    pages: sum((D) => D.pages || 0),
    deeds: sum((D) => (D.deeds || []).length),
    points: sum((D) => D.points || 0),
    evenings: dates.filter((d) => days[d]?.evening?.done).length,
    early: { n: early.reduce((a, e) => a + e.n, 0), min: Math.round(early.reduce((a, e) => a + e.min, 0)), good: qs.filter((x) => x === 3).length, weak: qs.filter((x) => x === 1).length, avg: avg(qs) },
    best: best && Math.max(...learn) > 0 ? { date: best, min: Math.round(Math.max(...learn)) } : null,
  };
}
export function weekReview(days, meta, today) {
  const mon = mondayOf(today);
  const cur = weekSummary(days, meta, mon, today);
  const prev = weekSummary(days, meta, addDays(mon, -7), addDays(mon, -1));
  const lines = [];
  const delta = (a, b, unit) => (b == null || prev.days === 0 ? '' : ` (${a - b >= 0 ? '+' : '−'}${Math.abs(Math.round(a - b))} ${unit} zur Vorwoche)`);
  if (cur.days) {
    lines.push(`Lernen: ${cur.learnDays} von ${cur.days} Tagen, ${cur.learnMin} Minuten${delta(cur.learnMin, prev.learnMin, 'Min')}.`);
    lines.push(`Sport an ${cur.sport} Tagen, Wasserziel an ${cur.waterDays}${delta(cur.sport, prev.sport, 'Tage')}.`);
    lines.push(`Gelesen: ${cur.pages} Seiten. Gute Taten: ${cur.deeds}. Abendcheck: ${cur.evenings} von ${cur.days} Tagen.`);
    if (cur.early.n) lines.push(`Schon erledigt: ${cur.early.n} Mal, ${cur.early.min} Minuten${cur.early.avg != null ? `, Güte im Schnitt ${String(cur.early.avg).replace('.', ',')} von 3 (${cur.early.good} gut, ${cur.early.weak} schwach)` : ''}.`);
    if (cur.missed) lines.push(`${cur.missed} Tag${cur.missed > 1 ? 'e' : ''} komplett ausgefallen.`);
  }
  return { cur, prev, lines };
}

// ---------- Skills ----------
/** Level eines Themas aus dem Lernstand: Sitzungen und Wissensstand. Mark I bis Mark X. */
export function skillOf(p) {
  const xp = (p.sessions || 0) * 10 + Math.round(p.k || 0) * 2 + (p.teachPassed || 0) * 15;
  const level = Math.min(10, Math.floor(xp / 60));
  const base = level * 60;
  return { xp, level, frac: level >= 10 ? 1 : (xp - base) / 60, nextAt: (level + 1) * 60 };
}
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const markName = (level) => (level <= 0 ? 'Prototyp' : `Mark ${ROMAN[Math.min(10, level)]}`);

// ---------- Training ----------
/** Vorschlag für das nächste Mal: alle Sätze der letzten Einheit geschafft (mindestens Zielwiederholungen), dann 2,5 kg mehr. */
export function trainingSuggest(history, name, targetReps = 8) {
  const key = name.trim().toLowerCase();
  const last = [...history].reverse().find((s) => s.exercises?.some((e) => e.name.trim().toLowerCase() === key));
  if (!last) return null;
  const ex = last.exercises.find((e) => e.name.trim().toLowerCase() === key);
  const sets = (ex.sets || []).filter((s) => s.kg > 0 && s.reps > 0);
  if (!sets.length) return null;
  const top = Math.max(...sets.map((s) => s.kg));
  const allDone = sets.filter((s) => s.kg === top).every((s) => s.reps >= targetReps);
  return { last: top, next: allDone ? top + 2.5 : top, up: allDone, date: last.date };
}
export const volume = (session) => Math.round((session.exercises || []).reduce((a, e) => a + (e.sets || []).reduce((b, s) => b + (s.kg || 0) * (s.reps || 0), 0), 0));

// ---------- Sprachbefehle (TB-015) ----------
/** Ordnet einen gesprochenen Satz einem Befehl zu. Gibt null zurück, wenn nichts passt. */
export function parseSprache(text) {
  const t = String(text || '').toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const w = /(?:trinke?|wasser|getrunken)\D*(\d{2,4})\s*(?:ml|milliliter)?/.exec(t) || /(\d{2,4})\s*(?:ml|milliliter)\s*wasser/.exec(t);
  if (w) return { cmd: 'wasser', ml: Math.min(1000, Number(w[1])) };
  if (/\bwasser\b|\bgetrunken\b/.test(t)) return { cmd: 'wasser', ml: 250 };
  if (/\b(morning|morgen|guten morgen|briefing)\b/.test(t)) return { cmd: 'morning' };
  if (/\b(next|nächste|naechste|was jetzt|was steht an|was ist dran)\b/.test(t)) return { cmd: 'next' };
  if (/\b(status|stand|wie läuft|wie laeuft)\b/.test(t)) return { cmd: 'status' };
  if (/\b(done|fertig|erledigt)\b/.test(t)) return { cmd: 'done' };
  if (/\b(focus|fokus|lernen|lektion)\b/.test(t)) return { cmd: 'focus' };
  if (/abend|evening|schlafen/.test(t)) return { cmd: 'evening' };
  return null;
}

// ---------- Hilfen ----------
export { weekdayIdx };

// ---------- Training: Text einlesen ----------
/**
 * Liest Zeilen wie "Bankdrücken 60x8 60x8 50x10" (auch "60 x 8", "62,5x8", Komma oder Leerzeichen zwischen den Sätzen).
 * Rückgabe: { exercises, errors }. Zeilen ohne gültigen Satz landen in errors.
 */
export function parseTrainingText(text) {
  const exercises = [];
  const errors = [];
  for (const raw of String(text || '').split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    const first = line.search(/\d/);
    const name = (first > 0 ? line.slice(0, first) : '').trim().replace(/[:\-–]+$/, '').trim();
    const sets = [];
    const re = /(\d+(?:[.,]\d+)?)\s*(?:kg)?\s*[x×*]\s*(\d{1,3})/gi;
    let m;
    while ((m = re.exec(line.slice(Math.max(0, first))))) sets.push({ kg: Number(m[1].replace(',', '.')), reps: Number(m[2]) });
    if (!name || !sets.length || sets.some((s) => s.kg > 600 || s.reps < 1)) errors.push(line);
    else exercises.push({ name: name.slice(0, 40), sets: sets.slice(0, 12) });
  }
  return { exercises: exercises.slice(0, 20), errors };
}

// ---------- Morgenbriefing ----------
/**
 * Kurze Zeilen für die Karte oben auf Heute. Reine Funktion: alles, was sie braucht, kommt als Eingabe.
 * Es gibt keine Wetterdaten und keine Netzabfrage, nur das, was die App selbst weiß.
 */
export function briefingLines({ today, streak = 0, exam = null, project = null, cardsDue = 0, homeworkOpen = 0, debt = 0, weekday = 0, next = null }) {
  const lines = [];
  if (streak > 0) lines.push(`Serie: ${streak} ${streak === 1 ? 'Tag' : 'Tage'}.`);
  else lines.push('Serie: heute fängst du neu an.');
  if (next) lines.push(`Als Nächstes: ${next}.`);
  if (exam) {
    const n = diffDays(today, exam.date);
    if (n <= 14) lines.push(`${exam.title}: ${n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`}.`);
  }
  if (project?.next) lines.push(`${project.title}: ${project.next.title} (bis ${project.next.date.slice(8)}.${project.next.date.slice(5, 7)}.).`);
  if (cardsDue > 0) lines.push(`${cardsDue} Karteikarten warten.`);
  if (homeworkOpen > 0) lines.push(`${homeworkOpen} Hausaufgabe${homeworkOpen > 1 ? 'n' : ''} offen.`);
  if (debt >= 90) lines.push(`Du hast diese Woche ${Math.round(debt / 60)} Std Schlaf zu wenig. Geh heute früher ins Bett.`);
  if (weekday === 6) lines.push('Sonntag: Wirf einen Blick auf deinen Wochenrückblick.');
  return lines;
}
