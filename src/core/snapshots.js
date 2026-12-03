// Tägliche lokale Sicherungen. Sie liegen in IndexedDB, also getrennt vom Hauptspeicher (localStorage, disziplin.v1):
// Ein voller oder beschädigter Hauptspeicher nimmt die Sicherungen nicht mit, und sie belegen dessen knappe Grenze nicht.
// Es bleiben die letzten 7 Tage. Vor jeder Wiederherstellung und vor jeder großen Löschaktion entsteht zusätzlich
// ein eigener Stand ("vor-aktion"), der nicht rotiert wird. So gibt es immer einen Rückweg.
import * as store from './store.js';
import { ymd } from '../lib/dates.js';
import { reportError } from '../lib/errlog.js';

export const KEEP = 7;
export const BEFORE_ID = 'vor-aktion';
const DB = 'disziplin-sicherung';
const ST = 'staende';
const LAST = 'disziplin.snapAt'; // nur Anzeige: wann zuletzt erfolgreich gesichert wurde

function idbAdapter() {
  const open = () =>
    new Promise((res, rej) => {
      if (typeof indexedDB === 'undefined') return rej(new Error('IndexedDB nicht verfügbar'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error || new Error('IndexedDB konnte nicht geöffnet werden'));
    });
  const run = async (mode, fn) => {
    const db = await open();
    try {
      return await new Promise((res, rej) => {
        const tx = db.transaction(ST, mode);
        const out = fn(tx.objectStore(ST));
        tx.oncomplete = () => res(out.result);
        tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error || new Error('Abgebrochen'));
      });
    } finally {
      db.close();
    }
  };
  return {
    all: () => run('readonly', (s) => s.getAll()),
    get: (id) => run('readonly', (s) => s.get(id)),
    put: (rec) => run('readwrite', (s) => s.put(rec)),
    del: (id) => run('readwrite', (s) => s.delete(id)),
  };
}
let adapter = null;
export const useAdapter = (a) => {
  adapter = a;
  doneDay = '';
};
const ad = () => adapter || (adapter = idbAdapter());

const realDay = () => ymd(new Date()); // bewusst die echte Uhr, nicht die Test-Uhr

function build(id, label) {
  const exp = store.exportAll();
  const keys = Object.keys(exp.data);
  return {
    id,
    label,
    at: Date.now(),
    keys: keys.length,
    days: keys.filter((k) => k.startsWith('day:')).length,
    json: JSON.stringify(exp), // gleich hier erzeugt: spätere Änderungen am Speicher verändern diesen Stand nicht mehr
  };
}
const meta = ({ json, ...m }) => m;

/** Sichert den heutigen Stand (einmal pro Tag). force: ersetzt den heutigen Stand. */
export async function snapshotNow({ force = false } = {}) {
  if (store.inSandbox()) return null; // simulierte Tage gehören nicht in die Sicherung
  const rec = build(realDay(), 'Tagessicherung');
  if (rec.keys === 0) return null; // nie einen leeren Stand als Sicherung ablegen
  if (!force && (await ad().get(rec.id))) return meta(rec);
  await ad().put(rec);
  const days = (await ad().all()).map((r) => r.id).filter((id) => /^\d{4}-\d{2}-\d{2}$/.test(id)).sort().reverse();
  for (const id of days.slice(KEEP)) await ad().del(id);
  try {
    localStorage.setItem(LAST, String(rec.at));
  } catch (e) {
    reportError('Zeitpunkt der Sicherung nicht speicherbar', e);
  }
  return meta(rec);
}

let doneDay = '';
/** Aus dem Start und dem 20-Sekunden-Takt aufrufen: sichert höchstens einmal pro Tag, meldet Fehler ins Protokoll. */
export async function ensureDailySnapshot() {
  if (store.inSandbox() || doneDay === realDay()) return;
  doneDay = realDay();
  try {
    await snapshotNow();
  } catch (e) {
    doneDay = ''; // beim nächsten Takt noch einmal versuchen
    reportError('Tägliche Sicherung fehlgeschlagen', e, { visible: false });
  }
}

/** Haltepunkt vor einer riskanten Aktion (Wiederherstellen, Sauber neu starten, Testdaten, Sicherung laden). */
export function snapshotBeforeAction(label) {
  if (store.inSandbox()) return Promise.resolve(null);
  const rec = build(BEFORE_ID, label);
  if (rec.keys === 0) return Promise.resolve(null);
  return ad().put(rec).then(() => meta(rec)).catch((e) => {
    reportError('Haltepunkt vor der Aktion nicht gespeichert', e, { visible: true });
    return null;
  });
}

export async function listSnapshots() {
  const rows = await ad().all();
  return rows.map(meta).sort((a, b) => (a.id === BEFORE_ID ? -1 : b.id === BEFORE_ID ? 1 : b.id.localeCompare(a.id)));
}
export const lastSnapshotAt = () => {
  try {
    return Number(localStorage.getItem(LAST)) || 0;
  } catch {
    return 0;
  }
};

/** Stellt einen Stand wieder her. Der aktuelle Stand wird vorher als "vor-aktion" abgelegt. */
export async function restoreSnapshot(id) {
  const rec = await ad().get(id);
  if (!rec) throw new Error('Diese Sicherung gibt es nicht mehr.');
  const obj = JSON.parse(rec.json);
  if (obj?.app !== 'nils-disziplin' || !obj.data) throw new Error('Diese Sicherung ist beschädigt.');
  if (id !== BEFORE_ID) await snapshotBeforeAction(`Stand vor der Wiederherstellung von ${id}`);
  store.restoreAll(obj);
  return meta(rec);
}
