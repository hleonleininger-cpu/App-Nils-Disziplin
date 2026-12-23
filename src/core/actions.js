import { freiAm } from '../engine/frei.js';
import * as store from './store.js';
import { nowMin, nowTs, todayStr } from '../lib/clock.js';
import { addDays, diffDays, weekdayIdx } from '../lib/dates.js';
import { rng, uid } from '../lib/util.js';
import { buildDay, sportOf, isGame } from '../engine/plan.js';
import * as disc from '../engine/discipline.js';
import * as learning from '../engine/learning.js';
import { DEFAULT_TOPICS } from '../data/topics.js';
import { subjectName } from '../data/timetable.js';
import { BUILTIN_PACKS } from '../data/packs/index.js';
import { SURPRISES } from '../data/texts.js';
import { emit } from './events.js';

// ---------- Daten holen ----------
export const getTopics = () => [...DEFAULT_TOPICS, ...store.getCustomTopics()];
export function getPacks() {
  const map = new Map(BUILTIN_PACKS.map((p) => [p.id, p]));
  store.allPacks().forEach((p) => map.set(p.id, p));
  const all = [...map.values()];
  // Sobald es für ein Thema ein echtes Paket gibt, ersetzen die echten Pakete die Platzhalter dieses Themas.
  const hasReal = new Set(all.filter((p) => !p.placeholder).map((p) => p.topic));
  return all.filter((p) => !p.placeholder || !hasReal.has(p.topic));
}
export const topicInfo = (id) => getTopics().find((t) => t.id === id) || null;

/** Das Buch von heute: das, das du morgens ausgewählt hast, sonst das erste, das du gerade liest. */
export function currentBook(date = todayStr()) {
  const books = store.getBooks();
  const picked = store.getDay(date).picks?.read?.bookId;
  const p = picked && books.find((b) => b.id === picked);
  if (p) return p;
  return books.find((b) => !b.finished && b.reading !== false) || null;
}

export function topicIdFor(date) {
  const learn = store.getLearn();
  return learning.pickTopic({ date, learn, topics: getTopics(), packs: getPacks(), settings: store.getSettings() });
}
export function topicFor(date) {
  const id = topicIdFor(date);
  const t = topicInfo(id);
  return t ? { ...t } : null;
}
/** Schreibt die Themenwahl fest (nur bei Aktionen, nie beim Rendern). */
export function ensureTopicPlan(date) {
  const learn = store.getLearn();
  if (learn.plan?.[date]) return learn.plan[date];
  const id = learning.pickTopic({ date, learn, topics: getTopics(), packs: getPacks(), settings: store.getSettings() });
  store.updateLearn((l) => {
    l.plan = l.plan || {};
    l.plan[date] = id;
    if (l.current !== id) {
      l.current = id;
      const p = learning.progressOf(l, id);
      p.runDays = 0;
      l.topics[id] = p;
    }
  });
  return id;
}

export function nowFor(date) {
  const today = todayStr();
  if (date === today) return nowMin();
  return date < today ? 1440 : null;
}

export function planFor(date, opts = {}) {
  const S = store.getSettings();
  const TT = store.getTimetable();
  const D = opts.D || store.getDay(date);
  const meta = store.getMeta();
  const today = todayStr();
  const now = 'now' in opts ? opts.now : nowFor(date);
  return buildDay({
    date, S, TT, D, now,
    carry: date >= today ? meta.carry : [],
    comp: meta.comps?.[date] || null,
    topic: topicFor(date),
    book: currentBook(date),
    homework: store.allHomework(),
  });
}
export function statsFor(date, opts = {}) {
  const S = store.getSettings();
  const meta = store.getMeta();
  const D = store.getDay(date);
  const today = todayStr();
  return disc.dayStats({ date, S, TT: store.getTimetable(), D, comp: meta.comps?.[date] || null, now: 'now' in opts ? opts.now : nowFor(date), carry: date >= today ? meta.carry : [], homework: store.allHomework(), topic: topicFor(date) });
}
export function streakNow() {
  const today = todayStr();
  return disc.computeStreak(store.allDays(), today, store.getMeta());
}

// ---------- Punkte ----------
export function award(date, n, why) {
  if (!n) return 0;
  store.updateMeta((m) => {
    m.points += n;
    m.pointsLog.push({ d: date, n, why, t: Date.now() });
    if (m.pointsLog.length > 300) m.pointsLog.splice(0, m.pointsLog.length - 300);
  });
  store.updateDay(date, (d) => {
    d.points = (d.points || 0) + n;
  });
  return n;
}
export function trackUsage(id) {
  store.updateMeta((m) => {
    m.usage[id] = (m.usage[id] || 0) + 1;
  });
}

function maybeSurprise(date, id) {
  const S = store.getSettings();
  if (!S.mechanics.surprise) return null;
  const r = rng(`${date}|${id}|s`)();
  if (r > 0.28) return null;
  const s = SURPRISES[Math.floor(rng(`${date}|${id}|t`)() * SURPRISES.length)];
  if (s.type === 'points') award(date, s.points, 'Überraschung');
  trackUsage('surprise');
  return s;
}

// ---------- Aufstehen ----------
export function confirmWake(date = todayStr()) {
  store.updateDay(date, (d) => {
    d.wake = Math.round(nowMin());
    d.wakeOversleep = false;
  });
}
export function setWake(date, minutes, oversleep = true) {
  store.updateDay(date, (d) => {
    d.wake = Math.round(minutes);
    d.wakeOversleep = oversleep;
  });
}

