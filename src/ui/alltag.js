// Listen, Supplements, Essen, Stimmung und Tagebuch: Kacheln auf Heute und die Seite dazu.
// Tagebuch und Stimmung liegen in eigenen Schlüsseln (diary:<Datum>), nicht in den Tagesdaten:
// die Tagesdaten lesen die Server-Funktionen für JARVIS, diese Einträge sollen dort nie landen.
import * as store from '../core/store.js';
import * as T from '../engine/alltag.js';
import { todayStr } from '../lib/clock.js';
import { esc, uid } from '../lib/util.js';
import { niceDate } from '../lib/dates.js';
import { pageHead } from './components.js';
import { toast } from './fx.js';
import { ACT, refresh } from './nav.js';

export const getAlltag = () => T.cleanAlltag(store.get('alltag', null));
export const diaryDay = (date) => store.get('diary:' + date, {});
export const diaryAll = () => Object.fromEntries(store.keys('diary:').map((k) => [k.slice(6), store.get(k)]));
const patchDiary = (date, patch) => store.set('diary:' + date, { ...diaryDay(date), ...patch });

const tipp = (t) => `<small class="tipp">${esc(t)}</small>`;
const haken = (key, text, on) => `<button class="hk ${on ? 'on' : ''}" data-act="al-check" data-k="${esc(key)}" aria-pressed="${on}"><i>${on ? '✓' : ''}</i><span>${esc(text)}</span></button>`;
const reihe = (items, keyOf, checks) => items.map((x) => haken(keyOf(x), x, Boolean(checks?.[keyOf(x)]))).join('');
const kopf = (titel, rechts) => `<div class="row sp"><span class="tl-lab">${titel}</span>${rechts}</div>`;
const aendern = '<a class="btn sm" href="#/alltag">Ändern</a>';

export const KACHELN = {
  listen(today, D) {
    const { lists } = getAlltag();
    return `<div class="card tile d-zusatz d-listen">${kopf('Routine-Listen', aendern)}
      ${lists.map((l) => {
        const p = T.progress(l.items, T.listKey(l.id), D.checks);
        return `<div class="liste"><div class="row sp"><b>${esc(l.name)}</b><small class="num">${p.done}/${p.total}</small></div>${reihe(l.items, T.listKey(l.id), D.checks)}</div>`;
      }).join('') || '<p class="muted">Lege eine Liste an, zum Beispiel für den Morgen.</p>'}</div>`;
  },
  supps(today, D) {
    const { supps } = getAlltag();
    const p = T.progress(supps, T.suppKey, D.checks);
    return `<div class="card tile d-zusatz d-supps">${kopf('Supplements', aendern)}${reihe(supps, T.suppKey, D.checks)}${tipp(T.tipSupps(p.done, p.total))}</div>`;
  },
  essen(today, D) {
    const food = D.food || {};
    return `<div class="card tile d-zusatz d-essen">${kopf('Essen', '')}
      ${T.MEALS.map(([k, name]) => `<label class="mahl"><small>${name}</small><input type="text" data-halten data-meal="${k}" maxlength="80" value="${esc(food[k] || '')}" placeholder="Was gab es?"></label>`).join('')}
      ${tipp(T.tipEssen(T.MEALS.filter(([k]) => food[k]).length))}</div>`;
  },
  stimmung(today) {
    const mood = diaryDay(today).mood || null;
    return `<div class="card tile d-zusatz d-stimmung">${kopf('Stimmung', '')}
      <div class="moods">${T.MOODS.map(([n, bild, name]) => `<button class="${mood === n ? 'on' : ''}" data-act="al-mood" data-v="${n}" aria-label="${name}" aria-pressed="${mood === n}">${bild}</button>`).join('')}</div>
      ${tipp(T.tipStimmung(mood))}</div>`;
  },
  tagebuch(today) {
    return `<div class="card tile d-zusatz d-tagebuch">${kopf('Tagebuch', '<a class="btn sm" href="#/alltag">Frühere</a>')}
      <textarea data-halten data-diary rows="4" maxlength="4000" aria-label="Tagebuch für heute" placeholder="Was war heute?">${esc(diaryDay(today).text || '')}</textarea>
      ${tipp('Bleibt in deinen Daten, JARVIS liest es nicht.')}</div>`;
  },
};

