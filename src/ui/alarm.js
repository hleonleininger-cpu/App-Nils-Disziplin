// Große Erinnerung: füllt den Bildschirm, wenn etwas dran ist. Nichts geht unter.
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import { dueAlarms } from '../engine/checklist.js';
import { todayStr, nowMin } from '../lib/clock.js';
import { fmt } from '../lib/dates.js';
import { play } from '../lib/sound.js';
import { esc, buzz } from '../lib/util.js';
import { reportError } from '../lib/errlog.js';
import { icon } from './icons.js';
import { go } from './nav.js';
import { editDialog } from './aendern.js';

const SHOWN = 'disziplin.alarmShown';
let open = false;
const snooze = {}; // Schlüssel -> Minute

function shownSet(date) {
  try {
    const j = JSON.parse(localStorage.getItem(SHOWN) || '{}');
    return new Set(j.date === date ? j.keys : []);
  } catch {
    return new Set();
  }
}
function markShown(date, key) {
  const s = shownSet(date);
  s.add(key);
  try {
    localStorage.setItem(SHOWN, JSON.stringify({ date, keys: [...s] }));
  } catch (e) {
    reportError('Erinnerungsstand konnte nicht gespeichert werden', e);
  }
}

const TEXT = {
  soon: (a) => ({ cap: 'Gleich geht es los', title: a.block.title, sub: `Weg beginnt um ${fmt(a.at)}. Mach dich fertig.`, go: 'Verstanden', color: '#F0524F' }),
  start: (a) => ({ cap: 'Jetzt dran', title: a.block.title, sub: `${fmt(a.block.start)}–${fmt(a.block.end)}${a.block.sub ? ' · ' + a.block.sub : ''}`, go: 'Los, jetzt starten', color: a.block.color || '#FF6B2C' }),
  evening: () => ({ cap: 'Zeit für den Abend', title: 'Abendcheck', sub: 'Rückblick, Seiten, Abfrage. Danach Handy aus.', go: 'Abendcheck starten', color: '#8E7CF0' }),
};

export function checkAlarms() {
  if (open || document.visibilityState !== 'visible') return;
  if (store.inSandbox() && !(import.meta.env.MODE === 'e2e' && localStorage.getItem('e2e.alarms') === '1')) return; // Testmodus: keine echten Erinnerungen
  if (document.querySelector('.modal-bg, .focus, .celebrate')) return; // nichts überdecken, was gerade läuft
  const route = location.hash.replace(/^#\/?/, '').split('?')[0];
  if (route === 'session' || route === 'abend') return;
  const date = todayStr();
  const list = dueAlarms(A.planFor(date), nowMin(), shownSet(date), snooze);
  if (list.length) show(list[0], date);
}

function show(a, date) {
  open = true;
  const t = TEXT[a.type](a);
  const el = document.createElement('div');
  el.className = 'alarm';
  el.setAttribute('role', 'alertdialog');
  el.setAttribute('aria-modal', 'true');
  el.style.setProperty('--c', t.color);
  const canLater = a.type !== 'soon';
  el.innerHTML = `<div class="alarm-in"><div class="al-ic">${icon(a.block.icon || 'bolt', 56)}</div><div class="al-cap">${esc(t.cap)}</div><h1>${esc(t.title)}</h1><p>${esc(t.sub)}</p>
    <button class="btn big al-go" id="al-go">${esc(t.go)}</button>
    ${canLater ? `<div class="two"><button class="btn" id="al-later">In ${a.type === 'evening' ? 15 : 10} Min nochmal</button>${a.type === 'start' ? '<button class="btn" id="al-edit">Ändern</button>' : ''}</div>` : ''}</div>`;
  document.body.appendChild(el);
  document.body.style.overflow = 'hidden';
  const S = store.getSettings();
  if (S.sound) play('warn');
  buzz([300, 120, 300, 120, 500]);
  const close = () => {
    el.remove();
    document.body.style.overflow = '';
    open = false;
    document.dispatchEvent(new Event('app-refresh'));
  };
  el.querySelector('#al-go').addEventListener('click', () => {
    markShown(date, a.key);
    close();
    if (a.type === 'start') A.startBlock(date, a.block.id);
    if (a.type === 'evening') go('#/abend');
    else go('#/heute');
  });
  el.querySelector('#al-later')?.addEventListener('click', () => {
    snooze[a.key] = nowMin() + (a.type === 'evening' ? 15 : 10);
    close();
  });
  el.querySelector('#al-edit')?.addEventListener('click', () => {
    markShown(date, a.key);
    close();
    const b = A.planFor(date).blocks.find((x) => x.id === a.block.id);
    if (b) editDialog(date, b);
  });
}
