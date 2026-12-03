// Lokaler Speicher mit Schlüssel/Wert-Struktur. Jeder Schlüssel hat einen Zeitstempel,
// damit die Cloud-Synchronisierung pro Schlüssel (z. B. pro Tag) zusammenführen kann.
import { DEFAULT_SETTINGS, DEFAULT_META, DEFAULT_LEARN } from './defaults.js';
import { DEFAULT_TIMETABLE } from '../data/timetable.js';
import { clone } from '../lib/util.js';
import { reportError } from '../lib/errlog.js';

import { isSimulated } from '../lib/clock.js';

// Echte Daten liegen unter disziplin.v1. Während einer Simulation (Test-Uhr) arbeitet die App in einer
// getrennten Kopie (Sandbox), damit simulierte Tage nie in die echten Daten oder in die Cloud gelangen.
export const REAL_KEY = 'disziplin.v1';
export const SANDBOX_KEY = 'disziplin.sandbox.v1';
const LS = isSimulated() ? SANDBOX_KEY : REAL_KEY;
export const inSandbox = () => LS === SANDBOX_KEY;
let data = {}; // key -> { v, u }
let dirty = new Set();
let lastPull = 0;
const subs = new Set();
let saveTimer = null;
let saveFailed = false;

function readStored() {
  const j = JSON.parse(localStorage.getItem(LS) || 'null');
  return j ? { data: j.data || {}, dirty: new Set(j.dirty || []), lastPull: j.lastPull || 0 } : null;
}
function load() {
  if (typeof localStorage === 'undefined') return; // z. B. in Tests ohne Browser
  try {
    if (LS === SANDBOX_KEY && localStorage.getItem(SANDBOX_KEY) == null) {
      // Sandbox beginnt als Kopie der echten Daten, ohne ungesyncte Markierungen
      const real = JSON.parse(localStorage.getItem(REAL_KEY) || 'null');
      localStorage.setItem(SANDBOX_KEY, JSON.stringify({ data: real?.data || {}, dirty: [], lastPull: real?.lastPull || 0 }));
    }
    const j = readStored();
    if (j) {
      data = j.data;
      dirty = j.dirty;
      lastPull = j.lastPull;
    }
  } catch (e) {
    reportError('Gespeicherte Daten konnten nicht gelesen werden', e);
  }
}

/**
 * Führt einen fremden Stand (anderer Tab) mit dem eigenen zusammen, pro Schlüssel nach Zeitstempel.
 * Gewinnt der fremde Eintrag, übernehmen wir auch dessen "ungesynct"-Markierung.
 * Rückgabe: Liste der Schlüssel, die sich bei uns geändert haben.
 */
export function mergeStored(other) {
  const changed = [];
  if (!other) return changed;
  for (const [k, e] of Object.entries(other.data)) {
    const cur = data[k];
    if (!cur || (e && e.u > cur.u)) {
      data[k] = e;
      if (other.dirty.has(k)) dirty.add(k);
      else dirty.delete(k);
      changed.push(k);
    }
  }
  lastPull = Math.max(lastPull, other.lastPull || 0);
  return changed;
}

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 150);
}

/** Schreibt den Stand, vorher wird mit dem aktuellen Speicher zusammengeführt (nie blind überschreiben). */
export function flush() {
  clearTimeout(saveTimer);
  if (typeof localStorage === 'undefined') return;
  let changed = [];
  try {
    changed = mergeStored(readStored());
  } catch (e) {
    reportError('Gespeicherte Daten konnten nicht gelesen werden', e);
  }
  try {
    localStorage.setItem(LS, JSON.stringify({ data, dirty: [...dirty], lastPull }));
    saveFailed = false;
  } catch (e) {
    saveFailed = true;
    reportError('Speichern fehlgeschlagen', e, { visible: true });
  }
  if (changed.length) notify('*');
}
load();
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush);
  // Ein anderer Tab hat gespeichert: dessen neuere Einträge übernehmen.
  window.addEventListener('storage', (ev) => {
    if (ev.key !== LS || !ev.newValue) return;
    try {
      const j = JSON.parse(ev.newValue);
      const changed = mergeStored({ data: j.data || {}, dirty: new Set(j.dirty || []), lastPull: j.lastPull || 0 });
      if (changed.length) notify('*');
    } catch (e) {
      reportError('Stand aus anderem Tab nicht lesbar', e);
    }
  });
}
// Abweichung der Geräteuhr zur Serverzeit (ms). Wird beim Sync bestimmt und auf neue Zeitstempel angewendet,
// damit eine falsch gehende Uhr keine neueren Daten überschreibt.
const SKEW = 'disziplin.skew';
let skew = 0;
try {
  skew = Number(localStorage.getItem(SKEW)) || 0;
} catch {
  skew = 0;
}
export const getSkew = () => skew;
export function setSkew(ms) {
  skew = Math.abs(ms) < 2000 ? 0 : Math.round(ms); // kleine Abweichungen sind Messrauschen
  if (typeof localStorage === 'undefined') return;
  try {
    if (skew) localStorage.setItem(SKEW, String(skew));
    else localStorage.removeItem(SKEW);
  } catch (e) {
    reportError('Uhr-Abweichung konnte nicht gespeichert werden', e);
  }
}
export const stampNow = () => Date.now() + skew;

