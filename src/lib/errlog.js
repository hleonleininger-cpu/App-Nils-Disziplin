// Lokales Fehlerprotokoll. Bleibt auf diesem Gerät (nicht in der Cloud), einsehbar unter Mehr > Fehlerprotokoll.
const KEY = 'disziplin.errors';
const MAX = 100;
let mem = [];
try {
  mem = JSON.parse(localStorage.getItem(KEY) || '[]');
  if (!Array.isArray(mem)) mem = [];
} catch {
  mem = []; // Protokoll unlesbar: neu beginnen, das Protokoll selbst ist nicht kritisch
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(mem.slice(-MAX)));
  } catch {
    // Wenn nicht einmal das Protokoll gespeichert werden kann, bleibt es im Arbeitsspeicher.
  }
}

/**
 * Fehler festhalten. visible: zusätzlich eine sichtbare Meldung auslösen (die Oberfläche hört auf "app-error").
 */
export function reportError(msg, err, { visible = false } = {}) {
  const detail = err ? (err.stack || err.message || String(err)).slice(0, 1500) : '';
  const last = mem[mem.length - 1];
  if (last && last.msg === msg && last.detail === detail && Date.now() - last.at < 5000) last.n = (last.n || 1) + 1;
  else mem.push({ at: Date.now(), msg, detail });
  if (mem.length > MAX) mem = mem.slice(-MAX);
  save();
  console.warn(msg, err || '');
  if (visible && typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('app-error', { detail: { msg } }));
}

export const errorLog = () => [...mem];
export function clearErrorLog() {
  mem = [];
  save();
}
export function errorLogText() {
  return mem.map((e) => `${new Date(e.at).toLocaleString('de-DE')}${e.n ? ` (${e.n}x)` : ''}: ${e.msg}${e.detail ? `\n  ${e.detail.replace(/\n/g, '\n  ')}` : ''}`).join('\n');
}

let installed = false;
export function installGlobalHandlers() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (ev) => reportError('Unerwarteter Fehler: ' + (ev.message || 'unbekannt'), ev.error || `${ev.filename}:${ev.lineno}`));
  window.addEventListener('unhandledrejection', (ev) => reportError('Unbehandelter Fehler in einem Hintergrundvorgang', ev.reason));
}
