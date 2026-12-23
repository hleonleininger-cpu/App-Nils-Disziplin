// Nachholen: alles, was liegen geblieben ist oder was du auf später verschoben hast. Du verwaltest die Liste selbst.
import * as A from '../core/actions.js';
import { todayStr } from '../lib/clock.js';
import { addDays, niceDate, shortDate } from '../lib/dates.js';
import { esc } from '../lib/util.js';
import { pageHead, kpis } from './components.js';
import { ACT } from './nav.js';
import { modal, toast } from './fx.js';
import { icon } from './icons.js';

const refresh = () => document.dispatchEvent(new Event('app-refresh'));
const KIND = Object.fromEntries(A.CARRY_KINDS);
const IC = { learn: 'book', read: 'book', sport: 'run', sd: 'shield', custom: 'star' };

export default {
  route: 'nachholen',
  live: false,
  render() {
    const list = A.carryList();
    const today = todayStr();
    return `${pageHead('Nachholen', 'Alles, was liegen geblieben ist. Du bestimmst, wann.', '#/plan')}
    ${kpis([
      { label: 'Offen', value: list.length, sub: 'Einträge' },
      { label: 'Zeit', value: list.reduce((a, c) => a + (c.min || 0), 0), sub: 'Minuten insgesamt' },
      { label: 'Ohne Tag', value: list.filter((c) => !c.when).length, sub: 'wann du Zeit hast' },
    ])}
    <div class="btns"><button class="btn primary" data-act="n-new">+ Neu</button></div>
    ${list.length ? list.map((c) => {
      const when = c.when ? `${c.when === today ? 'Heute' : niceDate(c.when)}${c.whenTime ? `, ${c.whenTime} Uhr` : ''}` : '';
      return `<div class="card carry"><div class="row sp"><div class="grow" style="min-width:0"><b style="overflow-wrap:anywhere">${esc(c.title || KIND[c.kind] || 'Nachholen')}</b>
        <small class="muted" style="display:block">${icon(IC[c.kind] || 'star', 13)} ${esc(KIND[c.kind] || '')} · ${c.min} Min · seit ${shortDate(c.from || today)}</small></div>
        <span class="chip" style="--c:${c.when ? '#34c98b' : '#e8b04a'}">${c.when ? esc(when) : 'Wann du Zeit hast'}</span></div>
      <div class="btns"><button class="btn sm primary" data-act="n-today" data-id="${esc(c.id)}">Heute einplanen</button><button class="btn sm" data-act="n-edit" data-id="${esc(c.id)}">Bearbeiten</button><button class="btn sm danger" data-act="n-del" data-id="${esc(c.id)}">Löschen</button></div></div>`;
    }).join('') : '<div class="empty">Nichts zum Nachholen. Was du im Plan auf später verschiebst oder nicht schaffst, landet hier. Du kannst auch selbst etwas eintragen.</div>'}
    <div class="card tight"><small class="muted">Einträge mit Tag erscheinen nur an diesem Tag im Plan, mit Uhrzeit genau dann. Einträge ohne Tag legt die App an den nächsten Tagen in freie Lücken, höchstens zwei gleichzeitig. Gelöscht ist gelöscht, nichts wird automatisch zurückgeholt.</small></div>`;
  },
};

function dialog(item) {
  const isNew = !item;
  const c = item || { kind: 'learn', title: '', min: 30, when: '', whenTime: '' };
  modal(`<h2>${isNew ? 'Neu zum Nachholen' : 'Eintrag bearbeiten'}</h2>
    <label class="f" for="nc-k">Was ist es?</label><select id="nc-k">${A.CARRY_KINDS.map(([k, l]) => `<option value="${k}" ${c.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label class="f" for="nc-t">Bezeichnung (freiwillig)</label><input type="text" id="nc-t" maxlength="60" value="${esc(c.title || '')}" placeholder="z. B. Vokabeln Kapitel 5">
    <label class="f" for="nc-m">Dauer (Min)</label><input type="number" id="nc-m" min="5" max="240" inputmode="numeric" value="${c.min}">
    <div class="chips-row" style="margin-top:6px">${[15, 20, 30, 45, 60].map((m) => `<button class="chip btn-chip" data-m="${m}">${m}</button>`).join('')}</div>
    <label class="f" for="nc-d">Wann nachholen? (freiwillig)</label><input type="date" id="nc-d" min="${todayStr()}" value="${esc(c.when || '')}">
    <div class="chips-row" style="margin-top:6px"><button class="chip btn-chip" data-day="0">Heute</button><button class="chip btn-chip" data-day="1">Morgen</button><button class="chip btn-chip" data-day="2">Übermorgen</button><button class="chip btn-chip" data-day="-1">Ohne Tag</button></div>
    <label class="f" for="nc-w">Uhrzeit (freiwillig, braucht einen Tag)</label><input type="time" id="nc-w" value="${esc(c.whenTime || '')}">
    <div class="btns"><button class="btn primary" id="nc-ok">${isNew ? 'Hinzufügen' : 'Speichern'}</button><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (el, close) => {
      el.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => (el.querySelector('#nc-m').value = b.dataset.m)));
      el.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
        const n = Number(b.dataset.day);
        el.querySelector('#nc-d').value = n < 0 ? '' : addDays(todayStr(), n);
        if (n < 0) el.querySelector('#nc-w').value = '';
      }));
      el.querySelector('#nc-ok').addEventListener('click', () => {
        const v = { kind: el.querySelector('#nc-k').value, title: el.querySelector('#nc-t').value, min: el.querySelector('#nc-m').value, when: el.querySelector('#nc-d').value, whenTime: el.querySelector('#nc-w').value };
        const r = isNew ? A.addCarry(v) : A.updateCarry(item.id, v);
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        refresh();
      });
    },
  });
}

ACT['n-new'] = () => dialog(null);
ACT['n-edit'] = (el) => dialog(A.carryList().find((c) => c.id === el.dataset.id));
ACT['n-today'] = (el) => {
  const r = A.carryToday(el.dataset.id);
  if (!r.ok) return toast(r.msg, { kind: 'warn' });
  toast('Für heute eingeplant. Du findest es im Plan.', { kind: 'good' });
  refresh();
};
ACT['n-del'] = (el) => {
  const c = A.carryList().find((x) => x.id === el.dataset.id);
  if (!c) return;
  modal(`<h2>Löschen?</h2><p>${esc(c.title || KIND[c.kind])} (${c.min} Min) wird nicht mehr nachgeholt.</p><div class="btns"><button class="btn danger" id="del-ok">Ja, löschen</button><button class="btn" data-close>Behalten</button></div>`, {
    onMount: (m, close) => m.querySelector('#del-ok').addEventListener('click', () => {
      A.removeCarry(c.id);
      close();
      toast('Gelöscht.', { kind: 'info' });
      refresh();
    }),
  });
};
