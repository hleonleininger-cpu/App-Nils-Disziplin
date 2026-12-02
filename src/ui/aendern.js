// Den Plan selbst verändern: Block ändern, auf später verschieben, streichen, eigenen Punkt anlegen.
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import { todayStr } from '../lib/clock.js';
import { addDays, niceDate } from '../lib/dates.js';
import { esc } from '../lib/util.js';
import { ACT, go } from './nav.js';
import { modal, toast } from './fx.js';
import { icon } from './icons.js';
import { pickSport } from './tag.js';

const refresh = () => document.dispatchEvent(new Event('app-refresh'));
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Kleiner Stift-Knopf an veränderbaren Blöcken. */
export const editButton = (b, date) => (A.canEditBlock(b) ? `<button class="btn sm ghost edit-b" data-act="a-edit" data-id="${esc(b.id)}" data-d="${date}" aria-label="Ändern: ${esc(b.title)}">${icon('pencil', 14)}</button>` : '');

export function editDialog(date, b) {
  if (b.kind === 'sport') return pickSport(date, refresh);
  const custom = b.id.startsWith('custom-');
  modal(`<h2>${esc(b.title)}</h2><p class="muted">Gilt für ${esc(niceDate(date))}. Lass Beginn leer, dann plant die App die Zeit selbst.</p>
    <label class="f" for="ed-t">Name</label><input type="text" id="ed-t" maxlength="60" value="${esc(b.title)}">
    <label class="f" for="ed-s">Beginn (freiwillig)</label><input type="time" id="ed-s" value="${b.scheduled ? hhmm(b.start) : ''}">
    <label class="f" for="ed-d">Dauer (Min)</label><input type="number" id="ed-d" min="5" max="300" inputmode="numeric" value="${b.dur}">
    <div class="chips-row" style="margin-top:6px">${[15, 20, 30, 45, 60, 90].map((m) => `<button class="chip btn-chip" data-m="${m}">${m}</button>`).join('')}</div>
    <div class="btns"><button class="btn primary" id="ed-ok">Speichern</button><button class="btn" data-close>Abbrechen</button></div>
    <div class="btns"><button class="btn" id="ed-later">Auf später verschieben</button>${custom ? '' : '<button class="btn ghost" id="ed-reset">Zurück zum Vorschlag</button>'}<button class="btn danger" id="ed-del">${custom ? 'Löschen' : 'Für heute streichen'}</button></div>`, {
    onMount: (el, close) => {
      el.querySelectorAll('[data-m]').forEach((c) => c.addEventListener('click', () => (el.querySelector('#ed-d').value = c.dataset.m)));
      el.querySelector('#ed-ok').addEventListener('click', () => {
        const r = A.editBlock(date, b.id, { title: el.querySelector('#ed-t').value, start: el.querySelector('#ed-s').value, dur: el.querySelector('#ed-d').value });
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        refresh();
      });
      el.querySelector('#ed-reset')?.addEventListener('click', () => {
        A.resetBlockEdit(date, b.id);
        close();
        refresh();
      });
      el.querySelector('#ed-del').addEventListener('click', () => {
        A.removeBlock(date, b.id);
        close();
        toast(custom ? 'Gelöscht.' : 'Für heute gestrichen. Es wird nicht nachgeholt.', { kind: 'info', actions: custom ? [] : [{ label: 'Doch auf später', run: () => { A.undoBlock(date, b.id); laterDialog(date, b); } }] });
        refresh();
      });
      el.querySelector('#ed-later').addEventListener('click', () => {
        close();
        laterDialog(date, b);
      });
    },
  });
}

/** Wann willst du es nachholen? Tag und Uhrzeit sind freiwillig. */
export function laterDialog(date, b) {
  const tomorrow = addDays(todayStr(), 1);
  modal(`<h2>Auf später verschieben</h2><p>${esc(b.title)} (${b.dur} Min) verschwindet aus ${esc(niceDate(date))} und steht in deiner Nachhol-Liste.</p>
    <label class="f" for="lt-d">Wann willst du es nachholen? (freiwillig)</label><input type="date" id="lt-d" min="${todayStr()}" value="${tomorrow}">
    <label class="f" for="lt-t">Uhrzeit (freiwillig)</label><input type="time" id="lt-t">
    <small class="muted">Ohne Tag erscheint es automatisch an den nächsten Tagen, sobald Platz ist.</small>
    <div class="btns"><button class="btn primary" id="lt-ok">Verschieben</button><button class="btn" id="lt-free">Ohne festen Tag</button><button class="btn ghost" data-close>Abbrechen</button></div>`, {
    onMount: (el, close) => {
      const go2 = (when, time) => {
        const r = A.moveBlockToCarry(date, b.id, { when, whenTime: time });
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        toast(when ? `In der Nachhol-Liste für ${niceDate(when)}${time ? `, ${time}` : ''}.` : 'In der Nachhol-Liste.', { kind: 'good', actions: [{ label: 'Zur Liste', run: () => go('#/nachholen') }] });
        refresh();
      };
      el.querySelector('#lt-ok').addEventListener('click', () => go2(el.querySelector('#lt-d').value, el.querySelector('#lt-t').value));
      el.querySelector('#lt-free').addEventListener('click', () => go2('', ''));
    },
  });
}

/** Eigener Punkt für einen Tag. */
export function customDialog(date) {
  modal(`<h2>Eigener Punkt</h2><p class="muted">Für ${esc(niceDate(date))}, zum Beispiel Zimmer aufräumen, Friseur, Einkaufen.</p>
    <label class="f" for="cu-t">Was?</label><input type="text" id="cu-t" maxlength="60">
    <label class="f" for="cu-s">Beginn (freiwillig)</label><input type="time" id="cu-s">
    <label class="f" for="cu-d">Dauer (Min)</label><input type="number" id="cu-d" min="5" max="300" inputmode="numeric" value="30">
    <div class="btns"><button class="btn primary" id="cu-ok">Hinzufügen</button><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (el, close) => el.querySelector('#cu-ok').addEventListener('click', () => {
      const r = A.addCustom(date, { title: el.querySelector('#cu-t').value, start: el.querySelector('#cu-s').value, dur: el.querySelector('#cu-d').value });
      if (!r.ok) return toast(r.msg, { kind: 'warn' });
      close();
      refresh();
    }),
  });
}

ACT['a-edit'] = (el) => {
  const date = el.dataset.d || todayStr();
  const b = A.planFor(date).blocks.find((x) => x.id === el.dataset.id);
  if (b) editDialog(date, b);
};
ACT['a-custom'] = (el) => customDialog(el.dataset.d || todayStr());