export const lastSaveFailed = () => saveFailed;

export function onChange(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}
function notify(key) {
  subs.forEach((f) => {
    try {
      f(key);
    } catch (e) {
      console.error(e);
    }
  });
}

export function get(key, def = null) {
  const e = data[key];
  if (!e || e.v === undefined || e.v === null) return def === null ? null : clone(def);
  return clone(e.v);
}
export function has(key) {
  return !!data[key] && data[key].v != null;
}
export function set(key, v, opts = {}) {
  data[key] = { v: clone(v), u: opts.u ?? stampNow() };
  if (!opts.fromRemote) dirty.add(key);
  persist();
  if (!opts.silent) notify(key);
}
export function remove(key) {
  data[key] = { v: null, u: stampNow() };
  dirty.add(key);
  persist();
  notify(key);
}
export function keys(prefix = '') {
  return Object.keys(data).filter((k) => k.startsWith(prefix) && data[k].v != null);
}
export function stamp(key) {
  return data[key]?.u || 0;
}

// --- Sync-Schnittstelle ---
export function dirtyKeys() {
  return [...dirty];
}
export function rawEntry(key) {
  return data[key];
}
export function markClean(key, u) {
  if (!data[key] || data[key].u <= u) dirty.delete(key);
  persist();
}
export function applyRemote(key, v, u) {
  const cur = data[key];
  if (cur && cur.u >= u) return false;
  data[key] = { v, u };
  dirty.delete(key);
  persist();
  return true;
}
export function getLastPull() {
  return lastPull;
}
export function setLastPull(t) {
  lastPull = t;
  persist();
}
export function notifyAll() {
  notify('*');
}

// --- Typisierte Helfer ---
function merge(base, over) {
  if (over == null || typeof over !== 'object' || Array.isArray(over)) return over ?? base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const k of Object.keys(over)) {
    out[k] =
      base && typeof base[k] === 'object' && !Array.isArray(base[k]) && typeof over[k] === 'object' && over[k] !== null && !Array.isArray(over[k])
        ? merge(base[k], over[k])
        : over[k];
  }
  return out;
}
export const getSettings = () => merge(clone(DEFAULT_SETTINGS), get('settings', {}));
export const setSettings = (s) => set('settings', s);
export function updateSettings(fn) {
  const s = getSettings();
  fn(s);
  setSettings(s);
  return s;
}
export const getMeta = () => ({ ...clone(DEFAULT_META), ...get('meta', {}) });
export function updateMeta(fn) {
  const m = getMeta();
  fn(m);
  set('meta', m);
  return m;
}
export const getLearn = () => ({ ...clone(DEFAULT_LEARN), ...get('learn', {}) });
export function updateLearn(fn) {
  const l = getLearn();
  fn(l);
  set('learn', l);
  return l;
}
export const getTimetable = () => get('timetable', DEFAULT_TIMETABLE);
export const getDay = (date) => get('day:' + date, {});
export function updateDay(date, fn, opts) {
  const d = getDay(date);
  fn(d);
  set('day:' + date, d, opts);
  return d;
}
export function allDays() {
  const out = {};
  for (const k of keys('day:')) out[k.slice(4)] = data[k].v;
  return out;
}
export const getBooks = () => get('books', []);
export function allHomework() {
  return keys('hw:').map((k) => data[k].v);
}
export const setBooks = (b) => set('books', b);
export const getCustomTopics = () => get('topics', []);
export const getPack = (id) => get('pack:' + id, null);
export function allPacks() {
  return keys('pack:').map((k) => data[k].v);
}

export function exportAll() {
  const out = {};
  for (const k of Object.keys(data)) if (data[k].v != null) out[k] = data[k].v;
  return { app: 'nils-disziplin', version: 1, exportedAt: new Date().toISOString(), data: out };
}
export function importAll(obj) {
  if (!obj || obj.app !== 'nils-disziplin' || !obj.data) throw new Error('Keine gültige Sicherung.');
  for (const [k, v] of Object.entries(obj.data)) set(k, v, { silent: true });
  notifyAll();
}
/**
 * Stellt einen früheren Gesamtstand her: Was in der Sicherung steht, wird übernommen, was es dort nicht gab, wird entfernt.
 * Alles bekommt neue Zeitstempel, damit die Wiederherstellung auch beim Sync gegen neuere Stände anderer Geräte gewinnt.
 */
export function restoreAll(obj) {
  if (!obj || obj.app !== 'nils-disziplin' || !obj.data) throw new Error('Keine gültige Sicherung.');
  for (const k of Object.keys(data)) if (data[k].v != null && !(k in obj.data)) remove(k);
  for (const [k, v] of Object.entries(obj.data)) set(k, v, { silent: true });
  flush();
  notifyAll();
}
export function resetAll({ keepSettings = false } = {}) {
  const keep = keepSettings ? { settings: data['settings'], timetable: data['timetable'] } : {};
  const old = Object.keys(data);
  data = {};
  dirty = new Set();
  for (const k of old) {
    // Tombstones, damit der Reset auch in die Cloud geht
    data[k] = { v: null, u: Date.now() };
    dirty.add(k);
  }
  for (const [k, e] of Object.entries(keep)) if (e) data[k] = e;
  persist();
  notifyAll();
}
