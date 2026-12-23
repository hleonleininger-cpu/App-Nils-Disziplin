// Gestern nachtragen: Lernzeit, Wasser, Aufgaben mit echter Uhrzeit und der Abendcheck für den Vortag.
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import * as disc from '../engine/discipline.js';
import { todayStr } from '../lib/clock.js';
import { addDays, niceDate, fmt } from '../lib/dates.js';
import { esc } from '../lib/util.js';
import { pageHead, kpis } from './components.js';
import { ACT } from './nav.js';
import { modal, toast } from './fx.js';
import { icon } from './icons.js';

const refresh = () => document.dispatchEvent(new Event('app-refresh'));
const yesterday = () => addDays(todayStr(), -1);
const lit = (ml) => (ml / 1000).toFixed(2).replace('.', ',');

export default {
  route: 'gestern',
  live: false,
  render() {
    const y = yesterday();
    if (!A.canLateEdit(y)) return `${pageHead('Gestern nachtragen', '', '#/heute')}<div class="empty">Für gestern gibt es nichts nachzutragen. Die App läuft erst seit heute.</div>`;
    const D = store.getDay(y);
    const S = store.getSettings();
    const st = disc.dayStatus(D, y, todayStr(), store.getMeta());
    const stTxt = { done: 'Der Tag zählt für die Serie.', excused: 'Der Tag zählt als entschuldigt.', missed: 'Der Tag zählt gerade als verpasst. Mit 5 Minuten Lernzeit oder einer angenommenen Begründung holst du ihn zurück.' }[st] || '';
    const plan = A.planFor(y);
    const open = plan.blocks.filter((b) => A.CORRECT_KINDS.includes(b.kind) && !b.fixed && !b.window && b.dur > 0 && b.status !== 'done');
    const done = plan.blocks.filter((b) => A.canCorrectDone(b));
    const learnMin = Math.round(disc.learnMinutes(D));
    const water = D.water || 0;
    const row = (b, btn) => `<div class="list-item"><div class="grow" style="min-width:0"><b style="overflow-wrap:anywhere">${esc(b.title)}</b><small class="muted" style="display:block">${b.status === 'done' ? `${fmt(b.start)} bis ${fmt(b.end ?? b.start + b.dur)} · ${b.dur} Min` : `geplant ${fmt(b.start)} · ${b.dur} Min`}</small></div>${btn}</div>`;
    return `${pageHead('Gestern nachtragen', niceDate(y), '#/heute')}
    ${kpis([
      { label: 'Lernzeit', value: learnMin, sub: 'Minuten gestern' },
      { label: 'Wasser', value: (water / 1000).toFixed(1).replace('.', ','), sub: 'Liter' },
      { label: 'Offen', value: open.length, sub: 'Aufgaben' },
    ])}
    <div class="card tight"><small class="muted">Hier trägst du nach, was gestern passiert ist, vor allem wenn du nach Mitternacht noch weitergemacht hast. Punkte gibt es wie sonst. ${stTxt}</small></div>
    <div class="card"><div class="row sp"><div><h2>Lernzeit</h2><small class="muted">${learnMin} Min eingetragen</small></div><button class="btn" data-act="a-learnfix" data-d="${y}">Ändern</button></div></div>
    <div class="card"><div class="row sp"><div><h2>Wasser</h2><small class="muted">${lit(water)} von ${lit(S.waterGoal)} Litern</small></div><button class="btn" data-act="g-water" data-d="${y}">Ändern</button></div></div>
    <div class="card"><h2>Aufgaben</h2>
      ${open.length ? open.map((b) => row(b, `<button class="btn sm primary" data-act="g-do" data-d="${y}" data-id="${esc(b.id)}">Eintragen</button>`)).join('') : '<p class="muted" style="margin-top:6px">Nichts offen, was sich nachtragen lässt.</p>'}
      ${done.length ? `<small class="muted" style="display:block;margin-top:10px">Schon erledigt (Zeit ändern mit der Uhr)</small>${done.map((b) => row(b, `<button class="btn sm ghost" data-act="a-fix" data-d="${y}" data-id="${esc(b.id)}" aria-label="Zeit korrigieren: ${esc(b.title)}">${icon('clock', 14)}</button>`)).join('')}` : ''}
      <small class="muted" style="display:block;margin-top:10px">Lernen und Hausaufgaben trägst du über die Lernzeit ein.</small></div>
    <div class="card"><div class="row sp"><div><h2>Abendcheck</h2><small class="muted">${D.evening?.done ? 'Gestern schon gemacht.' : 'Noch nicht gemacht.'}</small></div><a class="btn ${D.evening?.done ? '' : 'primary'}" href="#/abend?d=${y}">${D.evening?.done ? 'Nochmal ansehen' : 'Jetzt machen'}</a></div></div>`;
  },
};

