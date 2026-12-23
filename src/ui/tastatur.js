// Tastaturbedienung und Beschriftung, einmal für die ganze App:
// 1. Alles mit data-act, das kein echter Button oder Link ist (Pillen, Tage, Kacheln), bekommt role="button"
//    und tabindex="0"; Enter und Leertaste lösen den Klick aus.
// 2. Jedes Formularfeld bekommt einen Namen für Screenreader: aus dem Label davor, der Zeile (Einstellungen),
//    dem Platzhalter oder dem Titel.
const NATIV = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY', 'LABEL']);
const FELD = 'input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea';

const txt = (n) => (n?.textContent || '').replace(/\s+/g, ' ').trim();

export function bedienbar(root = document) {
  root.querySelectorAll('[data-act]').forEach((el) => {
    if (NATIV.has(el.tagName)) return;
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
  });
}

function hatName(el) {
  if ((el.getAttribute('aria-label') || '').trim()) return true;
  const by = el.getAttribute('aria-labelledby');
  if (by && by.split(/\s+/).some((id) => txt(document.getElementById(id)))) return true;
  return [...(el.labels || [])].some((l) => {
    const k = l.cloneNode(true);
    k.querySelectorAll('input,select,textarea').forEach((x) => x.remove());
    return txt(k);
  });
}

// sucht die Beschriftung vor dem Feld: Label in Geschwistern davor, dann eine Ebene höher, dann die Zeile einer Einstellung
function suche(el) {
  let n = el;
  for (let up = 0; up < 3 && n && n !== document.body; up++, n = n.parentElement) {
    let s = n.previousElementSibling;
    for (let i = 0; i < 3 && s; i++, s = s.previousElementSibling) {
      if (s.tagName === 'LABEL' && !s.querySelector('input,select,textarea') && txt(s)) return { text: txt(s), label: s };
      if (s.tagName === 'H2' || s.tagName === 'H3') break;
    }
    const zeile = n.parentElement?.classList?.contains('list-item') ? n.parentElement : null;
    if (zeile) {
      const b = zeile.querySelector('.grow b');
      if (txt(b)) return { text: txt(b) };
    }
    if (n.classList?.contains('list-item')) {
      const b = n.querySelector('.grow b');
      if (txt(b)) return { text: txt(b) };
    }
  }
  return null;
}

let idZaehler = 0;
export function beschriften(root = document) {
  root.querySelectorAll(FELD).forEach((el) => {
    if (hatName(el)) return;
    const f = suche(el);
    if (f?.label && !f.label.htmlFor && el.type !== 'checkbox' && el.type !== 'radio') {
      if (!el.id) el.id = `feld-${++idZaehler}`;
      f.label.htmlFor = el.id;
      if (hatName(el)) return;
    }
    const name = f?.text || el.getAttribute('placeholder') || el.getAttribute('title') || '';
    if (name) el.setAttribute('aria-label', name);
  });
}

// Felder ohne Namen, für den Test: Liste mit einer kurzen Beschreibung
export function ohneName(root = document) {
  return [...root.querySelectorAll(FELD)]
    .filter((el) => !el.closest('[hidden]') && el.getClientRects().length > 0 && !hatName(el))
    .map((el) => `${el.tagName.toLowerCase()}#${el.id || ''}[${el.getAttribute('data-path') || el.getAttribute('data-chg') || el.type || ''}]`);
}

export function startTastatur() {
  if (import.meta.env?.MODE === 'e2e') window.__ohneName = ohneName; // nur für den Browsertest
  if (startTastatur.laeuft) return;
  startTastatur.laeuft = true;
  const lauf = () => {
    bedienbar();
    beschriften();
  };
  let plan = 0;
  new MutationObserver(() => {
    if (plan) return;
    plan = requestAnimationFrame(() => {
      plan = 0;
      lauf();
    });
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target;
    if (!(t instanceof Element) || NATIV.has(t.tagName) || t.getAttribute('role') !== 'button' || !t.hasAttribute('data-act')) return;
    e.preventDefault();
    t.click();
  });
  lauf();
}
