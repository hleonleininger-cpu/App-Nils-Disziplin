// Uhr mit Test-Offset, damit Nils (und ich) beliebige Tage und Uhrzeiten simulieren können.
import { ymd } from './dates.js';

const OFFSET = 'disziplin.clockOffset';
const SET_AT = 'disziplin.clockSetAt'; // echte Zeit, zu der die Test-Uhr gestellt wurde
const SANDBOX = 'disziplin.sandbox.v1';
const EXPIRED = 'disziplin.simExpired';
export const SIM_MAX_MS = 12 * 3600 * 1000; // länger als einen halben Tag bleibt die Test-Uhr nicht an

let offsetMs = 0;
try {
  offsetMs = Number(localStorage.getItem(OFFSET) || 0) || 0;
} catch {
  offsetMs = 0; // ohne Speicher gibt es keine Simulation
}

/**
 * Prüft beim Start auf Reste einer Simulation, bevor irgendetwas gelesen oder geschrieben wird:
 *  - ein winziger Versatz (unter einer Minute) ist keine Simulation, sondern ein Rest: weg damit
 *  - eine Test-Uhr, die länger als SIM_MAX_MS steht (oder keinen Stellzeitpunkt hat), wird ausgeschaltet.
 *    Sonst würde die App tagelang in der Kopie arbeiten, und alles, was du dort einträgst, wäre beim Zurücksetzen weg.
 * Die echten Daten (disziplin.v1) werden dabei nie angefasst. Gibt die Art des Rests zurück oder null.
 */
export function checkSimulationLeftovers({ keepForever = false } = {}) {
  if (!offsetMs) return null;
  let kind = null;
  if (Math.abs(offsetMs) <= 60000) kind = 'klein';
  else if (!keepForever) {
    let at = 0;
    try {
      at = Number(localStorage.getItem(SET_AT)) || 0;
    } catch {
      at = 0;
    }
    if (!at || Date.now() - at > SIM_MAX_MS) kind = 'alt';
  }
  if (!kind) return null;
  offsetMs = 0;
  try {
    localStorage.removeItem(OFFSET);
    localStorage.removeItem(SET_AT);
    localStorage.removeItem('disziplin.learnSpeed');
    localStorage.removeItem(SANDBOX);
    if (kind === 'alt') localStorage.setItem(EXPIRED, '1');
  } catch (e) {
    if (typeof localStorage !== 'undefined') console.warn('Simulationsrest konnte nicht entfernt werden', e);
  }
  return kind;
}
// Beim Laden dieses Moduls, also vor dem Store. Nur der Browser-Test stellt die Uhr von außen, ohne Zeitpunkt.
checkSimulationLeftovers({ keepForever: import.meta.env?.MODE === 'e2e' });
/** Einmalig nach dem Start: wurde die Test-Uhr eben automatisch ausgeschaltet? */
export function takeSimExpiredNotice() {
  try {
    if (localStorage.getItem(EXPIRED) !== '1') return false;
    localStorage.removeItem(EXPIRED);
    return true;
  } catch {
    return false;
  }
}

export function nowDate() {
  return new Date(Date.now() + offsetMs);
}
export function nowTs() {
  return Date.now() + offsetMs;
}
// Tagesende: Wer nach Mitternacht noch wach ist, bleibt im „alten“ Tag. 0 = der Tag endet um Mitternacht.
let dayEnd = 0;
export function setDayEnd(min) {
  const m = Math.round(Number(min));
  dayEnd = Number.isFinite(m) && m > 0 && m <= 360 ? m : 0;
}
export const getDayEnd = () => dayEnd;
const realMin = (d) => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
/** Liegt die Uhr zwischen Mitternacht und dem Tagesende? Dann gehört die Zeit noch zum Vortag. */
const inLateWindow = (d) => dayEnd > 0 && realMin(d) < dayEnd;
export function todayStr() {
  const d = nowDate();
  if (inLateWindow(d)) d.setDate(d.getDate() - 1);
  return ymd(d);
}
/** Minuten seit Mitternacht des Tages, in dem man gerade ist. Nach Mitternacht (im Zeitfenster) über 1440: 00:30 ist dann 1470. */
export function nowMin() {
  const d = nowDate();
  return realMin(d) + (inLateWindow(d) ? 1440 : 0);
}
export function getOffset() {
  return offsetMs;
}
export function setSimulated(dateStr, hhmm) {
  // dateStr = YYYY-MM-DD, hhmm = "HH:MM"
  const [y, m, d] = dateStr.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const target = new Date(y, m - 1, d, h, mi, 0).getTime();
  offsetMs = target - Date.now();
  try {
    localStorage.setItem(OFFSET, String(offsetMs));
    localStorage.setItem(SET_AT, String(Date.now()));
  } catch (e) {
    if (typeof localStorage !== 'undefined') console.warn('Test-Uhr konnte nicht gespeichert werden', e);
  }
}
/** Zurück zur echten Zeit. Die Sandbox mit allen simulierten Tagen wird verworfen. */
export function resetClock() {
  offsetMs = 0;
  try {
    localStorage.removeItem(OFFSET);
    localStorage.removeItem(SET_AT);
    localStorage.removeItem(SANDBOX);
    localStorage.removeItem('disziplin.learnSpeed');
  } catch (e) {
    if (typeof localStorage !== 'undefined') console.warn('Test-Uhr konnte nicht zurückgesetzt werden', e);
  }
}
// Test-Beschleuniger für die Lernzeit: wirkt nur während einer Simulation (also nur in der Sandbox),
// gilt nur auf diesem Gerät und wird nie synchronisiert.
export function getLearnSpeed() {
  if (!isSimulated()) return 1;
  try {
    return Number(localStorage.getItem('disziplin.learnSpeed')) || 1;
  } catch {
    return 1;
  }
}
export function setLearnSpeed(v) {
  try {
    if (Number(v) === 1) localStorage.removeItem('disziplin.learnSpeed');
    else localStorage.setItem('disziplin.learnSpeed', String(Number(v)));
  } catch (e) {
    if (typeof localStorage !== 'undefined') console.warn('Beschleuniger konnte nicht gespeichert werden', e);
  }
}
export function isSimulated() {
  return Math.abs(offsetMs) > 60000;
}
