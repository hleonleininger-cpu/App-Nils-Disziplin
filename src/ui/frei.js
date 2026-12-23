// Ferien und Urlaub auf der Seite „Plan“: was gerade oder als Nächstes frei ist, eintragen und wegnehmen.
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import { freiBloecke, naechsteFerien } from '../engine/frei.js';
import { todayStr } from '../lib/clock.js';
import { shortDate, weekdayIdx, WD_SHORT } from '../lib/dates.js';
import { esc } from '../lib/util.js';
import { modal, toast } from './fx.js';
import { ACT, refresh } from './nav.js';

const tag = (d) => `${WD_SHORT[weekdayIdx(d)]} ${shortDate(d)}`;
const spanne = (von, bis) => (von === bis ? tag(von) : `${tag(von)} bis ${tag(bis)}`);

export function freiKarte() {
  const today = todayStr();
  const f = naechsteFerien(today);
  return `<div class="card"><h2>Ferien &amp; Urlaub</h2>
    ${f ? `<p class="muted">${f.von <= today ? 'Gerade' : 'Als Nächstes'}: <b>${f.name}</b>, ${spanne(f.von, f.bis)}</p>` : ''}
    ${freiBloecke(store.allDays(), today).map((b) => `<div class="list-item"><div class="grow"><b>${b.art === 'urlaub' ? 'Urlaub' : 'Schulfrei'}</b><br><small>${spanne(b.von, b.bis)}</small></div><button class="btn sm ghost" data-act="frei-weg" data-von="${b.von}" data-bis="${b.bis}" aria-label="${b.art === 'urlaub' ? 'Urlaub' : 'Schulfrei'} ${spanne(b.von, b.bis)} entfernen">✕</button></div>`).join('')}
    <div class="btns"><button class="btn" data-act="frei-neu">Urlaub oder freien Tag eintragen</button></div></div>`;
}

ACT['frei-neu'] = () => {
  const today = todayStr();
  modal(`<h2>Frei eintragen</h2>
    <label class="f" for="fr-a">Was?</label><select id="fr-a"><option value="urlaub">Urlaub (nur Lesen, Serie pausiert)</option><option value="frei">Schulfrei (ohne Unterricht, sonst wie immer)</option></select>
    <label class="f" for="fr-v">Erster Tag</label><input type="date" id="fr-v" min="${today}" value="${today}">
    <label class="f" for="fr-b">Letzter Tag</label><input type="date" id="fr-b" min="${today}">
    <div class="btns"><button class="btn primary" id="fr-ok">Eintragen</button><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (el, close) => el.querySelector('#fr-ok').addEventListener('click', () => {
      const von = el.querySelector('#fr-v').value;
      const r = A.setFrei(el.querySelector('#fr-a').value, von, el.querySelector('#fr-b').value || von);
      if (!r.ok) return toast(r.msg, { kind: 'warn' });
      close();
      refresh();
    }),
  });
};
ACT['frei-weg'] = (el) => {
  A.clearFrei(el.dataset.von, el.dataset.bis);
  refresh();
};