// ---------- Blöcke ----------
// ---------- Tagesauswahl: was mache ich heute? ----------
/** Fächer aus dem Stundenplan und den Hausaufgaben, zur Auswahl für "Lernen für die Schule". */
export function schoolSubjects() {
  const TT = store.getTimetable();
  const set = new Set();
  for (const wk of Object.values(TT || {})) for (const day of wk) for (const cell of day) if (cell) set.add(subjectName(cell));
  store.allHomework().forEach((h) => h.subject && set.add(h.subject));
  return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b, 'de'));
}
/** Lernen heute: { mode: 'school', subject, what } oder { mode: 'topic', topicId }. */
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Eigene Zeit für einen Punkt: { start: 'HH:MM', dur: Minuten }. Leer = automatisch geplant. */
function cleanTime(t, min, max, def) {
  if (!t || !t.start) return null;
  if (!TIME_RE.test(t.start)) return undefined; // ungültig
  const d = Math.round(Number(t.dur) || def);
  if (d < min || d > max) return undefined;
  return { start: t.start, dur: d };
}
/** Eine neue Auswahl mit Uhrzeit ersetzt eine ältere Änderung von Beginn und Dauer, sonst bliebe die alte Zeit stehen. */
function dropEditTime(d, id) {
  const e = d.edits?.[id];
  if (!e) return;
  delete e.start;
  delete e.dur;
  delete e.title; // die neue Auswahl (Fach, Thema, Buch) bestimmt den Namen, ein früher festgehaltener Name würde sie überdecken
  if (!Object.keys(e).length) delete d.edits[id];
}
export function setLearnPick(date, pick) {
  const time = cleanTime(pick.time, 10, 240, 45);
  if (time === undefined) return { ok: false, msg: 'Die Zeit für das Lernen stimmt nicht: Beginn als Uhrzeit, Dauer 10 bis 240 Minuten.' };
  const p = { mode: pick.mode === 'topic' ? 'topic' : 'school' };
  if (time) p.time = time;
  if (p.mode === 'school') {
    p.subject = String(pick.subject || '').trim().slice(0, 40) || 'Schule';
    p.what = String(pick.what || '').trim().slice(0, 80);
  } else {
    if (!getTopics().some((t) => t.id === pick.topicId)) return { ok: false, msg: 'Dieses Thema gibt es nicht.' };
    p.topicId = pick.topicId;
    store.updateLearn((l) => {
      l.plan = l.plan || {};
      l.plan[date] = p.topicId;
      if (l.current !== p.topicId) {
        l.current = p.topicId;
        const pr = learning.progressOf(l, p.topicId);
        pr.runDays = 0;
        l.topics[p.topicId] = pr;
      }
    });
  }
  store.updateDay(date, (d) => {
    if (time) dropEditTime(d, 'learn');
    d.picks = { ...(d.picks || {}), learn: p, at: nowTs() };
  });
  return { ok: true };
}
/** Lesen heute: welches Buch, auf welcher Seite du gerade bist. */
export function setReadPick(date, bookId, page, rawTime) {
  const book = store.getBooks().find((b) => b.id === bookId);
  if (!book) return { ok: false, msg: 'Wähle ein Buch aus.' };
  const time = cleanTime(rawTime, 5, 180, store.getSettings().readMinutes || 20);
  if (time === undefined) return { ok: false, msg: 'Die Zeit für das Lesen stimmt nicht: Beginn als Uhrzeit, Dauer 5 bis 180 Minuten.' };
  const pg = Math.max(0, Math.min(book.pages || 99999, Math.round(Number(page) || 0)));
  const isToday = date <= todayStr(); // für spätere Tage wird nur das Buch vorgemerkt, die Seite ändert sich erst dann
  if (isToday) {
    updateBook(bookId, (b) => {
      b.page = pg;
      b.reading = true;
      b.finished = false;
    });
  }
  store.updateDay(date, (d) => {
    if (time) dropEditTime(d, 'read');
    d.picks = { ...(d.picks || {}), read: time ? { bookId, time } : { bookId }, at: nowTs() };
    d.readStart = { bookId, page: pg };
  });
  return { ok: true };
}
/** Training heute: Art, Beginn, Dauer und Fahrzeit (hin und zurück zusammen). Die Zeiten legt Nils selbst fest. */
export function setSportPick(date, { name, start, dur, travel }) {
  const n = String(name || '').trim().slice(0, 30);
  if (!n) return { ok: false, msg: 'Was trainierst du? Zum Beispiel Handball, Gym, Boxen, MMA.' };
  const game = isGame(n);
  if (!TIME_RE.test(String(start || ''))) return { ok: false, msg: `Wann beginnt ${game ? 'das Spiel' : 'das Training'}? Bitte eine Uhrzeit eintragen.` };
  const d = Math.round(Number(dur));
  if (!Number.isFinite(d) || d < 15 || d > 300) return { ok: false, msg: `Die Dauer ${game ? 'des Spiels' : 'des Trainings'} liegt zwischen 15 und 300 Minuten.` };
  const t = Math.round(Number(travel) || 0);
  if (t < 0 || t > 240) return { ok: false, msg: 'Hin- und Rückweg zusammen: 0 bis 240 Minuten.' };
  store.updateDay(date, (x) => {
    x.picks = { ...(x.picks || {}), sport: { name: n, start, dur: d, travel: t }, at: nowTs() };
    // Eine alte Absage oder Erledigung des Sports gilt für das neue Training nicht mehr
    if (x.skipped) delete x.skipped.sport;
  });
  // Merken: nächstes Mal sind Dauer und Fahrzeit für dieses Training schon eingetragen
  store.updateSettings((s) => {
    s.sportMem = { ...(s.sportMem || {}), [n.toLowerCase()]: { start, dur: d, travel: t } };
  });
  return { ok: true };
}
/** Heute kein Training: der Dialog fragt nicht mehr danach. */
export function setNoSport(date) {
  store.updateDay(date, (x) => {
    x.picks = { ...(x.picks || {}), sport: { none: true }, at: nowTs() };
  });
}
export const picksOf = (date) => store.getDay(date).picks || {};
/** Fehlt für heute noch eine Auswahl? Training (wenn eines geplant ist), Lernen, Lesen. */
export const picksMissing = (date) => {
  if (freiAm(date, store.getDay(date))?.art === 'urlaub') return [];
  const p = picksOf(date);
  const S = store.getSettings();
  const sp = sportOf(S, weekdayIdx(date));
  const needSport = !S.autoSportTimes && sp.type !== 'none' && !p.sport;
  return [needSport && 'sport', !p.learn && 'learn', !p.read && 'read'].filter(Boolean);
};
function ensureReadStart(date) {
  const D = store.getDay(date);
  const book = currentBook(date);
  if (!book || (D.readStart && D.readStart.bookId === book.id)) return;
  store.updateDay(date, (d) => {
    d.readStart = { bookId: book.id, page: book.page || 0 };
  });
}
/** Abendcheck: so viele Seiten hast du heute gelesen. Das Buch rückt entsprechend vor (nie doppelt gezählt). */
/** Das Buch, in das die Seiten von heute gehen: das ausgewählte, sonst das, in das heute schon eingetragen wurde. */
export function pagesBook(date = todayStr()) {
  const D = store.getDay(date);
  const id = D.picks?.read?.bookId || D.readStart?.bookId;
  return (id && store.getBooks().find((b) => b.id === id)) || currentBook(date);
}

export function recordPages(date, n) {
  const pages = Math.max(0, Math.min(2000, Math.round(Number(n) || 0)));
  const book = pagesBook(date);
  if (!book) return { ok: false, msg: 'Es ist kein Buch ausgewählt.' };
  const D = store.getDay(date);
  const start = D.readStart && D.readStart.bookId === book.id ? D.readStart.page : Math.max(0, (book.page || 0) - (D.pages || 0));
  store.updateDay(date, (d) => {
    d.pages = pages;
    d.readStart = { bookId: book.id, page: start };
  });
  updateBook(book.id, (b) => {
    const warAmEnde = b.pages && b.page >= b.pages;
    b.page = Math.min(b.pages || 99999, start + pages);
    if (warAmEnde && b.page < b.pages) {
      b.finished = false;
      b.reading = true;
    }
    if (b.pages && b.page >= b.pages) {
      b.finished = true;
      b.reading = false;
    }
  });
  return { ok: true, book: book.title, from: start, to: start + pages };
}

export function startBlock(date, id) {
  store.updateDay(date, (d) => {
    d.started = d.started || {};
    d.started[id] = { min: Math.round(nowMin()), ts: nowTs() };
  });
}
export function cancelStart(date, id) {
  store.updateDay(date, (d) => {
    if (d.started) delete d.started[id];
  });
}
/** Arten von Blöcken, die man nachträglich als erledigt eintragen kann ("Hab ich gemacht"). */
export const LATE_KINDS = ['sport', 'learn', 'read', 'sd', 'hw', 'project', 'comp', 'custom'];
export function canFinishLate(b) {
  return Boolean(b) && b.status === 'missed' && LATE_KINDS.includes(b.kind);
}
/** Ich habe es gemacht, aber nicht in der App abgehakt (zum Beispiel beim Training ohne Handy). */
export function finishLate(date, blockId, info = {}) {
  const b = planFor(date).blocks.find((x) => x.id === blockId);
  if (!canFinishLate(b)) return { ok: false, msg: 'Das lässt sich nicht nachtragen.' };
  const res = finishBlock(date, b, { ...info, minutes: info.minutes ?? b.dur, late: true });
  return { ok: true, ...res };
}
/** "Schon erledigt": ein Block, der noch offen ist oder läuft, wurde früher am Tag schon gemacht. */
export function canFinishEarly(b) {
  return Boolean(b) && !b.fixed && !b.window && b.dur > 0 && ['pending', 'running'].includes(b.status) && LATE_KINDS.includes(b.kind);
}
export const QUALITY = { 1: 'schwach', 2: 'ok', 3: 'gut' };
/** Trägt heute einen offenen Block als schon erledigt ein: mit echter Dauer und Güte (1 schwach, 2 ok, 3 gut), Ende ist jetzt. */
export function finishEarly(date, blockId, { minutes, quality = 2, pages = 0 } = {}) {
  if (date !== todayStr()) return { ok: false, msg: 'Das geht nur für heute.' };
  const b = planFor(date).blocks.find((x) => x.id === blockId);
  if (!canFinishEarly(b)) return { ok: false, msg: 'Das lässt sich nicht als erledigt eintragen.' };
  const m = Math.round(Number(minutes));
  if (!Number.isFinite(m) || m < 1 || m > 300) return { ok: false, msg: 'Die Dauer liegt zwischen 1 und 300 Minuten.' };
  const q = [1, 2, 3].includes(Number(quality)) ? Number(quality) : 2;
  const pg = b.kind === 'read' ? Math.max(0, Math.min(500, Math.round(Number(pages) || 0))) : 0;
  const start = Math.max(0, Math.round(nowMin()) - m);
  const res = finishBlock(date, b, { minutes: m, late: true, start, pages: pg });
  store.updateDay(date, (d) => {
    d.done[b.id] = { ...d.done[b.id], early: true, quality: q };
  });
  // Freies Lernen zählt zur Lernzeit (Schule, Hausaufgaben und Strafe buchen das in finishBlock selbst)
  if (b.kind === 'learn' && !b.school && !b.punish) addLearnSeconds(date, m * 60, { silent: false, future: false });
  return { ok: true, ...res };
}
// ---------- Zeiten korrigieren: zu spät gestartet oder abgehakt ----------
/** Blöcke, deren Zeiten man nachträglich ändern darf. Lernen und Hausaufgaben nicht: Ihre Zeit kommt aus der Lernsitzung. */
export const CORRECT_KINDS = ['sport', 'sd', 'read', 'project', 'comp', 'custom'];
export const BACKDATE_MAX = 180; // höchstens 3 Stunden zurück
export const canBackdate = (b) => Boolean(b) && !b.fixed && !b.window && CORRECT_KINDS.includes(b.kind) && ['pending', 'missed', 'running'].includes(b.status);
export const canCorrectDone = (b) => Boolean(b) && !b.fixed && !b.window && CORRECT_KINDS.includes(b.kind) && b.status === 'done';
const toMin = (t) => {
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + m;
};
/**
 * Beginn eines Blocks auf früher legen: "Ich habe schon vor 20 Minuten angefangen."
 * Startet den Block mit diesem Beginn, oder korrigiert den Beginn, wenn er schon läuft. Nur für heute.
 * Punkte, Serie und Tagesziele ändern sich dadurch nicht, nur die gemessene Zeit.
 */
