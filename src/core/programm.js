// Verbindet das Jahresprogramm mit den gespeicherten Daten (Schlüssel „program“, je Tag D.program).
import * as store from './store.js';
import * as A from './actions.js';
import * as P from '../engine/programm.js';

export const getProgram = () => store.get('program', null);

export function stateFor(program, date) {
  const s = A.statsFor(date, { now: null });
  const D = store.getDay(date);
  return P.dayState(program, D, { learnMin: s.learnMin, read: s.read, sport: s.sport }, P.levelFor(D, s.plan));
}
export const states = (program) => (date) => stateFor(program, date);

/** Neue Datei übernehmen. Der Fortschritt gleich benannter Ziele bleibt erhalten. */
export function importProgram(src) {
  const r = P.parseProgram(src);
  if (r.error) return r;
  const old = getProgram();
  for (const [k, m] of Object.entries(r.program.months)) {
    for (const g of m.goals) g.done = Math.max(g.done, old?.months?.[k]?.goals.find((x) => x.text === g.text)?.done || 0);
  }
  store.set('program', r.program);
  return r;
}

export function saveMonth(month, input) {
  const p = getProgram();
  if (!p) return;
  const old = p.months[month]?.goals || [];
  const next = P.cleanMonth(input);
  next.goals.forEach((g) => { g.done = old.find((x) => x.text === g.text)?.done || 0; });
  store.set('program', { ...p, months: { ...p.months, [month]: next } });
}

export function stepGoal(month, id, by) {
  const p = getProgram();
  const g = p?.months[month]?.goals.find((x) => x.id === id);
  if (!g) return;
  g.done = Math.max(0, Math.min(g.target, g.done + by));
  store.set('program', p);
}

const patchDay = (date, fn) => store.updateDay(date, (d) => {
  d.program = d.program || {};
  fn(d.program);
});
export const setLevel = (date, level) => patchDay(date, (d) => { d.level = level; });
export const flip = (date, key) => patchDay(date, (d) => { d[key] = !d[key]; });
export function addMin(date, id, n) {
  patchDay(date, (d) => {
    d.min = { ...d.min, [id]: Math.max(0, Math.min(600, (d.min?.[id] || 0) + n)) };
  });
}
/** Haken: fehlende Minuten auffüllen, oder die eigenen Minuten wieder wegnehmen. */
export function tick(date, id) {
  const p = getProgram();
  const h = p && stateFor(p, date).habits.find((x) => x.id === id);
  if (!h) return;
  addMin(date, id, h.done ? -600 : h.target - h.min);
}
