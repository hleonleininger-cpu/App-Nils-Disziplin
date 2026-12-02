// "Dein Tag": die drei Dinge nach der Schule auswählen (Sport steht fest, Lernen, Lesen).
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import { todayStr } from '../lib/clock.js';
import { esc } from '../lib/util.js';
import { fmt } from '../lib/dates.js';
import { sportTitle } from '../engine/plan.js';
import { ACT } from './nav.js';
import { modal, toast } from './fx.js';
import { icon } from './icons.js';

const refresh = () => document.dispatchEvent(new Event('app-refresh'));

function sportText(plan, S) {
  const sp = plan.sport || { type: 'none' };
  if (sp.type === 'handball') return `Handball ${sp.start}–${sp.end}`;
  if (sp.type === 'none') return 'Heute frei';
  return `${sportTitle(sp)} ab ${fmt(plan.blocks.find((b) => b.id === 'sport')?.start ?? 19 * 60)}`;
}

/** Karte mit den drei Feldern. Leere Felder zeigen "Auswählen". */
export function slotsHtml(date, { showTitle = true } = {}) {
  const plan = A.planFor(date);
  const S = store.getSettings();
  const P = A.picksOf(date);
  const book = A.currentBook(date);
  const learnTxt = P.learn
    ? P.learn.mode === 'school'
      ? `Schule: ${P.learn.subject}${P.learn.what ? ` · ${P.learn.what}` : ''}`
      : `Thema: ${A.topicInfo(P.learn.topicId)?.name || ''}`
    : '';
  const readTxt = P.read && book ? `${book.title} · Seite ${book.page || 0}` : '';
  const row = (ic, label, txt, k) => `<div class="slot ${txt ? 'set' : 'empty'}" ${k ? `data-act="t-pick" data-k="${k}" data-d="${date}" role="button" tabindex="0"` : ''}>
      <span class="sl-ic">${icon(ic, 20)}</span><div class="grow"><small>${label}</small><b>${txt ? esc(txt) : 'Wähle aus'}</b></div>${k ? `<span class="sl-go">${txt ? 'Ändern' : 'Auswählen'}</span>` : '<span class="sl-go muted">steht fest</span>'}</div>`;
  return `<div class="card slots">${showTitle ? `<div class="row sp"><h2>Dein Tag</h2><small>3 Dinge</small></div>` : ''}
    ${row('dumbbell', 'Sport', sportText(plan, S), null).replace('class="slot empty"', 'class="slot set"')}
    ${row('book', 'Lernen', learnTxt, 'learn')}
    ${row('read', 'Lesen', readTxt, 'read')}</div>`;
}

export function pickLearn(date, after) {
  const topics = A.getTopics();
  const suggested = A.topicIdFor(date);
  const subjects = A.schoolSubjects();
  const P = A.picksOf(date).learn;
  const m = modal(`<h2>Was lernst du heute?</h2>
    <div class="seg" role="tablist"><button class="seg-b ${P?.mode !== 'topic' ? 'on' : ''}" data-tab="school">Für die Schule</button><button class="seg-b ${P?.mode === 'topic' ? 'on' : ''}" data-tab="topic">Nächstes Thema</button></div>
    <div id="tab-school" ${P?.mode === 'topic' ? 'hidden' : ''}>
      <label class="f">Fach</label><div class="chips-row">${subjects.map((s) => `<button class="chip btn-chip ls ${P?.subject === s ? 'sel' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <input type="text" id="ls-s" maxlength="40" placeholder="Anderes Fach" aria-label="Fach" value="${esc(P?.subject && !subjects.includes(P.subject) ? P.subject : '')}" style="margin-top:8px">
      <label class="f">Was genau? (freiwillig)</label><input type="text" id="ls-w" maxlength="80" placeholder="z. B. Blatt 4, Klausur Vokabeln" value="${esc(P?.what || '')}">
      <div class="btns"><button class="btn primary" id="ls-ok">Das lerne ich</button></div></div>
    <div id="tab-topic" ${P?.mode === 'topic' ? '' : 'hidden'}>
      <label class="f">Thema</label>${topics.map((t) => `<button class="opt tp" data-t="${esc(t.id)}">${esc(t.name)}${t.id === suggested ? ' <small>· Vorschlag</small>' : ''}${P?.topicId === t.id ? ' <small>· gewählt</small>' : ''}</button>`).join('')}</div>
    <div class="btns"><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (el, close) => {
      el.querySelectorAll('.seg-b').forEach((b) => b.addEventListener('click', () => {
        el.querySelectorAll('.seg-b').forEach((x) => x.classList.toggle('on', x === b));
        el.querySelector('#tab-school').hidden = b.dataset.tab !== 'school';
        el.querySelector('#tab-topic').hidden = b.dataset.tab !== 'topic';
      }));
      let subj = P?.mode === 'school' ? P.subject : '';
      el.querySelectorAll('.ls').forEach((b) => b.addEventListener('click', () => {
        subj = b.dataset.s;
        el.querySelector('#ls-s').value = '';
        el.querySelectorAll('.ls').forEach((x) => x.classList.toggle('sel', x === b));
      }));
      el.querySelector('#ls-ok').addEventListener('click', () => {
        const own = el.querySelector('#ls-s').value.trim();
        const r = A.setLearnPick(date, { mode: 'school', subject: own || subj, what: el.querySelector('#ls-w').value });
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        after?.();
        refresh();
      });
      el.querySelectorAll('.tp').forEach((b) => b.addEventListener('click', () => {
        const r = A.setLearnPick(date, { mode: 'topic', topicId: b.dataset.t });
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        after?.();
        refresh();
      }));
    },
  });
  return m;
}