export function backdateStart(date, id, { atTime, agoMin } = {}) {
  if (date !== todayStr()) return { ok: false, msg: 'Das geht nur für heute.' };
  const b = planFor(date).blocks.find((x) => x.id === id);
  if (!canBackdate(b)) return { ok: false, msg: 'Bei diesem Block lässt sich der Beginn nicht ändern.' };
  const nowM = nowMin();
  let startMin;
  if (atTime) {
    if (!TIME_OK.test(atTime)) return { ok: false, msg: 'Bitte eine Uhrzeit eintragen.' };
    startMin = toMin(atTime);
  } else startMin = Math.floor(nowM) - Math.round(Number(agoMin));
  if (!Number.isFinite(startMin)) return { ok: false, msg: 'Bitte eine Uhrzeit oder Minuten wählen.' };
  if (startMin > nowM + 0.5) return { ok: false, msg: 'Der Beginn liegt in der Zukunft.' };
  if (startMin < 0) return { ok: false, msg: 'Der Beginn muss heute liegen.' };
  if (nowM - startMin > BACKDATE_MAX) return { ok: false, msg: `Höchstens ${BACKDATE_MAX / 60} Stunden zurück.` };
  store.updateDay(date, (d) => {
    d.started = d.started || {};
    d.started[id] = { min: startMin, ts: nowTs() - Math.round((nowM - startMin) * 60000) };
  });
  return { ok: true, startMin };
}
/** Beginn und Dauer eines schon abgehakten Blocks ändern. Punkte, Serie und Tagesziele bleiben wie sie sind. */
export function correctDone(date, id, { start, min }) {
  const b = planFor(date).blocks.find((x) => x.id === id);
  const rec = store.getDay(date).done?.[id];
  if (!canCorrectDone(b) || !rec) return { ok: false, msg: 'Bei diesem Block lässt sich die Zeit nicht ändern.' };
  if (!TIME_OK.test(start || '')) return { ok: false, msg: 'Bitte eine Uhrzeit eintragen.' };
  const m = Math.round(Number(min));
  if (!Number.isFinite(m) || m < 5 || m > 300) return { ok: false, msg: 'Die Dauer liegt zwischen 5 und 300 Minuten.' };
  const s0 = toMin(start);
  const limit = date === todayStr() ? Math.ceil(nowMin()) : 24 * 60;
  if (s0 + m > limit) return { ok: false, msg: date === todayStr() ? 'Das Ende läge in der Zukunft.' : 'Das Ende läge nach Mitternacht.' };
  store.updateDay(date, (d) => {
    d.done[id] = { ...rec, start: s0, end: s0 + m, min: m, corrected: true };
  });
  return { ok: true };
}
export function skipBlock(date, id) {
  store.updateDay(date, (d) => {
    d.skipped = d.skipped || {};
    d.skipped[id] = true;
    if (d.started) delete d.started[id];
  });
}
export function undoBlock(date, id) {
  store.updateDay(date, (d) => {
    if (d.done) delete d.done[id];
    if (d.skipped) delete d.skipped[id];
    if (d.started) delete d.started[id];
  });
}
export function completeLunch(date = todayStr()) {
  const now = Math.round(nowMin());
  store.updateDay(date, (d) => {
    d.done = d.done || {};
    d.done.lunch = { start: now - 5, end: now, min: 5 };
  });
}

const POINTS_BY_KIND = { delay: 0, sport: disc.POINTS.sport, sd: disc.POINTS.sd, read: disc.POINTS.read, project: 15, free: 0, learn: 0, comp: 10 };

/** Block abhaken. info: { minutes, pages } */
export function finishBlock(date, block, info = {}) {
  const now = Math.round(nowMin());
  if (block.kind === 'read') ensureReadStart(date);
  const D0 = store.getDay(date);
  const startedAt = D0.started?.[block.id]?.min;
  let minutes = info.minutes ?? (startedAt != null ? Math.max(1, now - startedAt) : block.dur);
  if (block.kind !== 'free' && info.minutes == null) minutes = Math.max(5, Math.min(minutes, block.dur + 30));
  if (block.kind === 'free') minutes = Math.max(1, info.minutes ?? minutes);
  store.updateDay(date, (d) => {
    d.done = d.done || {};
    // Nachträglich eingetragen: es zählen die geplanten Zeiten des Blocks, nicht der Moment des Eintragens
    d.done[block.id] = info.late ? { start: info.start ?? block.start, end: (info.start ?? block.start) + minutes, min: minutes, late: true } : { start: startedAt ?? now - minutes, end: now, min: minutes };
    if (d.started) delete d.started[block.id];
    if (block.kind === 'free') {
      d.freeLog = d.freeLog || [];
      d.freeLog.push({ start: startedAt ?? now - minutes, end: now, min: minutes });
    }
    if (block.kind === 'read' && info.pages) d.pages = (d.pages || 0) + info.pages;
    if (block.kind === 'hw') {
      d.hwChunks = d.hwChunks || {};
      d.hwChunks[block.hwId] = (d.hwChunks[block.hwId] || 0) + 1;
    }
  });
  if (block.kind === 'hw') {
    // Hausaufgabe: Restzeit abziehen, Zeit zählt als Lernzeit (Streak) und als Zukunftswissen (Schule)
    const h = store.get('hw:' + block.hwId);
    if (h) {
      h.remaining = Math.max(0, (h.remaining || 0) - minutes);
      if (h.remaining <= 0) h.done = true;
      store.set('hw:' + block.hwId, h);
    }
    addLearnSeconds(date, minutes * 60, { silent: false, future: true });
  }
  if (block.punish) addLearnSeconds(date, minutes * 60, { silent: false }); // Strafe abarbeiten zählt als Lernzeit
  if (block.kind === 'learn' && block.school) addLearnSeconds(date, minutes * 60, { silent: false, future: true }); // Lernen für die Schule zählt wie Lernzeit
  if (block.carryId) store.updateMeta((m) => (m.carry = m.carry.filter((c) => c.id !== block.carryId)));
  if (block.kind === 'read' && info.pages) addPagesToBook(info.pages, date);
  let pts = POINTS_BY_KIND[block.kind] ?? disc.POINTS.task;
  if (block.kind === 'hw') pts = disc.POINTS.task + Math.floor(minutes / 30) * 10;
  if (block.kind === 'read') pts += Math.min(20, info.pages || 0);
  if (block.kind === 'learn' && !info.fromSession) pts = disc.POINTS.learnBase + Math.floor(minutes / 15) * disc.POINTS.learnPer15;
  if (block.punish || block.routine) pts = 0; // für die Strafe und für eigene Routinen gibt es keine Punkte
  if (pts) award(date, pts, block.title);
  const surprise = block.kind === 'free' || block.routine ? null : maybeSurprise(date, block.id);
  const bonus = checkAllGoals(date);
  emit('celebrate', { points: pts + (bonus || 0), title: block.title, surprise, bonus });
  return { points: pts, surprise };
}
function checkAllGoals(date) {
  const S = store.getSettings();
  if (!S.mechanics.goals) return 0;
  const D = store.getDay(date);
  if (D.bonusAll) return 0;
  const st = statsFor(date);
  if (st.allDone) {
    store.updateDay(date, (d) => (d.bonusAll = true));
    award(date, disc.POINTS.goalsAll, 'Alle Tagesziele');
    trackUsage('goals');
    return disc.POINTS.goalsAll;
  }
  return 0;
}

/**
 * "15 Minuten Freizeit": geht nur, solange danach alle Aufgaben des Tages noch in den Plan passen.
 * Jeder Druck schiebt alles Folgende um 15 Minuten nach hinten.
 */
export function requestFree(date = todayStr()) {
  const D = store.getDay(date);
  const before = planFor(date);
  const had = new Set(before.overflow.map((o) => o.id));
  const D2 = { ...D, freeSlots: (D.freeSlots || 0) + 1 };
  const after = planFor(date, { D: D2 });
  const newId = `free-${D2.freeSlots}`;
  const placed = after.blocks.find((b) => b.id === newId && b.dur > 0);
  const dropped = after.overflow.filter((o) => !had.has(o.id));
  if (!placed || dropped.length) {
    const names = dropped.map((o) => o.title).join(', ');
    return { ok: false, msg: placed ? `Nein. Mit weiteren 15 Minuten Freizeit würde heute nicht mehr in den Plan passen: ${names}. Erst die Aufgaben, dann Freizeit.` : 'Nein. Für heute ist keine Zeit mehr übrig. Der Abendcheck steht an.' };
  }
  store.updateDay(date, (d) => (d.freeSlots = D2.freeSlots));
  trackUsage('choice:free');
  return { ok: true, pushed: after.blocks.filter((b) => !b.fixed && b.status === 'pending' && b.id !== newId && b.start >= placed.end - 1).length };
}

