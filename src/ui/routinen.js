// Seite „Routinen“: eigene, wiederkehrende Punkte mit Uhrzeit, Datum und Wochentagen. Sie erscheinen im Plan.
import * as A from '../core/actions.js';
import { routinesOn } from '../engine/plan.js';
import { todayStr } from '../lib/clock.js';
import { WD_SHORT, niceDate } from '../lib/dates.js';
import { esc } from '../lib/util.js';
import { pageHead, kpis } from './components.js';
import { icon } from './icons.js';
import { ACT, refresh } from './nav.js';
import { toast } from './fx.js';

let editing = null;

const daysText = (r) => (r.days?.length === 7 ? 'jeden Tag' : r.days?.length ? r.days.map((d) => WD_SHORT[d]).join(', ') : `einmalig am ${niceDate(r.date)}`);
const rangeText = (r) => (r.days?.length ? `ab ${niceDate(r.date)}${r.until ? `, bis ${niceDate(r.until)}` : ''}` : '');

export default {
  route: 'routinen',
  live: false,
  render() {
    const list = A.getRoutines();
    const cur = editing ? list.find((r) => r.id === editing) : null;
    if (editing && !cur) editing = null;
    const f = cur || { title: '', start: '', dur: 30, days: [], date: todayStr(), until: '' };
    const todays = new Set(routinesOn(list, todayStr()).map((r) => r.id));
    return `${pageHead('Routinen', 'Eigene Punkte, die sich wiederholen. Sie stehen dann im Plan.', '#/settings')}
    ${kpis([
      { label: 'Routinen', value: list.length, sub: 'angelegt' },
      { label: 'Heute', value: todays.size, sub: 'stehen im Plan' },
    ])}
    <div class="card"><h2>${cur ? 'Routine ändern' : 'Neue Routine'}</h2>
      <label for="ro-t">Was?</label><input type="text" id="ro-t" maxlength="60" placeholder="Zum Beispiel Dehnen, Zimmer aufräumen" value="${esc(f.title)}">
      <label for="ro-s">Uhrzeit</label><input type="time" id="ro-s" value="${esc(f.start)}">
      <label for="ro-d">Dauer (Min)</label><input type="number" id="ro-d" min="5" max="300" inputmode="numeric" value="${f.dur}">
      <label>An welchen Wochentagen?</label>
      <div class="pill-row" id="ro-days">${WD_SHORT.map((d, i) => `<span class="pill ${f.days.includes(i) ? 'on' : ''}" data-act="r-day" data-i="${i}" role="button" tabindex="0">${d}</span>`).join('')}</div>
      <small class="muted" id="ro-hint">${f.days.length ? '' : 'Keine Tage gewählt: Die Routine gilt nur an dem Datum unten.'}</small>
      <label for="ro-dt" id="ro-dl">${f.days.length ? 'Ab wann?' : 'An welchem Datum?'}</label><input type="date" id="ro-dt" value="${esc(f.date)}">
      <label for="ro-u">Bis wann (freiwillig)</label><input type="date" id="ro-u" value="${esc(f.until)}">
      <div class="btns"><button class="btn primary" data-act="r-save">${cur ? 'Speichern' : 'Hinzufügen'}</button>${cur ? '<button class="btn" data-act="r-cancel">Abbrechen</button>' : ''}</div></div>
    <div class="card"><h2>Deine Routinen</h2>
      ${list.length ? list.map((r) => `<div class="list-item" style="align-items:flex-start">${icon('repeat', 18)}<div class="grow"><b>${esc(r.title)}</b>${todays.has(r.id) ? ' <small>(heute)</small>' : ''}<br><small class="muted">${esc(r.start)} Uhr, ${r.dur} Min, ${esc(daysText(r))}${rangeText(r) ? ', ' + esc(rangeText(r)) : ''}</small></div><button class="btn sm" data-act="r-edit" data-id="${esc(r.id)}">Ändern</button><button class="btn sm" data-act="r-del" data-id="${esc(r.id)}" aria-label="Löschen">${icon('x', 14)}</button></div>`).join('') : '<p class="muted">Noch keine Routine. Lege oben die erste an.</p>'}</div>
    <p class="muted">Eine Routine steht im Plan zur eingetragenen Uhrzeit. Ohne Wochentage gilt sie nur an dem einen Datum. Einen einzelnen Tag lässt du im Plan über „Streichen“ aus. Für Routinen gibt es keine Punkte, und sie ändern nichts an Serie und Tageszielen.</p>`;
  },
};

ACT['r-day'] = (el) => {
  el.classList.toggle('on');
  const n = document.querySelectorAll('#ro-days .pill.on').length;
  const h = document.getElementById('ro-hint');
  const l = document.getElementById('ro-dl');
  if (h) h.textContent = n ? '' : 'Keine Tage gewählt: Die Routine gilt nur an dem Datum unten.';
  if (l) l.textContent = n ? 'Ab wann?' : 'An welchem Datum?';
};
ACT['r-save'] = () => {
  const v = (id) => document.getElementById(id)?.value ?? '';
  const inp = {
    title: v('ro-t'),
    start: v('ro-s'),
    dur: v('ro-d'),
    days: [...document.querySelectorAll('#ro-days .pill.on')].map((p) => Number(p.dataset.i)),
    date: v('ro-dt'),
    until: v('ro-u'),
  };
  const r = editing ? A.updateRoutine(editing, inp) : A.addRoutine(inp);
  if (!r.ok) return toast(r.msg, { kind: 'warn' });
  editing = null;
  toast('Routine gespeichert. Sie steht jetzt im Plan.', { kind: 'good' });
  refresh();
};
ACT['r-edit'] = (el) => {
  editing = el.dataset.id;
  refresh();
  window.scrollTo({ top: 0 });
};
ACT['r-cancel'] = () => {
  editing = null;
  refresh();
};
ACT['r-del'] = (el) => {
  const r = A.getRoutines().find((x) => x.id === el.dataset.id);
  if (!r || !confirm(`Routine „${r.title}“ löschen? Sie verschwindet aus dem Plan, auch an künftigen Tagen.`)) return;
  A.removeRoutine(r.id);
  if (editing === r.id) editing = null;
  refresh();
};
