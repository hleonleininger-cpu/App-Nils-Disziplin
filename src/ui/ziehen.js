// Woche zum Ziehen (auf der Seite „Plan“): eigene Punkte und die Nachhol-Liste auf einen anderen Tag legen.
// Ziehen am Griff mit Finger oder Maus. Jede Bewegung geht auch mit den Pfeil-Knöpfen.
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import { boardItems } from '../engine/woche.js';
import { todayStr } from '../lib/clock.js';
import { addDays, mondayOf, shortDate, WD_SHORT } from '../lib/dates.js';
import { esc, buzz } from '../lib/util.js';
import { toast } from './fx.js';
import { ACT, refresh } from './nav.js';
import { customDialog } from './aendern.js';

const eintraege = (date) => boardItems(date ? store.getDay(date) : {}, A.carryList(), date, todayStr());

const pfeil = (e, ziel, zeichen, name) => `<button class="btn sm ghost" data-act="wz-move" data-type="${e.type}" data-id="${esc(e.id)}" data-von="${e.date}" data-nach="${ziel}" aria-label="${esc(e.title)}: ${name}">${zeichen}</button>`;

const chip = (e) => `<div class="wz-item" data-type="${e.type}" data-id="${esc(e.id)}" data-von="${e.date}">
  <span class="wz-griff" aria-hidden="true">⠿</span><span class="wz-name">${esc(e.title)}<small>${e.min} Min</small></span>
  ${e.date ? `${e.date > todayStr() ? pfeil(e, addDays(e.date, -1), '‹', 'einen Tag früher') : ''}${pfeil(e, addDays(e.date, 1), '›', 'einen Tag später')}` : pfeil(e, todayStr(), 'Heute', 'auf heute legen')}</div>`;

export function wochenBrett(sel) {
  const today = todayStr();
  const tage = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(sel), i)).filter((d) => d >= today);
  if (!tage.length) return '';
  const reihe = (date, titel, plus) => `<div class="wz-tag ${date === today ? 'heute' : ''}" data-drop="${date}">
    <div class="row sp"><b>${titel}</b>${plus ? `<button class="btn sm ghost" data-act="wz-neu" data-d="${date}" aria-label="Eigener Punkt am ${titel}">+</button>` : ''}</div>
    ${eintraege(date).map(chip).join('')}</div>`;
  return `<div class="card wz"><div class="row sp"><b>Woche zum Ziehen</b><small>am Griff ⠿ ziehen</small></div>
    ${tage.map((d) => reihe(d, `${WD_SHORT[(new Date(`${d}T12:00`).getDay() + 6) % 7]} ${shortDate(d)}`, true)).join('')}
    ${reihe('', 'Ohne Tag', false)}</div>`;
}

function schiebe(el, nach) {
  const r = A.moveOwn({ type: el.type, id: el.id, date: el.von }, nach);
  if (!r.ok) toast(r.msg, { kind: 'warn' });
  // Die Karte bleibt an ihrer Stelle, auch wenn der Tagesplan darüber kürzer oder länger wird
  const oben = () => document.querySelector('.wz')?.getBoundingClientRect().top || 0;
  const vorher = oben();
  refresh();
  window.scrollBy(0, oben() - vorher);
}

export function an(root) {
  root.querySelectorAll('.wz-griff').forEach((griff) => {
    griff.onpointerdown = (e) => {
      const item = griff.closest('.wz-item');
      const x0 = e.clientX;
      const y0 = e.clientY + window.scrollY;
      let ziel = null;
      item.classList.add('ziehend');
      griff.setPointerCapture?.(e.pointerId);
      const markiere = (el) => {
        ziel?.classList.remove('drauf');
        ziel = el;
        ziel?.classList.add('drauf');
      };
      griff.onpointermove = (m) => {
        item.style.transform = `translate(${m.clientX - x0}px, ${m.clientY + window.scrollY - y0}px)`;
        if (m.clientY < 110) window.scrollBy(0, -14);
        else if (m.clientY > window.innerHeight - 120) window.scrollBy(0, 14);
        markiere(document.elementFromPoint(m.clientX, m.clientY)?.closest('[data-drop]') || null);
      };
      const ende = (abbruch) => {
        griff.onpointermove = griff.onpointerup = griff.onpointercancel = null;
        const nach = abbruch ? undefined : ziel?.dataset.drop;
        item.classList.remove('ziehend');
        item.style.transform = '';
        markiere(null);
        if (nach === undefined || nach === item.dataset.von) return;
        buzz(20);
        schiebe({ type: item.dataset.type, id: item.dataset.id, von: item.dataset.von }, nach);
      };
      griff.onpointerup = () => ende(false);
      griff.onpointercancel = () => ende(true);
    };
  });
}

ACT['wz-move'] = (el) => schiebe(el.dataset, el.dataset.nach);
ACT['wz-neu'] = (el) => customDialog(el.dataset.d);
