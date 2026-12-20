// Werkstatt: Speicherzugriff für Karteikarten-Wiederholung, Klausuren, Projekte, Training und Schlaf.
// Jede Liste liegt unter einem eigenen Schlüssel im Speicher und wird damit wie alles andere gesichert und synchronisiert.
import * as store from './store.js';
import * as A from './actions.js';
import { itemsFromPacks } from '../engine/learning.js';
import * as W from '../engine/werkstatt.js';
import { todayStr, nowMin } from '../lib/clock.js';
import { uid } from '../lib/util.js';

// ---------- Karteikarten ----------
const SRS = 'srs';
export const srsState = () => store.get(SRS, {});
/** Alle Karteikarten aller Pakete, mit Paketname. */
export function srsCards() {
  const packs = A.getPacks();
  const title = new Map(packs.map((p) => [p.id, p.title]));
  return itemsFromPacks(packs).filter((i) => i.type === 'card').map((i) => ({ id: i.id, q: i.q, a: i.a, pack: title.get(i.packId) || '', uncertain: Boolean(i.uncertain) }));
}
export const srsOverview = (today = todayStr()) => W.srsStats(srsCards(), srsState(), today);
export function srsQueue(limit = 10, today = todayStr()) {
  return W.srsDue(srsCards(), srsState(), today, limit);
}
export function srsAnswerCard(id, ok, today = todayStr()) {
  const st = srsState();
  st[id] = W.srsAnswer(st[id], ok, today);
  store.set(SRS, st);
  return st[id];
}

// ---------- Klausuren ----------
const EXAMS = 'exams';
export const getExams = () => store.get(EXAMS, []).sort((a, b) => a.date.localeCompare(b.date));
export function addExam({ title, date, minutes }) {
  title = String(title || '').trim().slice(0, 60);
  if (!title) return { ok: false, msg: 'Wofür ist die Klausur? Gib ein Fach oder einen Titel ein.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return { ok: false, msg: 'Wann ist die Klausur? Wähle ein Datum.' };
  if (date < todayStr()) return { ok: false, msg: 'Das Datum liegt in der Vergangenheit.' };
  const min = Math.round(Number(minutes) || 300);
  if (min < 15 || min > 3000) return { ok: false, msg: 'Der Lernaufwand liegt zwischen 15 Minuten und 50 Stunden.' };
  store.set(EXAMS, [...getExams(), { id: uid(), title, date, minutes: min }]);
  return { ok: true };
}
export const removeExam = (id) => store.set(EXAMS, getExams().filter((e) => e.id !== id));

// ---------- Projekte ----------
const PROJECTS = 'projects';
export const getProjects = () => store.get(PROJECTS, []);
export function addProject({ title, due }) {
  title = String(title || '').trim().slice(0, 80);
  if (!title) return { ok: false, msg: 'Wie heißt das Projekt?' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due || '')) return { ok: false, msg: 'Bis wann muss es fertig sein? Wähle ein Datum.' };
  if (due < todayStr()) return { ok: false, msg: 'Die Frist liegt in der Vergangenheit.' };
  store.set(PROJECTS, [...getProjects(), { id: uid(), title, due, milestones: W.projectMilestones(due, todayStr()) }]);
  return { ok: true };
}
export function toggleMilestone(pid, mid) {
  store.set(PROJECTS, getProjects().map((p) => (p.id === pid ? { ...p, milestones: p.milestones.map((m) => (m.id === mid ? { ...m, done: !m.done } : m)) } : p)));
}
export const removeProject = (id) => store.set(PROJECTS, getProjects().filter((p) => p.id !== id));

// ---------- Training ----------
const TRAINING = 'training';
export const getTraining = () => store.get(TRAINING, []);
export function addTraining(text, date = todayStr()) {
  const { exercises, errors } = W.parseTrainingText(text);
  if (!exercises.length) return { ok: false, msg: errors.length ? `Nicht lesbar: ${errors.slice(0, 2).join(' | ')}. Schreibweise: Bankdrücken 60x8 60x8 50x10` : 'Trag mindestens eine Übung ein, zum Beispiel: Bankdrücken 60x8 60x8 50x10' };
  const list = getTraining();
  store.set(TRAINING, [...list, { id: uid(), date, exercises }].slice(-200));
  return { ok: true, errors };
}
export const removeTraining = (id) => store.set(TRAINING, getTraining().filter((t) => t.id !== id));

// ---------- Schlaf ----------
export function goToBed(date = todayStr()) {
  const m = Math.round(nowMin());
  store.updateDay(date, (d) => {
    d.sleep = { bed: m };
  });
  return m;
}
export const sleepGoal = () => store.getSettings().sleepGoal || 480;