export function chooseBock(date, kind, id = null) {
  store.updateDay(date, (d) => {
    d.choice = { kind, ts: nowTs() };
    if (id) d.choice.id = id;
  });
}
export function resetChoice(date) {
  store.updateDay(date, (d) => {
    delete d.choice;
  });
}

// ---------- Wasser ----------
export function addWater(date, ml) {
  const S = store.getSettings();
  let hit = false;
  store.updateDay(date, (d) => {
    const before = d.water || 0;
    d.water = Math.max(0, before + ml);
    if (before < S.waterGoal && d.water >= S.waterGoal && !d.waterAwarded) {
      d.waterAwarded = true;
      hit = true;
    }
    d.waterLog = d.waterLog || [];
    if (ml > 0) d.waterLog.push({ t: Math.round(nowMin()), ml });
  });
  ackReminders('water');
  if (hit) {
    award(date, disc.POINTS.water, 'Wasserziel');
    emit('celebrate', { points: disc.POINTS.water, title: 'Wasserziel geschafft', surprise: maybeSurprise(date, 'water') });
    checkAllGoals(date);
  }
}

// ---------- Verzögerung melden ----------
export const DELAY_OPTIONS = [10, 15, 20, 30, 45, 60];
/** Nils ist aufgehalten (zum Beispiel beim Essen). Der Rest des Tages rückt um die genannte Zeit nach hinten. */
export function addDelay(date, reason, min) {
  const r = String(reason || '').trim().slice(0, 60) || 'Aufgehalten';
  const m = Math.round(Number(min));
  if (!Number.isFinite(m) || m < 5 || m > 120) return { ok: false, msg: 'Sag, wie lange es dauert: 5 bis 120 Minuten.' };
  let added = null;
  store.updateDay(date, (d) => {
    d.delays = d.delays || [];
    if (d.delays.length >= 12) return;
    // Läuft schon eine Verzögerung, schließt die neue direkt daran an
    const open = d.delays.filter((x) => !x.ended).map((x) => x.at + x.min);
    const at = Math.max(Math.round(nowMin()), ...open);
    added = { id: uid(), reason: r, min: m, at };
    d.delays.push(added);
  });
  if (!added) return { ok: false, msg: 'Heute sind schon viele Verzögerungen eingetragen.' };
  return { ok: true, delay: added };
}
/** Fertig, bevor die Zeit um ist: Der Block endet jetzt und der Rest rückt wieder vor. */
export function endDelay(date, id) {
  store.updateDay(date, (d) => {
    const x = (d.delays || []).find((y) => y.id === id);
    if (!x) return;
    const used = Math.max(1, Math.round(nowMin()) - x.at);
    x.min = Math.min(x.min, used);
    x.ended = true;
  });
}
export function extendDelay(date, id, min) {
  store.updateDay(date, (d) => {
    const x = (d.delays || []).find((y) => y.id === id);
    if (x && !x.ended) x.min = Math.min(120, x.min + Math.max(5, Math.round(min)));
  });
}

// ---------- Plan selbst verändern ----------
const TIME_OK = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Welche Blöcke Nils im Plan selbst ändern darf. Unterricht, Wege und Abendcheck sind fest. */
export const EDITABLE_KINDS = ['learn', 'read', 'sport', 'sd', 'hw', 'project', 'comp', 'custom', 'free'];
export const canEditBlock = (b) => Boolean(b) && !b.punish && !b.fixed && !b.window && EDITABLE_KINDS.includes(b.kind) && (b.status === 'pending' || b.status === 'missed');