ACT['g-water'] = (el) => {
  const y = el.dataset.d;
  const cur = store.getDay(y).water || 0;
  modal(`<h2>Wasser nachtragen</h2><p class="muted">${esc(niceDate(y))}: Wie viel hast du insgesamt getrunken?</p>
    <label class="f" for="gw-m">Menge (ml)</label><input type="number" id="gw-m" min="0" max="10000" step="50" inputmode="numeric" value="${cur}">
    <div class="chips-row" style="margin-top:6px">${[1000, 1500, 2000, 2500, 3000].map((m) => `<button class="chip btn-chip" data-m="${m}">${lit(m)} l</button>`).join('')}</div>
    <div class="btns"><button class="btn primary" id="gw-ok">Speichern</button><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (box, close) => {
      box.querySelectorAll('[data-m]').forEach((c) => c.addEventListener('click', () => (box.querySelector('#gw-m').value = c.dataset.m)));
      box.querySelector('#gw-ok').addEventListener('click', () => {
        const r = A.setWaterTotal(y, box.querySelector('#gw-m').value);
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        toast(r.goal ? 'Wasser eingetragen. Ziel erreicht.' : 'Wasser eingetragen.', { kind: 'good' });
        refresh();
      });
    },
  });
};

ACT['g-do'] = (el) => {
  const y = el.dataset.d;
  const b = A.planFor(y).blocks.find((x) => x.id === el.dataset.id);
  if (!b) return;
  modal(`<h2>${esc(b.title)}</h2><p class="muted">${esc(niceDate(y))}: Wann war es wirklich?</p>
    <label class="f" for="gd-s">Begonnen um</label><input type="time" id="gd-s" value="${fmt(b.start)}">
    <label class="f" for="gd-d">Dauer (Min)</label><input type="number" id="gd-d" min="5" max="300" inputmode="numeric" value="${b.dur}">
    <div class="chips-row" style="margin-top:6px">${[15, 20, 30, 45, 60, 90].map((m) => `<button class="chip btn-chip" data-m="${m}">${m}</button>`).join('')}</div>
    ${b.kind === 'read' ? '<label class="f" for="gd-p">Gelesene Seiten (freiwillig)</label><input type="number" id="gd-p" min="0" max="500" inputmode="numeric" value="0">' : ''}
    <div class="btns"><button class="btn primary" id="gd-ok">Eintragen</button><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (box, close) => {
      box.querySelectorAll('[data-m]').forEach((c) => c.addEventListener('click', () => (box.querySelector('#gd-d').value = c.dataset.m)));
      box.querySelector('#gd-ok').addEventListener('click', () => {
        const r = A.finishPast(y, b.id, { start: box.querySelector('#gd-s').value, min: box.querySelector('#gd-d').value, pages: box.querySelector('#gd-p')?.value });
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        toast(`Eingetragen${r.points ? `, +${r.points} Punkte` : ''}.`, { kind: 'good' });
        refresh();
      });
    },
  });
};