/** Speichern beim Tippen. Die App zeichnet nicht neu, solange ein solches Feld den Fokus hat (ui/app.js). */
export function an(root) {
  root.querySelectorAll('[data-meal]').forEach((el) => {
    el.oninput = () => store.updateDay(todayStr(), (d) => { d.food = { ...d.food, [el.dataset.meal]: el.value.trim() }; });
  });
  const buch = root.querySelector('[data-diary]');
  if (buch) buch.oninput = () => patchDiary(todayStr(), { text: buch.value });
}

ACT['al-check'] = (el) => {
  store.updateDay(todayStr(), (d) => {
    d.checks = { ...d.checks };
    if (d.checks[el.dataset.k]) delete d.checks[el.dataset.k];
    else d.checks[el.dataset.k] = true;
  });
  refresh();
};
ACT['al-mood'] = (el) => {
  const n = Number(el.dataset.v);
  patchDiary(todayStr(), { mood: diaryDay(todayStr()).mood === n ? null : n });
  refresh();
};

// ---------- Seite ----------
export const KACHEL_NAMEN = [['schlaf', 'Schlaf'], ['schritte', 'Schritte'], ['lesen', 'Lesen'], ['fokus', 'Fokus-Uhr'], ['listen', 'Routine-Listen'], ['supps', 'Supplements'], ['essen', 'Essen'], ['stimmung', 'Stimmung'], ['tagebuch', 'Tagebuch']];
export const sichtbar = (id) => store.getSettings().kacheln?.[id] !== false;

const listForm = (l, i) => `<div class="al-liste" data-id="${esc(l.id)}">
  <input type="text" class="al-name" data-halten maxlength="40" value="${esc(l.name)}" placeholder="${i ? 'Name' : 'Name, zum Beispiel Morgen'}" aria-label="Name der Liste">
  <textarea class="al-items" data-halten rows="4" placeholder="Ein Punkt je Zeile" aria-label="Punkte der Liste">${esc(l.items.join('\n'))}</textarea></div>`;

export default {
  route: 'alltag',
  render() {
    const a = getAlltag();
    const alt = Object.entries(diaryAll()).filter(([, e]) => e?.text || e?.mood).sort(([x], [y]) => y.localeCompare(x)).slice(0, 30);
    return `${pageHead('Listen & Tagebuch', 'Was auf Heute abgehakt und notiert wird.', '#/heute')}
    <div class="card"><h2>Routine-Listen</h2><p class="muted">Ein Punkt je Zeile. Eine Liste ohne Punkte wird gelöscht.</p>
      ${[...a.lists, ...(a.lists.length < 8 ? [{ id: uid(), name: '', items: [] }] : [])].map(listForm).join('')}</div>
    <div class="card"><h2>Supplements</h2><p class="muted">Eins je Zeile, mit Menge.</p>
      <textarea id="al-supps" data-halten rows="5" aria-label="Supplements">${esc(a.supps.join('\n'))}</textarea>
      <div class="btns"><button class="btn primary" data-act="al-save">Listen speichern</button></div></div>
    <div class="card"><h2>Kacheln auf Heute</h2>
      <div class="chips-row">${KACHEL_NAMEN.map(([id, name]) => `<button class="pill ${sichtbar(id) ? 'on' : ''}" data-act="al-kachel" data-id="${id}" aria-pressed="${sichtbar(id)}">${name}</button>`).join('')}</div></div>
    <div class="card"><h2>Tagebuch</h2>${alt.map(([d, e]) => `<div class="list-item" style="align-items:flex-start"><span>${T.MOODS.find(([n]) => n === e.mood)?.[1] || ''}</span><div class="grow"><b>${niceDate(d)}</b>${e.text ? `<p class="muted tb-text">${esc(e.text)}</p>` : ''}</div></div>`).join('') || '<p class="muted">Noch keine Einträge.</p>'}</div>`;
  },
};

ACT['al-save'] = () => {
  const lists = [...document.querySelectorAll('.al-liste')].map((el) => ({ id: el.dataset.id, name: el.querySelector('.al-name').value, items: el.querySelector('.al-items').value }));
  store.set('alltag', T.cleanAlltag({ lists, supps: document.getElementById('al-supps').value }));
  toast('Gespeichert.', { kind: 'good' });
  refresh();
};
ACT['al-kachel'] = (el) => {
  const id = el.dataset.id;
  store.updateSettings((s) => { s.kacheln = { ...s.kacheln, [id]: s.kacheln?.[id] === false }; });
  el.classList.toggle('on', sichtbar(id)); // ohne Neuzeichnen, damit ungespeicherte Listen stehen bleiben
  el.setAttribute('aria-pressed', String(sichtbar(id)));
};
