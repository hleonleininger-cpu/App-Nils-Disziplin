// Jahresprogramm: Tagesgewohnheiten in drei Stufen und Monatsseiten. Reine Funktionen.
// Ziele und Themen stehen nicht im Code, sie kommen als Datei in die eigenen Daten.
import { addDays } from '../lib/dates.js';

export const LEVELS = [['voll', 'Voll'], ['lang', 'Langer Schultag'], ['notfall', 'Notfall']];
const LANG_AB = 15 * 60;
const AUTO = ['learn', 'read', 'sport'];

export function levelFor(D, plan) {
  if (LEVELS.some(([id]) => id === D.program?.level)) return D.program.level;
  if (plan.frei?.art === 'urlaub') return 'notfall';
  return !plan.weekend && plan.schoolEnd >= LANG_AB ? 'lang' : 'voll';
}

/** auto: was die App ohnehin weiß: { learnMin, read, sport } */
export function dayState(program, D, auto, level) {
  const habits = program.habits.map((h) => {
    const target = h[level];
    const eigene = D.program?.min?.[h.id] || 0;
    const min = eigene + (h.auto === 'learn' ? Math.round(auto.learnMin) : 0);
    const fertig = (h.auto === 'read' && auto.read) || (h.auto === 'sport' && auto.sport) || min >= target;
    return { id: h.id, name: h.name, auto: h.auto, target, min, free: target <= 0, done: target > 0 && fertig };
  });
  const pflicht = habits.filter((h) => !h.free);
  return { habits, level, done: pflicht.filter((h) => h.done).length, of: pflicht.length };
}

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

/** Die Tage eines Monats, die schon vorbei sind und ab Programmstart zählen. */
export function monthDays(program, month, today) {
  const out = [];
  for (let d = `${month}-01`; d.startsWith(month) && d < today; d = addDays(d, 1)) if (d >= program.start) out.push(d);
  return out;
}

/** Fortschritt der Monatsziele in Prozent: Mittel der Anteile, jedes Ziel zählt gleich. */
export function goalPct(month) {
  const goals = month?.goals || [];
  if (!goals.length) return 0;
  return Math.round((goals.reduce((a, g) => a + Math.min(1, g.done / g.target), 0) / goals.length) * 100);
}

export function monthReport(program, month, today, stateFor, dayOf) {
  const dates = monthDays(program, month, today);
  const states = dates.map(stateFor);
  const habits = program.habits.map((h) => {
    const mine = states.map((s) => s.habits.find((x) => x.id === h.id)).filter((x) => !x.free);
    const done = mine.filter((x) => x.done).length;
    return { id: h.id, name: h.name, done, of: mine.length, pct: pct(done, mine.length) };
  });
  const total = pct(habits.reduce((a, h) => a + h.done, 0), habits.reduce((a, h) => a + h.of, 0));
  const skillDays = dates.filter((d) => dayOf(d).program?.skill).length;
  const verdict = dates.length < 7 ? 'neu' : total >= 80 ? 'stark' : total >= 50 ? 'wackelt' : 'zurueck';
  return { days: dates.length, habits, total, skillDays, verdict };
}

/** Was an den letzten drei Tagen jedes Mal verlangt und nie erledigt war. */
export function slipping(program, today, stateFor) {
  const dates = [1, 2, 3].map((n) => addDays(today, -n));
  if (dates.some((d) => d < program.start)) return [];
  const states = dates.map(stateFor);
  return program.habits.filter((h) => states.every((s) => {
    const x = s.habits.find((y) => y.id === h.id);
    return !x.free && !x.done;
  }));
}

export function taskFor(program, date) {
  const tasks = program.months[date.slice(0, 7)]?.tasks || [];
  return tasks.length ? tasks[(Number(date.slice(8)) - 1) % tasks.length] : '';
}

const text = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const zahl = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

export function cleanMonth(m = {}) {
  return {
    theme: text(m.theme),
    mission: text(m.mission, 400),
    skill: text(m.skill),
    tasks: (Array.isArray(m.tasks) ? m.tasks : []).map((t) => text(t)).filter(Boolean).slice(0, 62),
    goals: (Array.isArray(m.goals) ? m.goals : []).filter((g) => text(g?.text)).slice(0, 12)
      .map((g, i) => ({ id: text(g.id, 20) || `z${i + 1}`, text: text(g.text), target: Math.max(1, zahl(g.target, 10000)), done: zahl(g.done, 10000) })),
  };
}

export function parseProgram(src) {
  let raw;
  try {
    raw = JSON.parse(src);
  } catch {
    return { error: 'Das ist keine gültige JSON-Datei.' };
  }
  const habits = (Array.isArray(raw?.habits) ? raw.habits : []).filter((h) => text(h?.name)).slice(0, 12).map((h, i) => ({
    id: text(h.id, 30) || `g${i + 1}`,
    name: text(h.name, 60),
    auto: AUTO.includes(h.auto) ? h.auto : null,
    voll: zahl(h.voll, 600),
    lang: zahl(h.lang, 600),
    notfall: zahl(h.notfall, 600),
  }));
  if (!habits.length) return { error: 'In der Datei fehlen die täglichen Gewohnheiten („habits“).' };
  const months = {};
  for (const [k, v] of Object.entries(raw.months || {})) if (/^\d{4}-(0[1-9]|1[0-2])$/.test(k)) months[k] = cleanMonth(v);
  const start = /^\d{4}-\d{2}-\d{2}$/.test(raw.start) ? raw.start : '2027-01-01';
  return { program: { start, habits, months } };
}
