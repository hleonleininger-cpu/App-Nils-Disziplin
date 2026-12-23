import { FOKUSBAR, istBedienbar, tabZiel } from '../lib/fokus.js';
import { play } from '../lib/sound.js';
import { esc } from '../lib/util.js';
import { icon } from './icons.js';
import { on } from '../core/events.js';
import * as store from '../core/store.js';

export function toast(msg, { kind = 'info', ms = 3200, actions = [], title = '' } = {}) {
  let host = document.getElementById('toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toasts';
    document.body.appendChild(host);
  }
  // Gleiche Meldung nur einmal zeigen: läuft sie schon, wird nur ihre Anzeigezeit verlängert.
  const sig = `${kind}|${title}|${msg}`;
  const same = [...host.children].find((x) => x.dataset.sig === sig);
  if (same) {
    if (ms) {
      clearTimeout(same._t);
      same._t = setTimeout(() => same.remove(), ms);
    }
    return same;
  }
  const t = document.createElement('div');
  t.dataset.sig = sig;
  t.className = 'toast ' + kind;
  t.innerHTML = `${title ? `<div class="tmsg" style="font-weight:800">${esc(title)}</div>` : ''}<div class="tmsg" ${title ? 'style="font-weight:600;color:var(--sub)"' : ''}>${esc(msg)}</div>${actions.length ? `<div class="tacts">${actions.map((a, i) => `<button data-i="${i}">${esc(a.label)}</button>`).join('')}</div>` : ''}`;
  t.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (b) actions[Number(b.dataset.i)]?.run?.();
    t.remove();
  });
  host.appendChild(t);
  if (ms) t._t = setTimeout(() => t.remove(), ms);
  return t;
}

let celebrateOpen = false;
export function celebrate({ points = 0, title = 'Erledigt', surprise = null, bonus = 0 } = {}) {
  const S = store.getSettings();
  play(surprise ? 'win' : 'ding');
  if (celebrateOpen) return;
  celebrateOpen = true;
  const el = document.createElement('div');
  el.className = 'celebrate';
  el.innerHTML = `<div class="splitter" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="--a:${(i * 137.5) % 360}deg;--w:${130 + ((i * 53) % 190)}px;--d:${(i % 5) * 0.03}s"></i>`).join('')}</div><div class="cbox"><div class="tick">${icon('check', 30)}</div>
    <div class="ctitle">Erledigt.</div><div class="muted" style="margin-top:2px">${esc(title)}</div>
    ${S.mechanics.points && points ? `<div class="cpoints">+${points} <small>Punkte${bonus ? ` (davon ${bonus} Tagesziel-Bonus)` : ''}</small></div>` : ''}
    ${surprise ? `<div class="csurprise">${esc(surprise.text)}</div>` : ''}
    <div class="ctap">Tippen zum Weitermachen</div></div>`;
  const close = () => {
    el.classList.add('out');
    setTimeout(() => {
      el.remove();
      celebrateOpen = false;
    }, 160);
  };
  el.addEventListener('click', close);
  document.body.appendChild(el);
  setTimeout(close, surprise ? 4200 : 1800);
}

export function initFx() {
  on('celebrate', celebrate);
  on('streak', (e) => toast(`Streak gesichert: ${e.streak} ${e.streak === 1 ? 'Tag' : 'Tage'}`, { kind: 'good' }));
}

// ---------- Modals ----------
export function modal(html, { onMount, dismissable = true, cls = '' } = {}) {
  const el = document.createElement('div');
  el.className = 'modal-bg';
  el.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  const before = document.activeElement;
  const oberster = () => el === [...document.querySelectorAll('.modal-bg:not(.out)')].pop(); // nur der oberste Dialog reagiert
  const onKey = (e) => {
    if (!oberster()) return;
    if (e.key === 'Escape' && dismissable) close();
    else if (e.key === 'Tab') {
      const box = el.querySelector('.modal');
      const liste = [...box.querySelectorAll(FOKUSBAR)].filter((n) => istBedienbar(n, n.getClientRects().length > 0));
      const ziel = tabZiel(liste, document.activeElement, e.shiftKey, box);
      if (ziel) {
        e.preventDefault();
        ziel.focus({ preventScroll: true });
      }
    }
  };
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    el.classList.add('out');
    setTimeout(() => el.remove(), 160);
    if (before && before.isConnected && typeof before.focus === 'function') before.focus({ preventScroll: true });
  };
  document.addEventListener('keydown', onKey);
  if (dismissable) el.addEventListener('click', (e) => e.target === el && close());
  el.addEventListener('click', (e) => e.target.closest('[data-close]') && close());
  document.body.appendChild(el);
  const box = el.querySelector('.modal');
  box.setAttribute('tabindex', '-1');
  onMount?.(box, close);
  // Fokus in den Dialog (auf den Rahmen, damit auf dem Handy keine Tastatur aufgeht), falls onMount ihn nicht selbst gesetzt hat
  if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
  return { el, close };
}