export function pickRead(date, after) {
  const books = store.getBooks().filter((b) => !b.finished);
  const cur = A.currentBook(date);
  modal(`<h2>Was liest du heute?</h2>
    ${books.length ? books.map((b) => `<button class="opt bk ${cur?.id === b.id ? 'sel' : ''}" data-b="${esc(b.id)}" data-p="${b.page || 0}">${esc(b.title)}<br><small>${esc(b.author || '')}${b.pages ? ` · ${b.pages} Seiten` : ''} · bei Seite ${b.page || 0}</small></button>`).join('') : '<p class="muted">Noch kein Buch. Leg unten eins an.</p>'}
    <label class="f">Auf welcher Seite bist du?</label><input type="number" id="rp" min="0" inputmode="numeric" value="${cur?.page || 0}" aria-label="Aktuelle Seite">
    <div class="btns"><button class="btn primary" id="rd-ok" ${cur ? '' : 'disabled'}>Das lese ich</button></div>
    <details style="margin-top:10px"><summary>Neues Buch anlegen</summary>
      <label class="f">Titel</label><input type="text" id="nb-t" maxlength="80"><label class="f">Autor (freiwillig)</label><input type="text" id="nb-a" maxlength="60"><label class="f">Seiten insgesamt (freiwillig)</label><input type="number" id="nb-p" min="0" inputmode="numeric">
      <div class="btns"><button class="btn" id="nb-ok">Anlegen und auswählen</button></div></details>
    <div class="btns"><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (el, close) => {
      let sel = cur?.id || null;
      el.querySelectorAll('.bk').forEach((b) => b.addEventListener('click', () => {
        sel = b.dataset.b;
        el.querySelector('#rp').value = b.dataset.p;
        el.querySelectorAll('.bk').forEach((x) => x.classList.toggle('sel', x === b));
        el.querySelector('#rd-ok').disabled = false;
      }));
      const finish = (id, page) => {
        const r = A.setReadPick(date, id, page);
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        after?.();
        refresh();
      };
      el.querySelector('#rd-ok').addEventListener('click', () => finish(sel, el.querySelector('#rp').value));
      el.querySelector('#nb-ok').addEventListener('click', () => {
        const title = el.querySelector('#nb-t').value.trim();
        if (!title) return toast('Gib dem Buch einen Titel.', { kind: 'warn' });
        A.addBook({ title, author: el.querySelector('#nb-a').value, pages: el.querySelector('#nb-p').value });
        const b = store.getBooks().find((x) => x.title === title && !x.finished);
        finish(b.id, el.querySelector('#rp').value);
      });
    },
  });
}

/** Der Auswahl-Dialog beim Öffnen der App: alle drei Felder auf einen Blick. */
export function openDaySetup(date = todayStr()) {
  const draw = (host) => {
    host.querySelector('#slots').innerHTML = slotsHtml(date, { showTitle: false });
  };
  modal(`<h2>Dein Tag</h2><p class="muted">Sport steht fest. Wähle, was du lernst und was du liest. Dann geht es los.</p>
    <div id="slots"></div><div class="btns"><button class="btn primary" id="ds-ok">Los</button><button class="btn ghost" data-close>Später</button></div>`, {
    dismissable: false,
    onMount: (el, close) => {
      draw(el);
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act="t-pick"]');
        if (!b) return;
        e.stopPropagation();
        (b.dataset.k === 'learn' ? pickLearn : pickRead)(date, () => draw(el));
      });
      el.querySelector('#ds-ok').addEventListener('click', () => {
        if (A.picksMissing(date).length) toast('Du hast noch nicht alles ausgewählt. Das geht auch später auf Heute.', { kind: 'warn' });
        close();
        refresh();
      });
    },
  });
  try {
    localStorage.setItem('disziplin.pickAsked', date);
  } catch (e) {
    console.warn('Auswahl-Hinweis nicht gespeichert', e);
  }
}

export function shouldAsk(date = todayStr()) {
  if (import.meta.env.MODE === 'e2e') {
    try {
      if (localStorage.getItem('e2e.pickPrompt') !== '1') return false;
    } catch {
      return false;
    }
  }
  if (store.inSandbox() || A.picksMissing(date).length === 0) return false;
  try {
    return localStorage.getItem('disziplin.pickAsked') !== date;
  } catch {
    return true;
  }
}

ACT['t-pick'] = (el) => (el.dataset.k === 'learn' ? pickLearn : pickRead)(el.dataset.d || todayStr());
ACT['t-setup'] = () => openDaySetup(todayStr());