/** Titel, Beginn und Dauer eines Blocks für diesen Tag ändern. Leere Felder = automatisch bzw. Standard. */
export function editBlock(date, blockId, { title, start, dur }) {
  if (start && !TIME_OK.test(start)) return { ok: false, msg: 'Bitte eine Uhrzeit eintragen oder das Feld leer lassen.' };
  const d = dur === '' || dur == null ? null : Math.round(Number(dur));
  if (d != null && (!Number.isFinite(d) || d < 5 || d > 300)) return { ok: false, msg: 'Die Dauer liegt zwischen 5 und 300 Minuten.' };
  let t = String(title || '').trim().slice(0, 60);
  if (t && !blockId.startsWith('custom-')) {
    // Der Name steht im Dialog schon vorausgefüllt. Nur ein wirklich geänderter Name wird festgehalten, sonst bliebe er für immer stehen.
    const D0 = store.getDay(date);
    const edits = { ...(D0.edits || {}) };
    delete edits[blockId];
    const base = planFor(date, { D: { ...D0, edits } }).blocks.find((b) => b.id === blockId);
    if (base && base.title === t) t = '';
  }
  store.updateDay(date, (x) => {
    if (blockId.startsWith('custom-')) {
      const c = (x.custom || []).find((y) => `custom-${y.id}` === blockId);
      if (c) {
        if (t) c.title = t;
        c.start = start || '';
        if (d) c.dur = d;
      }
      return;
    }
    x.edits = x.edits || {};
    const e = {};
    if (t) e.title = t;
    if (start) e.start = start;
    if (d) e.dur = d;
    if (Object.keys(e).length) x.edits[blockId] = e;
    else delete x.edits[blockId];
  });
  return { ok: true };
}
export function resetBlockEdit(date, blockId) {
  store.updateDay(date, (x) => {
    if (x.edits) delete x.edits[blockId];
  });
}
const FREI_MAX = 62;
/** Urlaub oder schulfrei von–bis eintragen, nur ab heute. */
export function setFrei(art, von, bis) {
  if (!['urlaub', 'frei'].includes(art) || !/^\d{4}-\d{2}-\d{2}$/.test(von) || !/^\d{4}-\d{2}-\d{2}$/.test(bis)) return { ok: false, msg: 'Bitte beide Tage eintragen.' };
  if (von < todayStr()) return { ok: false, msg: 'Vergangene Tage lassen sich nicht mehr eintragen.' };
  if (bis < von) return { ok: false, msg: 'Der letzte Tag liegt vor dem ersten.' };
  if (diffDays(von, bis) >= FREI_MAX) return { ok: false, msg: `Höchstens ${FREI_MAX} Tage auf einmal.` };
  for (let d = von; d <= bis; d = addDays(d, 1)) store.updateDay(d, (x) => (x.frei = art));
  return { ok: true };
}
export function clearFrei(von, bis) {
  for (let d = von; d <= bis; d = addDays(d, 1)) store.updateDay(d, (x) => delete x.frei);
}
/** Eigenen Punkt für einen Tag anlegen (zum Beispiel "Zimmer aufräumen" oder "Friseur"). */
export function addCustom(date, { title, start, dur }) {
  const t = String(title || '').trim().slice(0, 60);
  if (!t) return { ok: false, msg: 'Wie heißt der Punkt?' };
  if (start && !TIME_OK.test(start)) return { ok: false, msg: 'Bitte eine Uhrzeit eintragen oder das Feld leer lassen.' };
  const d = Math.round(Number(dur) || 30);
  if (d < 5 || d > 300) return { ok: false, msg: 'Die Dauer liegt zwischen 5 und 300 Minuten.' };
  let id = null;
  store.updateDay(date, (x) => {
    x.custom = x.custom || [];
    if (x.custom.length >= 20) return;
    id = uid();
    x.custom.push({ id, title: t, start: start || '', dur: d });
  });
  return id ? { ok: true, id } : { ok: false, msg: 'Für diesen Tag gibt es schon viele eigene Punkte.' };
}
// ---------- Routinen: Seite „Routinen“, erscheinen im Plan ----------
export const ROUTINES_MAX = 30;
const DATE_OK = /^\d{4}-\d{2}-\d{2}$/;
function cleanRoutine(inp) {
  const title = String(inp.title || '').trim().slice(0, 60);
  if (!title) return { msg: 'Wie heißt die Routine?' };
  if (!TIME_OK.test(String(inp.start || ''))) return { msg: 'Bitte eine Uhrzeit eintragen.' };
  const dur = Math.round(Number(inp.dur) || 30);
  if (dur < 5 || dur > 300) return { msg: 'Die Dauer liegt zwischen 5 und 300 Minuten.' };
  const days = [...new Set((Array.isArray(inp.days) ? inp.days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  const date = String(inp.date || todayStr());
  if (!DATE_OK.test(date)) return { msg: 'Bitte ein Datum eintragen.' };
  const until = String(inp.until || '');
  if (until && !DATE_OK.test(until)) return { msg: 'Das Enddatum ist ungültig.' };
  if (until && until < date) return { msg: 'Das Ende liegt vor dem Beginn.' };
  return { r: { title, start: String(inp.start), dur, days, date, until: days.length ? until : '' } };
}
export const getRoutines = () => store.getSettings().routines || [];
export function addRoutine(inp) {
  const c = cleanRoutine(inp);
  if (!c.r) return { ok: false, msg: c.msg };
  if (getRoutines().length >= ROUTINES_MAX) return { ok: false, msg: 'Das sind schon viele Routinen. Lösche zuerst eine.' };
  const id = uid();
  store.updateSettings((s) => {
    s.routines = [...(s.routines || []), { id, ...c.r }];
  });
  return { ok: true, id };
}
export function updateRoutine(id, inp) {
  const c = cleanRoutine(inp);
  if (!c.r) return { ok: false, msg: c.msg };
  if (!getRoutines().some((r) => r.id === id)) return { ok: false, msg: 'Diese Routine gibt es nicht mehr.' };
  store.updateSettings((s) => {
    s.routines = (s.routines || []).map((r) => (r.id === id ? { id, ...c.r } : r));
  });
  return { ok: true };
}
export function removeRoutine(id) {
  store.updateSettings((s) => {
    s.routines = (s.routines || []).filter((r) => r.id !== id);
  });
}
/** Block für heute streichen (er wird nicht nachgeholt). Eigene Punkte werden ganz gelöscht. */
export function removeBlock(date, blockId) {
  if (blockId.startsWith('custom-')) {
    store.updateDay(date, (x) => {
      x.custom = (x.custom || []).filter((y) => `custom-${y.id}` !== blockId);
      if (x.done) delete x.done[blockId];
      if (x.started) delete x.started[blockId];
    });
    return;
  }
  const b = planFor(date).blocks.find((y) => y.id === blockId);
  if (b?.carryId) store.updateMeta((m) => (m.carry = m.carry.filter((c) => c.id !== b.carryId)));
  skipBlock(date, blockId);
}

// ---------- Nachholen: eine Liste, die du selbst verwaltest ----------
export const CARRY_KINDS = [['learn', 'Lernen'], ['read', 'Lesen'], ['sport', 'Sport'], ['sd', 'Selbstverteidigung'], ['custom', 'Sonstiges']];
export const carryList = () => [...(store.getMeta().carry || [])].sort((a, b) => (a.when || '9999').localeCompare(b.when || '9999') || (a.from || '').localeCompare(b.from || ''));
function checkCarry({ kind, title, min, when, whenTime }) {
  if (!CARRY_KINDS.some(([k]) => k === kind)) return { msg: 'Wähle, was es ist.' };
  const m = Math.round(Number(min));
  if (!Number.isFinite(m) || m < 5 || m > 240) return { msg: 'Die Dauer liegt zwischen 5 und 240 Minuten.' };
  if (when && !/^\d{4}-\d{2}-\d{2}$/.test(when)) return { msg: 'Bitte ein Datum wählen oder leer lassen.' };
  if (whenTime && !TIME_OK.test(whenTime)) return { msg: 'Bitte eine Uhrzeit eintragen oder das Feld leer lassen.' };
  if (whenTime && !when) return { msg: 'Für eine Uhrzeit brauche ich auch den Tag.' };
  return { ok: true, m, t: String(title || '').trim().slice(0, 60) };
}
/** Neuen Nachhol-Eintrag anlegen. when = Tag (YYYY-MM-DD), whenTime = Uhrzeit, beides freiwillig. */
export function addCarry(item) {
  const c = checkCarry(item);
  if (!c.ok) return { ok: false, msg: c.msg };
  const id = uid();
  store.updateMeta((m) => {
    m.carry = m.carry || [];
    m.carry.push({ id, kind: item.kind, title: c.t, min: c.m, from: item.from || todayStr(), when: item.when || '', whenTime: item.whenTime || '', manual: true });
  });
  return { ok: true, id };
}
export function updateCarry(id, patch) {
  const cur = (store.getMeta().carry || []).find((c) => c.id === id);
  if (!cur) return { ok: false, msg: 'Den Eintrag gibt es nicht mehr.' };
  const next = { ...cur, ...patch };
  const c = checkCarry(next);
  if (!c.ok) return { ok: false, msg: c.msg };
  store.updateMeta((m) => {
    const x = m.carry.find((y) => y.id === id);
    Object.assign(x, { kind: next.kind, title: c.t, min: c.m, when: next.when || '', whenTime: next.whenTime || '', manual: true });
  });
  return { ok: true };
}
export function removeCarry(id) {
  store.updateMeta((m) => (m.carry = (m.carry || []).filter((c) => c.id !== id)));
}
/** Ab sofort: der Eintrag kommt heute dran (ohne feste Uhrzeit, die App sucht den nächsten freien Platz). */
export function carryToday(id) {
  return updateCarry(id, { when: todayStr(), whenTime: '' });
}
/** Einen Block aus dem Plan auf später verschieben: er verschwindet heute und steht in der Nachhol-Liste. */
export function moveBlockToCarry(date, blockId, { when = '', whenTime = '' } = {}) {
  const b = planFor(date).blocks.find((x) => x.id === blockId);
  if (!b) return { ok: false, msg: 'Den Block gibt es nicht mehr.' };
  const kind = b.kind === 'hw' ? 'learn' : ['learn', 'read', 'sport', 'sd'].includes(b.kind) ? b.kind : 'custom';
  const title = b.kind === 'custom' || b.kind === 'hw' || b.kind === 'project' || b.kind === 'comp' ? b.title.replace(/^Nachholen: /, '') : b.sub && b.kind === 'learn' && b.school ? b.title.replace(/^Lernen: /, '') : '';
  const r = addCarry({ kind, title, min: b.dur, when, whenTime, from: date });
  if (!r.ok) return r;
  if (b.carryId) store.updateMeta((m) => (m.carry = m.carry.filter((c) => c.id !== b.carryId)));
  removeBlock(date, blockId);
  return { ok: true, id: r.id };
}

/** Aus der Wochenansicht: einen eigenen Punkt oder Nachhol-Eintrag auf einen anderen Tag legen ('' = ohne Tag). */
export function moveOwn(item, to) {
  if (to && to < todayStr()) return { ok: false, msg: 'In die Vergangenheit geht nicht.' };
  if (to === item.date) return { ok: true };
  if (item.type === 'carry') return updateCarry(item.id, { when: to, ...(to ? {} : { whenTime: '' }) });
  const c = (store.getDay(item.date).custom || []).find((x) => x.id === item.id);
  if (!c) return { ok: false, msg: 'Den Punkt gibt es nicht mehr.' };
  if (!to) {
    const r = addCarry({ kind: 'custom', title: c.title, min: Math.min(240, c.dur), from: item.date });
    if (!r.ok) return r;
  } else {
    if ((store.getDay(to).custom || []).length >= 20) return { ok: false, msg: 'Für diesen Tag gibt es schon viele eigene Punkte.' };
    store.updateDay(to, (d) => { d.custom = [...(d.custom || []), c]; });
  }
  removeBlock(item.date, `custom-${c.id}`);
  return { ok: true };
}

// ---------- Gute Taten ----------
/** Eine gute Tat eintragen (Haushalt, Zimmer aufräumen, jemandem helfen ...). Für die ersten drei pro Tag gibt es Punkte. */
export function addDeed(date, text) {
  const t = String(text || '').trim().slice(0, 80);
  if (!t) return { ok: false, msg: 'Schreib kurz auf, was du Gutes getan hast.' };
  let pts = 0;
  store.updateDay(date, (d) => {
    d.deeds = d.deeds || [];
    if (d.deeds.length >= 20) return;
    const paid = d.deeds.length < disc.POINTS.deedsPerDay;
    d.deeds.push({ id: uid(), text: t, at: Math.round(nowMin()), paid });
    if (paid) pts = disc.POINTS.deed;
  });
  if (pts) {
    award(date, pts, 'Gute Tat');
    emit('celebrate', { points: pts, title: `Gute Tat: ${t}` });
  }
  return { ok: true, points: pts };
}
export function removeDeed(date, id) {
  let refund = 0;
  let gained = 0;
  store.updateDay(date, (d) => {
    const i = (d.deeds || []).findIndex((x) => x.id === id);
    if (i < 0) return;
    if (d.deeds[i].paid) refund = disc.POINTS.deed;
    d.deeds.splice(i, 1);
    // Die Bezahlung rückt nach: die ersten drei der Liste sind bezahlt
    d.deeds.forEach((x, k) => {
      if (!x.paid && k < disc.POINTS.deedsPerDay) {
        x.paid = true;
        gained += disc.POINTS.deed;
      }
    });
  });
  if (gained - refund) award(date, gained - refund, 'Gute Taten angepasst');
}

// ---------- Ausfall ----------
export function setCancelled(date, periods) {
  store.updateDay(date, (d) => {
    d.cancelled = [...new Set(periods)].sort((a, b) => a - b);
    d.assign = {};
  });
}
export function assignWindow(date, key, kind) {
  store.updateDay(date, (d) => {
    d.assign = d.assign || {};
    d.assign[key] = kind;
  });
}

// ---------- Lernen ----------
export function addLearnSeconds(date, sec, { silent = true, future = true } = {}) {
  let event = null;
  const before = store.getDay(date).learnSec || 0;
  store.updateDay(
    date,
    (d) => {
      d.learnSec = (d.learnSec || 0) + sec;
      if (future) d.futureSec = (d.futureSec || 0) + sec;
    },
    { silent },
  );
  const after = before + sec;
  if (before < disc.STREAK_MIN * 60 && after >= disc.STREAK_MIN * 60 && !store.getDay(date).streakCounted) {
    const streak = streakNow();
    const pts = disc.POINTS.streakDay * Math.min(10, streak);
    store.updateDay(date, (d) => (d.streakCounted = true), { silent: true });
    award(date, disc.POINTS.learnBase + pts, 'Streak-Tag');
    event = { streak, points: disc.POINTS.learnBase + pts };
    emit('streak', event);
  }
  return event;
}

// ---------- Gestern nachtragen ----------
/** Nachtragen geht nur für den Vortag. */
export const canLateEdit = (date) => Boolean(date) && date === addDays(todayStr(), -1) && date >= (store.getMeta().startDate || '');
/**
 * Wurde der Vortag erst durch das Nachtragen gerettet (Lernzeit oder angenommene Begründung), nimmt die App die Folgen des
 * „verpassten Tages“ zurück: Meldung, Strafe am Folgetag und Wiedereinstieg. Die Serie rechnet sich aus den Tagen selbst neu.
 */
export function afterPastEdit(date) {
  const today = todayStr();
  if (date >= today) return false;
  const D = store.getDay(date);
  if (disc.dayStatus(D, date, today, store.getMeta()) === 'missed') return false;
  const m0 = store.getMeta();
  const hadAlert = m0.alerts.some((a) => a.type === 'missed' && a.date === date);
  const hadRec = m0.recovery?.missDate === date;
  const hadPun = Object.values(m0.comps || {}).some((c) => c?.punish && c.from === date);
  if (!hadAlert && !hadRec && !hadPun) return false;
  store.updateMeta((m) => {
    m.alerts = m.alerts.filter((a) => !(a.type === 'missed' && a.date === date));
    for (const k of Object.keys(m.comps || {})) if (m.comps[k]?.punish && m.comps[k].from === date) delete m.comps[k];
    if (m.recovery?.missDate === date && !m.recovery.done) m.recovery = null;
  });
  return true;
}
/** Block von gestern mit echter Zeit abhaken. Punkte gibt es wie sonst. */
export function finishPast(date, id, { start, min, pages = 0 }) {
  if (!canLateEdit(date)) return { ok: false, msg: 'Nachtragen geht nur für gestern.' };
  const b = planFor(date).blocks.find((x) => x.id === id);
  if (!b || !CORRECT_KINDS.includes(b.kind) || b.fixed || b.window || b.status === 'done') return { ok: false, msg: 'Diesen Block kannst du nicht nachtragen.' };
  if (!TIME_OK.test(start || '')) return { ok: false, msg: 'Bitte eine Uhrzeit eintragen.' };
  const m = Math.round(Number(min));
  if (!Number.isFinite(m) || m < 5 || m > 300) return { ok: false, msg: 'Die Dauer liegt zwischen 5 und 300 Minuten.' };
  const s0 = toMin(start);
  if (s0 + m > 24 * 60 + 360) return { ok: false, msg: 'Das Ende liegt zu spät.' };
  const pg = b.kind === 'read' ? Math.max(0, Math.min(500, Math.round(Number(pages) || 0))) : 0;
  const r = finishBlock(date, b, { minutes: m, late: true, start: s0, pages: pg });
  store.updateMeta((mm) => (mm.carry = mm.carry.filter((c) => !(c.from === date && c.kind === b.kind && !c.manual && !c.when))));
  afterPastEdit(date);
  return { ok: true, points: r.points };
}
/** Wassermenge eines Tages auf den echten Wert setzen (nur gestern oder heute). */
export function setWaterTotal(date, ml) {
  const v = Math.round(Number(ml));
  if (!Number.isFinite(v) || v < 0 || v > 10000) return { ok: false, msg: 'Die Menge liegt zwischen 0 und 10000 ml.' };
  const today = todayStr();
  if (date !== today && !canLateEdit(date)) return { ok: false, msg: 'Nur für heute und gestern.' };
  const S = store.getSettings();
  let hit = false;
  store.updateDay(date, (d) => {
    d.water = v;
    if (v >= S.waterGoal && !d.waterAwarded) {
      d.waterAwarded = true;
      hit = true;
    }
  });
  if (hit) {
    award(date, disc.POINTS.water, 'Wasserziel');
    checkAllGoals(date);
  }
  return { ok: true, goal: v >= S.waterGoal };
}

export const LEARN_FIX_DAYS = 7;
/** Eingetragene Lernzeit eines Tages auf den echten Wert setzen (z. B. wenn der Timer weiterlief). Punkte bleiben, wie sie sind. */
export function correctLearnTime(date, minutes) {
  const m = Math.round(Number(minutes));
  if (!Number.isFinite(m) || m < 0 || m > 600) return { ok: false, msg: 'Die Lernzeit liegt zwischen 0 und 600 Minuten.' };
  const today = todayStr();
  if (date > today || diffDays(date, today) > LEARN_FIX_DAYS) return { ok: false, msg: `Nur für heute und die letzten ${LEARN_FIX_DAYS} Tage.` };
  const D = store.getDay(date);
  const oldSec = D.learnSec || 0;
  const newSec = m * 60;
  if (newSec === oldSec) return { ok: true, from: oldSec / 60, to: m, changed: false };
  store.updateDay(date, (d) => {
    const fut = d.futureSec || 0;
    d.futureSec = oldSec > 0 ? Math.min(newSec, Math.round((fut * newSec) / oldSec)) : 0;
    d.learnSec = newSec;
    d.learnFix = { from: Math.round(oldSec / 60), to: m, t: Date.now() };
  });
  const gained = oldSec < disc.STREAK_MIN * 60 && newSec >= disc.STREAK_MIN * 60;
  if (gained && !store.getDay(date).streakCounted) {
    const streak = disc.computeStreak(store.allDays(), date, store.getMeta());
    store.updateDay(date, (d) => (d.streakCounted = true), { silent: true });
    award(date, disc.POINTS.learnBase + disc.POINTS.streakDay * Math.min(10, streak), 'Streak-Tag');
  }
  afterPastEdit(date);
  return { ok: true, from: oldSec / 60, to: m, changed: true, streakLost: oldSec >= disc.STREAK_MIN * 60 && newSec < disc.STREAK_MIN * 60, streakGained: oldSec < disc.STREAK_MIN * 60 && newSec >= disc.STREAK_MIN * 60 };
}

export function recordLesson(date) {
  store.updateDay(date, (d) => (d.lessons = (d.lessons || 0) + 1), { silent: true });
  const meta = store.getMeta();
  const rec = meta.recovery;
  if (rec && !rec.restored && date <= rec.until) {
    let finished = false;
    let target = Math.ceil(rec.prevStreak / 2);
    store.updateMeta((m) => {
      m.recovery.done += 1;
      if (m.recovery.done >= m.recovery.need) {
        m.recovery.restored = true;
        // Nach Abschluss steht die Kette bei der Hälfte des früheren Stands (aufgerundet), der heutige Lerntag ist mitgezählt.
        const days = store.allDays();
        let doneBefore = 0;
        for (let d = addDays(m.recovery.missDate, 1); d < date; d = addDays(d, 1)) if (disc.learnMinutes(days[d] || {}) >= disc.STREAK_MIN) doneBefore++;
        m.restores[m.recovery.missDate] = Math.max(0, target - doneBefore - 1);
        m.alerts.push({ id: uid(), type: 'restored', value: target, prev: m.recovery.prevStreak, seen: false });
        finished = true;
      }
    });
    award(date, disc.POINTS.recoveryLesson, 'Wiedereinstieg');
    return { recovery: true, finished, remaining: Math.max(0, rec.need - (rec.done + 1)), target };
  }
  return null;
}

/** Ergebnis einer Lernsitzung verbuchen. */
export function finishLearnSession(date, res) {
  // res: { topicId, packId, steps: [{kind, score, wrong:[ids], right:[ids]}], teachPassed, sec, blockId, mini }
  const topicId = res.topicId;
  const scored = res.steps.filter((s) => typeof s.score === 'number');
  const score = scored.length ? scored.reduce((a, s) => a + s.score, 0) / scored.length : 0.5;
  store.updateLearn((l) => {
    const p = learning.progressOf(l, topicId);
    if (scored.length) learning.applyScore(p, score);
    p.sessions += 1;
    if (p.lastRunDate !== date) {
      p.daysStudied += 1;
      p.runDays += 1;
      p.lastRunDate = date;
    }
    p.lastDate = date;
    p.firstDate = p.firstDate || date;
    if (res.packId && !p.seen.includes(res.packId)) p.seen.push(res.packId);
    if (res.teachPassed) p.teachPassed += 1;
    res.steps.forEach((s) => {
      (s.wrong || []).forEach((id) => !p.gaps.includes(id) && p.gaps.push(id));
      (s.right || []).forEach((id) => (p.gaps = p.gaps.filter((g) => g !== id)));
    });
    p.gaps = p.gaps.slice(-30);
    l.topics[topicId] = p;
    l.current = topicId;
  });
  store.updateDay(date, (d) => {
    d.sessions = d.sessions || [];
    d.sessions.push({ topicId, packId: res.packId, score: Math.round(score * 100), sec: Math.round(res.sec || 0), mini: Boolean(res.mini), ts: nowTs() });
  });
  const rec = recordLesson(date);
  const minutes = Math.max(1, Math.round((res.sec || 0) / 60));
  const pts = disc.POINTS.learnBase + Math.floor(minutes / 15) * disc.POINTS.learnPer15 + Math.round(score * 10);
  award(date, pts, 'Lernsitzung');
  if (res.blockId && !res.mini) {
    const plan = planFor(date);
    const b = plan.blocks.find((x) => x.id === res.blockId);
    if (b) finishBlock(date, b, { minutes, fromSession: true });
  } else {
    const surprise = maybeSurprise(date, 'sess' + store.getDay(date).sessions.length);
    emit('celebrate', { points: pts, title: res.mini ? 'Mini-Lektion' : 'Lektion geschafft', surprise });
  }
  checkAllGoals(date);
  return { score, points: pts, recovery: rec };
}

export function recordEveningQuiz(date, topicId, steps) {
  const wrong = steps.filter((s) => s.score < 1).map((s) => s.id);
  const right = steps.filter((s) => s.score >= 1).map((s) => s.id);
  const score = steps.length ? steps.reduce((a, s) => a + s.score, 0) / steps.length : 0;
  store.updateLearn((l) => {
    const p = learning.progressOf(l, topicId);
    if (steps.length) {
      p.k = Math.round(p.k + (score * 100 - p.k) * 0.25);
    }
    wrong.forEach((id) => !p.gaps.includes(id) && p.gaps.push(id));
    p.gaps = p.gaps.filter((g) => !right.includes(g)).slice(-30);
    l.topics[topicId] = p;
  });
  store.updateDay(date, (d) => (d.eveQuiz = { score: Math.round(score * 100), n: steps.length }));
  return score;
}

export function setTopicPaused(id, paused) {
  store.updateLearn((l) => {
    const p = learning.progressOf(l, id);
    p.paused = paused;
    l.topics[id] = p;
  });
}
export function forceTopic(date, id) {
  store.updateLearn((l) => {
    l.plan = l.plan || {};
    l.plan[date] = id;
    l.current = id;
    const p = learning.progressOf(l, id);
    l.topics[id] = p;
  });
}

// ---------- Hausaufgaben ----------
export function addHomework({ subject, title, due, effort }) {
  const id = uid();
  const min = Number(effort) || 60;
  store.set('hw:' + id, { id, subject, title: title || 'Hausaufgabe', due: due || '', effort: min, remaining: min, done: false, created: todayStr() });
  return id;
}
export function removeHomework(id) {
  store.remove('hw:' + id);
}

// ---------- Bücher ----------
export const DEFAULT_BOOKS = [{ title: 'Die 1 %-Methode', author: 'James Clear', pages: 0 }, { title: 'Think and Grow Rich', author: 'Napoleon Hill', pages: 0 }];
/** Legt die beiden aktuellen Bücher an, wenn noch kein Buch existiert. Seitenzahlen kann Nils später eintragen. */
export function ensureDefaultBooks() {
  const books = store.getBooks();
  let changed = false;
  for (const d of DEFAULT_BOOKS) {
    if (!books.find((b) => b.title === d.title)) {
      books.push({ id: uid(), title: d.title, author: d.author, pages: d.pages, page: 0, notes: [], quotes: [], finished: false, reading: true, added: todayStr() });
      changed = true;
    }
  }
  // Testbücher aus den Beispieldaten stehen nicht mehr als "aktuell"
  books.forEach((b) => {
    if (b.author === 'Testdaten' && b.reading !== false) {
      b.reading = false;
      changed = true;
    }
  });
  if (changed) store.setBooks(books);
}
export function addBook(b) {
  const books = store.getBooks();
  books.push({ id: uid(), title: b.title, author: b.author || '', pages: Number(b.pages) || 0, page: 0, notes: [], quotes: [], finished: false, reading: books.every((x) => x.finished || x.reading === false), added: todayStr() });
  store.setBooks(books);
}
export function updateBook(id, fn) {
  const books = store.getBooks();
  const b = books.find((x) => x.id === id);
  if (b) fn(b);
  store.setBooks(books);
}
function addPagesToBook(n, date = todayStr()) {
  const cur = currentBook(date);
  if (!cur) return;
  updateBook(cur.id, (b) => {
    b.page = Math.min(b.pages || 99999, (b.page || 0) + n);
    if (b.pages && b.page >= b.pages) {
      b.finished = true;
      b.reading = false;
    }
  });
}

// ---------- Begründung, Abendcheck ----------
export function submitExcuse(date, { cat, text }) {
  const days = store.allDays();
  const S = store.getSettings();
  const recent = disc.acceptedExcusesInWeek(days, date);
  const v = disc.validateExcuse({ cat, text }, recent, S.maxExcuses);
  store.updateDay(date, (d) => {
    d.excuse = { cat, text, accepted: v.ok, msg: v.msg || '', ts: nowTs() };
  });
  store.set('excuse:' + date, { cat, text, accepted: v.ok, ts: nowTs() });
  afterPastEdit(date);
  // Ein echter Grund: keine Strafe und auch kein Ausgleich. Die Serie bleibt (der Tag zählt als entschuldigt).
  return v;
}

export function saveEvening(date, data) {
  store.updateDay(date, (d) => {
    d.evening = { done: true, at: Math.round(nowMin()), rating: data.rating ?? null, words: data.words || '', prayer: Boolean(data.prayer) };
  });
  award(date, disc.POINTS.evening, 'Abendcheck');
  const tomorrow = addDays(date, 1);
  ensureTopicPlan(tomorrow);
  emit('celebrate', { points: disc.POINTS.evening, title: 'Abendcheck erledigt' });
}

// ---------- Tageswechsel ----------
function leftoversOf(date) {
  const S = store.getSettings();
  const D = store.getDay(date);
  const plan = buildDay({ date, S, TT: store.getTimetable(), D, now: 1440, carry: [], comp: store.getMeta().comps?.[date] || null, topic: topicFor(date), book: currentBook() });
  const out = {};
  const add = (kind, min) => {
    out[kind] = (out[kind] || 0) + min;
  };
  for (const o of plan.overflow) if (o.carryable && !o.carried) add(o.kind, o.min);
  for (const b of plan.blocks) if (b.window && b.status === 'missed' && ['learn', 'sd', 'read', 'sport'].includes(b.kind)) add(b.kind, b.dur);
  const cap = { learn: 45, sd: 15, read: 20, sport: 30 };
  return Object.entries(out).map(([kind, min]) => ({ kind, min: Math.min(cap[kind] || 30, Math.round(min)) }));
}
export function leftoverPreview(date) {
  return leftoversOf(date);
}

export function rollover() {
  const today = todayStr();
  const meta0 = store.getMeta();
  if (!meta0.startDate) {
    store.updateMeta((m) => {
      m.startDate = today;
      m.lastProcessed = addDays(today, -1);
    });
    return;
  }
  let last = meta0.lastProcessed || addDays(meta0.startDate, -1);
  if (last >= addDays(today, -1)) return;
  const days = store.allDays();
  for (let d = addDays(last, 1); d < today; d = addDays(d, 1)) {
    const m = store.getMeta();
    const D = days[d] || {};
    const st = disc.dayStatus(D, d, today, m);
    const left = d >= m.startDate && D.frei !== 'urlaub' ? leftoversOf(d) : [];
    store.updateMeta((mm) => {
      // liegen gebliebenes in die Warteschlange (ohne Doppelungen je Art)
      for (const l of left) {
        const ex = mm.carry.find((c) => c.kind === l.kind && !c.manual && !c.when);
        if (ex) ex.min = Math.min(60, Math.max(ex.min, l.min));
        else mm.carry.push({ id: uid(), kind: l.kind, min: l.min, from: d });
      }
      mm.carry = mm.carry.filter((c) => c.manual || diffDays(c.from, today) <= 6); // eigene Einträge bleiben, bis du sie löschst
      if (st === 'missed') {
        // Strafe: am nächsten Tag kommen 30 Minuten Extra-Lernen dazu (nur wenn dieser Tag noch bevorsteht oder heute ist)
        const nextDay = addDays(d, 1);
        if (nextDay >= today) mm.comps[nextDay] = { freeMinus: disc.PUNISH_MIN, extraPages: 0, punish: true, from: d };
        const prev = disc.computeStreak(days, d, mm); // d selbst zählt nicht (offen)
        const missCount = (days[addDays(d, -1)] && disc.dayStatus(days[addDays(d, -1)], addDays(d, -1), today, mm) === 'missed') ? 2 : 1;
        mm.recovery = { missDate: d, prevStreak: prev, need: 3, done: 0, until: today, restored: false };
        mm.alerts = mm.alerts.filter((a) => a.type !== 'missed' || a.seen);
        mm.alerts.push({ id: uid(), type: 'missed', date: d, prev, seen: false, consecutive: missCount > 1 });
      }
      mm.lastProcessed = d;
    });
  }
  store.updateMeta((m) => (m.lastProcessed = addDays(today, -1)));
  ensureTopicPlan(today);
}

export function markAlertSeen(id) {
  store.updateMeta((m) => {
    const a = m.alerts.find((x) => x.id === id);
    if (a) a.seen = true;
  });
}
/** Stand des Wiedereinstiegs für die Anzeige, oder null. */
export function recoveryInfo() {
  const r = store.getMeta().recovery;
  if (!r || r.restored || r.prevStreak < 1 || todayStr() > r.until) return null;
  return { remaining: Math.max(0, r.need - r.done), target: Math.ceil(r.prevStreak / 2), prev: r.prevStreak };
}
export const pendingAlerts = () => store.getMeta().alerts.filter((a) => !a.seen);

// ---------- Wochenherausforderung ----------
export function weekChallengeState(anyDate) {
  const dates = disc.weekDates(anyDate);
  const mon = dates[0];
  const ch = disc.challengeFor(mon, store.getSettings().weeklyPages);
  const today = todayStr();
  const stats = dates.filter((d) => d <= today).map((d) => statsFor(d));
  const value = ch.measure(stats);
  const meta = store.getMeta();
  return { ch, value, done: value >= ch.target, claimed: Boolean(meta.claimed[mon]), mon };
}
export function claimChallenge(mon) {
  const st = weekChallengeState(mon);
  if (!st.done || st.claimed) return false;
  store.updateMeta((m) => (m.claimed[mon] = true));
  award(todayStr(), disc.POINTS.weeklyChallenge, 'Wochenherausforderung');
  trackUsage('weekly');
  emit('celebrate', { points: disc.POINTS.weeklyChallenge, title: 'Wochenherausforderung geschafft' });
  return true;
}

// ---------- Erinnerungen (Ack) ----------
let ackFn = () => {};
export const setAckHandler = (fn) => (ackFn = fn);
export const ackReminders = (tag) => ackFn(tag);

// ---------- Demo-Daten ----------
export function loadDemoData() {
  const today = todayStr();
  store.resetAll();
  store.updateMeta((m) => {
    m.onboarded = true;
    m.startDate = addDays(today, -14);
    m.lastProcessed = addDays(today, -1);
  });
  const patterns = [1, 1, 1, 'x', 1, 1, 'e', 1, 1, 1, 1, 1, 1, 1]; // 14 Tage: 13.-ter Tag Ausfall, usw.
  for (let i = 14; i >= 1; i--) {
    const d = addDays(today, -i);
    const p = patterns[14 - i];
    store.updateDay(d, (D) => {
      D.wake = 7 * 60 + (i % 3) * 5;
      if (p === 1) {
        D.learnSec = (20 + ((i * 7) % 40)) * 60;
        D.futureSec = Math.min(D.learnSec, (10 + ((i * 3) % 20)) * 60);
        D.water = 2000 + ((i * 250) % 1250);
        D.done = {};
        D.pages = (i * 3) % 12;
        D.evening = { done: true, rating: 3 + (i % 3), words: i % 4 === 0 ? 'Heute war ein guter Tag.' : '' };
      } else if (p === 'e') {
        D.excuse = { cat: 'krank', text: 'Ich hatte Fieber und lag den ganzen Tag im Bett.', accepted: true };
        D.water = 1500;
      } else {
        D.water = 800;
      }
    });
  }
  // demo: Streak 5 nach 'x' vor 11 Tagen, Rest ergibt sich aus dem Verlauf
  store.updateMeta((m) => {
    m.points = 640;
  });
  ensureDefaultBooks();
  updateBook(store.getBooks()[0].id, (b) => {
    b.pages = 288;
    b.page = 87;
    b.quotes.push({ text: 'Du steigst nicht auf das Niveau deiner Ziele, du fällst auf das Niveau deiner Systeme.', page: 27 });
  });
  store.updateLearn((l) => {
    l.topics.finanzen = { ...learning.newProgress(), k: 62, sessions: 3, runDays: 3, daysStudied: 3, lastDate: addDays(today, -3), firstDate: addDays(today, -9), seen: ['finanzen-zinseszins'], gaps: ['finanzen-zinseszins|q|0'], lastRunDate: addDays(today, -3) };
    l.topics.programmieren = { ...learning.newProgress(), k: 78, sessions: 4, runDays: 4, daysStudied: 4, lastDate: addDays(today, -6), firstDate: addDays(today, -12), teachPassed: 1, seen: ['programmieren-basics'], lastRunDate: addDays(today, -6) };
    l.current = 'finanzen';
  });
  store.updateSettings((s) => (s.project = 'Euro Wellness: Produktliste anlegen'));
}

/** Einmalige Anpassungen alter Einstellungen. */
export function migrateSettings() {
  const S = store.getSettings();
  // Version 2 des Plans: drei Kernaufgaben. Die frühere Selbstverteidigung als täglicher Block wird ausgeschaltet.
  if (!S.planV || S.planV < 2) {
    store.updateSettings((s) => {
      if (s.sdMinutes === 15 || s.sdMinutes == null) s.sdMinutes = 0;
      s.planV = 2;
    });
  }
  // Version 3: Joggen bleibt wählbar, der Standard ist aber Gym. Einmalig: alle Joggen-Tage werden Gym.
  if (store.getSettings().planV < 3) {
    store.updateSettings((s) => {
      for (const k of Object.keys(s.sport || {})) if (s.sport[k]?.type === 'jog') s.sport[k] = { type: 'gym' };
      s.planV = 3;
    });
  }
  if (S.focusShortcut === 'Fokus Lernen') store.updateSettings((s) => (s.focusShortcut = 'Fokus Disziplin'));
}

export function startFresh() {
  store.resetAll({ keepSettings: true });
  ensureDefaultBooks();
  store.updateMeta((m) => {
    m.onboarded = true;
    m.startDate = todayStr();
    m.lastProcessed = addDays(todayStr(), -1);
  });
}

// ---------- Reste früherer Simulationen (vor Version 1.1 lief die Test-Uhr in den echten Daten) ----------
/**
 * Findet Spuren in der Zukunft: Tage, Begründungen, Hinweise, Wiedereinstieg, Punkte und den Verarbeitungsstand.
 * Liefert eine Beschreibung, ändert nichts.
 */
export function simLeftovers() {
  if (store.inSandbox()) return null;
  const today = todayStr();
  const m = store.getMeta();
  const days = store.keys('day:').map((k) => k.slice(4)).filter((d) => d > today).sort();
  const excuses = store.keys('excuse:').map((k) => k.slice(7)).filter((d) => d >= today);
  const alerts = (m.alerts || []).filter((a) => a.date && a.date >= today);
  const pts = (m.pointsLog || []).filter((p) => p.d > today);
  const lastAhead = m.lastProcessed && m.lastProcessed >= today;
  const rec = m.recovery && m.recovery.missDate >= today;
  const restores = Object.keys(m.restores || {}).filter((d) => d >= today);
  const n = days.length + excuses.length + alerts.length + pts.length + (lastAhead ? 1 : 0) + (rec ? 1 : 0) + restores.length;
  if (!n) return null;
  return { days, excuses, alerts: alerts.length, points: pts.reduce((a, p) => a + p.n, 0), lastAhead, rec, restores };
}

/** Entfernt die gefundenen Spuren. Nur nach ausdrücklicher Bestätigung aufrufen. */
export function cleanSimLeftovers() {
  const f = simLeftovers();
  if (!f) return null;
  const today = todayStr();
  for (const d of f.days) store.remove('day:' + d);
  for (const d of f.excuses) store.remove('excuse:' + d);
  store.updateMeta((m) => {
    m.alerts = (m.alerts || []).filter((a) => !(a.date && a.date >= today));
    const fut = (m.pointsLog || []).filter((p) => p.d > today);
    m.points = Math.max(0, (m.points || 0) - fut.reduce((a, p) => a + p.n, 0));
    m.pointsLog = (m.pointsLog || []).filter((p) => !(p.d > today));
    if (m.lastProcessed && m.lastProcessed >= today) m.lastProcessed = addDays(today, -1);
    if (m.recovery && m.recovery.missDate >= today) m.recovery = null;
    for (const d of f.restores) delete m.restores[d];
    m.carry = (m.carry || []).filter((c) => !(c.from && c.from >= today));
  });
  return f;
}
