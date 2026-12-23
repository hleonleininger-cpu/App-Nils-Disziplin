// "Dein Tag": die drei Dinge nach der Schule auswählen (Sport steht fest, Lernen, Lesen).
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import { todayStr } from '../lib/clock.js';
import { esc } from '../lib/util.js';
import { fmt, fmtDur } from '../lib/dates.js';
import { sportTitle, isGame } from '../engine/plan.js';
import { ACT } from './nav.js';
import { modal, toast } from './fx.js';
import { icon } from './icons.js';

/** "Wann?" für Lernen und Lesen: Beginn (freiwillig) und Dauer. Ohne Beginn plant die App die Zeit selbst. */
const timeFields = (prefix, cur, presets, defDur) => `<label class="f">Wann? (freiwillig)</label>
  <div class="row"><input type="time" id="${prefix}-t" value="${esc(cur?.start || '')}" aria-label="Beginn"><input type="number" id="${prefix}-d" min="5" max="300" inputmode="numeric" value="${cur?.dur || defDur}" style="width:90px" aria-label="Dauer in Minuten"><small style="align-self:center">Min</small></div>
  <div class="chips-row" style="margin-top:6px">${presets.map((m) => `<button class="chip btn-chip" data-pre="${prefix}" data-m="${m}">${m} Min</button>`).join('')}</div>
  <small class="muted">Trägst du eine Zeit ein, bekommst du genau dann ein Fenster und gibst selbst das Go. Ohne Zeit plant die App.</small>`;
const bindPresets = (el, prefix) => el.querySelectorAll(`[data-pre="${prefix}"]`).forEach((b) => b.addEventListener('click', () => (el.querySelector(`#${prefix}-d`).value = b.dataset.m)));
const readTime = (el, prefix) => {
  const start = el.querySelector(`#${prefix}-t`).value;
  return start ? { start, dur: Number(el.querySelector(`#${prefix}-d`).value) } : null;
};

const refresh = () => document.dispatchEvent(new Event('app-refresh'));

const endOf = (start, dur) => fmt(hmToMin(start) + dur);
const hmToMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
function sportText(plan, S, P) {
  const ps = P.sport;
  if (ps?.none) return 'Heute kein Training';
  if (ps?.start) return `${ps.name} ${ps.start}–${endOf(ps.start, ps.dur)}${ps.travel ? ` · Weg ${ps.travel} Min` : ''}`;
  if (S.autoSportTimes) {
    const sp = plan.sport || { type: 'none' };
    if (sp.type === 'handball') return `Handball ${sp.start}–${sp.end}`;
    if (sp.type === 'none') return 'Heute frei';
    return `${sportTitle(sp)} ab ${fmt(plan.blocks.find((b) => b.id === 'sport')?.start ?? 19 * 60)}`;
  }
  return '';
}
const timeTxt = (t) => (t?.start ? ` · ${t.start}–${endOf(t.start, t.dur)}` : '');

/** Karte mit den drei Feldern. Leere Felder zeigen "Auswählen". */
export function slotsHtml(date, { showTitle = true } = {}) {
  const plan = A.planFor(date);
  const S = store.getSettings();
  const P = A.picksOf(date);
  const book = A.currentBook(date);
  const learnTxt = P.learn
    ? (P.learn.mode === 'school'
      ? `Schule: ${P.learn.subject}${P.learn.what ? ` · ${P.learn.what}` : ''}`
      : `Thema: ${A.topicInfo(P.learn.topicId)?.name || ''}`) + timeTxt(P.learn.time)
    : '';
  const readTxt = P.read && book ? `${book.title} · Seite ${book.page || 0}${timeTxt(P.read.time)}` : '';
  const missedSport = plan.blocks.find((b) => b.kind === 'sport' && A.canFinishLate(b));
  const freeDay = (plan.sport || {}).type === 'none' && !P.sport && !S.autoSportTimes;
  const sportTxt = sportText(plan, S, P) || (freeDay ? 'Heute frei' : '');
  const row = (ic, label, txt, k) => `<div class="slot ${txt ? 'set' : 'empty'}" ${k ? `data-act="t-pick" data-k="${k}" data-d="${date}" role="button" tabindex="0"` : ''}>
      <span class="sl-ic">${icon(ic, 20)}</span><div class="grow"><small>${label}</small><b>${txt ? esc(txt) : 'Wähle aus'}</b></div>${k ? `<span class="sl-go">${txt ? 'Ändern' : 'Auswählen'}</span>` : '<span class="sl-go muted">steht fest</span>'}</div>`;
  const urlaub = plan.frei?.art === 'urlaub'; // im Urlaub nur Lesen, dazu was schon ausgewählt ist
  return `<div class="card slots">${showTitle ? `<div class="row sp"><h2>Dein Tag</h2><small>${urlaub ? 'Urlaub' : '3 Dinge'}</small></div>` : ''}
    ${urlaub && !P.sport ? '' : row('dumbbell', 'Sport', sportTxt, 'sport')}
    ${missedSport ? `<div class="late-row"><span class="warn">Als nicht gemacht eingetragen. Warst du da?</span>${lateButton(missedSport, date)}</div>` : ''}
    ${urlaub && !P.learn ? '' : row('book', 'Lernen', learnTxt, 'learn')}
    ${row('read', 'Lesen', readTxt, 'read')}</div>`;
}

/** "Das steht heute an": Training, Lernen, Lesen und was sonst noch offen ist, mit Uhrzeiten. */
const TODO_KINDS = ['sport', 'learn', 'read', 'hw', 'sd', 'project', 'comp'];
export function todoItems(plan) {
  return plan.blocks
    .filter((b) => TODO_KINDS.includes(b.kind) && b.dur > 0 && ['pending', 'running', 'missed'].includes(b.status))
    .sort((a, b) => a.start - b.start);
}
export function todoHtml(plan, date = plan.date) {
  const items = todoItems(plan);
  const miss = A.picksMissing(date);
  const sportLine = plan.sportNeedsPick ? `<div class="todo-i todo-open" data-act="t-pick" data-k="sport" data-d="${date}" role="button" tabindex="0"><span class="todo-t">–</span><div class="grow"><b>${isGame(sportTitle(plan.sport)) ? 'Spiel' : 'Training'}</b><small>Noch keine Zeit eingetragen</small></div><span class="sl-go">Eintragen</span></div>` : '';
  return `<div class="card todo"><div class="row sp"><h2>Heute steht an</h2><small>${items.length + (plan.sportNeedsPick ? 1 : 0)} Dinge</small></div>
    ${sportLine}${items.map((b) => `<div class="todo-i ${b.status === 'missed' ? 'todo-miss' : ''}"><span class="todo-t">${fmt(b.start)}${b.scheduled ? '' : '<br><small>ca.</small>'}</span><div class="grow"><b>${esc(b.title)}</b><small>${fmtDur(b.dur)}${b.sub ? ' · ' + esc(b.sub) : ''}</small></div>${lateButton(b, date)}</div>`).join('') || (sportLine ? '' : '<p class="muted">Nichts mehr offen.</p>')}
    ${miss.some((k) => k !== 'sport') ? `<div class="btns"><button class="btn sm" data-act="t-setup">Lernen und Lesen auswählen</button></div>` : ''}</div>`;
}

/** Kleiner Knopf bei verpassten Blöcken: "Hab ich gemacht". */
export const lateButton = (b, date) => (A.canFinishLate(b) ? `<button class="btn sm" data-act="h-late" data-id="${esc(b.id)}" data-d="${date}">Hab ich gemacht</button>` : '');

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
    <div id="ls-time">${timeFields('lt', P?.time, [30, 45, 60, 90], 45)}</div>
    <div class="btns"><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (el, close) => {
      bindPresets(el, 'lt');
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
        const r = A.setLearnPick(date, { mode: 'school', subject: own || subj, what: el.querySelector('#ls-w').value, time: readTime(el, 'lt') });
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        after?.();
        refresh();
      });
      el.querySelectorAll('.tp').forEach((b) => b.addEventListener('click', () => {
        const r = A.setLearnPick(date, { mode: 'topic', topicId: b.dataset.t, time: readTime(el, 'lt') });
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
    ${timeFields('rt', A.picksOf(date).read?.time, [10, 20, 30, 45], store.getSettings().readMinutes || 20)}
    <div class="btns"><button class="btn primary" id="rd-ok" ${cur ? '' : 'disabled'}>Das lese ich</button></div>
    <details style="margin-top:10px"><summary>Neues Buch anlegen</summary>
      <label class="f">Titel</label><input type="text" id="nb-t" maxlength="80"><label class="f">Autor (freiwillig)</label><input type="text" id="nb-a" maxlength="60"><label class="f">Seiten insgesamt (freiwillig)</label><input type="number" id="nb-p" min="0" inputmode="numeric">
      <div class="btns"><button class="btn" id="nb-ok">Anlegen und auswählen</button></div></details>
    <div class="btns"><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (el, close) => {
      bindPresets(el, 'rt');
      let sel = cur?.id || null;
      el.querySelectorAll('.bk').forEach((b) => b.addEventListener('click', () => {
        sel = b.dataset.b;
        el.querySelector('#rp').value = b.dataset.p;
        el.querySelectorAll('.bk').forEach((x) => x.classList.toggle('sel', x === b));
        el.querySelector('#rd-ok').disabled = false;
      }));
      const finish = (id, page) => {
        const r = A.setReadPick(date, id, page, readTime(el, 'rt'));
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

export function pickSport(date, after) {
  const S = store.getSettings();
  const sp = A.planFor(date).sport || { type: 'none' };
  const planned = sp.type === 'none' ? '' : sp.type === 'handball' ? 'Handball' : sportTitle(sp);
  const cur = A.picksOf(date).sport?.start ? A.picksOf(date).sport : null;
  const names = [...new Set([planned, 'Gym', 'Handball', 'Boxen', 'MMA', 'Joggen'].filter(Boolean))];
  const mem = (n) => S.sportMem?.[String(n).toLowerCase()];
  const first = cur?.name || planned || names[0];
  const init = cur || mem(first) || { start: sp.type === 'handball' && sp.start ? sp.start : S.gymEarliest || '18:00', dur: 90, travel: 40 };
  const g0 = isGame(first);
  modal(`<h2 id="sp-h">${g0 ? 'Spiel heute' : 'Training heute'}</h2><p class="muted">Du legst die Zeiten fest, die App plant alles andere darum herum.</p>
    <label class="f" id="sp-q">${g0 ? 'Was spielst du?' : 'Was trainierst du?'}</label>
    <div class="chips-row">${names.map((n) => `<button class="chip btn-chip sp-n ${n === first ? 'sel' : ''}" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    <input type="text" id="sp-n" maxlength="30" placeholder="Etwas anderes" aria-label="Training" value="${names.includes(first) ? '' : esc(first)}" style="margin-top:8px">
    <label class="f" for="sp-s" id="sp-ls">${g0 ? 'Beginn des Spiels' : 'Beginn des Trainings'}</label><input type="time" id="sp-s" value="${esc(init.start || '18:00')}">
    <label class="f" for="sp-d" id="sp-ld">${g0 ? 'Dauer des Spiels (Min)' : 'Dauer des Trainings (Min)'}</label><input type="number" id="sp-d" min="15" max="300" inputmode="numeric" value="${init.dur || 90}">
    <div class="chips-row" style="margin-top:6px">${[60, 75, 90, 120].map((m) => `<button class="chip btn-chip" data-pre="sp" data-m="${m}">${m}</button>`).join('')}</div>
    <label class="f" for="sp-w">Hin- und Rückweg zusammen (Min)</label><input type="number" id="sp-w" min="0" max="240" inputmode="numeric" value="${init.travel ?? 40}">
    <div class="chips-row" style="margin-top:6px">${[0, 20, 30, 40, 60].map((m) => `<button class="chip btn-chip" data-pre="spw" data-m="${m}">${m}</button>`).join('')}</div>
    <p class="muted" id="sp-sum" style="margin-top:10px"></p>
    <div class="btns"><button class="btn primary" id="sp-ok">Eintragen</button><button class="btn" id="sp-none">${g0 ? 'Heute kein Spiel' : 'Heute kein Training'}</button><button class="btn ghost" data-close>Abbrechen</button></div>`, {
    onMount: (el, close) => {
      const val = (id) => el.querySelector(id).value;
      const name = () => val('#sp-n').trim() || el.querySelector('.sp-n.sel')?.dataset.n || '';
      const words = () => {
        const g = isGame(name());
        const set = (id, t) => { const e = el.querySelector(id); if (e) e.textContent = t; };
        set('#sp-h', g ? 'Spiel heute' : 'Training heute');
        set('#sp-q', g ? 'Was spielst du?' : 'Was trainierst du?');
        set('#sp-ls', g ? 'Beginn des Spiels' : 'Beginn des Trainings');
        set('#sp-ld', g ? 'Dauer des Spiels (Min)' : 'Dauer des Trainings (Min)');
        set('#sp-none', g ? 'Heute kein Spiel' : 'Heute kein Training');
        return g;
      };
      const sum = () => {
        const g = words();
        const st = val('#sp-s');
        const d = Number(val('#sp-d'));
        const w = Number(val('#sp-w')) || 0;
        const box = el.querySelector('#sp-sum');
        if (!/^\d\d:\d\d$/.test(st) || !d) return (box.textContent = '');
        const a = hmToMin(st);
        const hin = Math.ceil(w / 2);
        box.textContent = `Du bist von ${fmt(a - hin)} bis ${fmt(a + d + (w - hin))} unterwegs: Hinweg ${hin} Min, ${g ? 'Spiel' : 'Training'} ${fmt(a)}–${fmt(a + d)}, Rückweg ${w - hin} Min.`;
      };
      el.querySelectorAll('.sp-n').forEach((b) => b.addEventListener('click', () => {
        el.querySelectorAll('.sp-n').forEach((x) => x.classList.toggle('sel', x === b));
        el.querySelector('#sp-n').value = '';
        const m = mem(b.dataset.n);
        if (m) { el.querySelector('#sp-s').value = m.start; el.querySelector('#sp-d').value = m.dur; el.querySelector('#sp-w').value = m.travel; }
        sum();
      }));
      el.querySelector('#sp-n').addEventListener('input', () => el.querySelectorAll('.sp-n').forEach((x) => x.classList.remove('sel')));
      el.querySelectorAll('[data-pre="sp"]').forEach((b) => b.addEventListener('click', () => { el.querySelector('#sp-d').value = b.dataset.m; sum(); }));
      el.querySelectorAll('[data-pre="spw"]').forEach((b) => b.addEventListener('click', () => { el.querySelector('#sp-w').value = b.dataset.m; sum(); }));
      el.querySelectorAll('input').forEach((i) => i.addEventListener('input', sum));
      sum();
      el.querySelector('#sp-ok').addEventListener('click', () => {
        const r = A.setSportPick(date, { name: name(), start: val('#sp-s'), dur: val('#sp-d'), travel: val('#sp-w') });
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        after?.();
        refresh();
      });
      el.querySelector('#sp-none').addEventListener('click', () => {
        A.setNoSport(date);
        close();
        after?.();
        refresh();
      });
    },
  });
}

/** Der Auswahl-Dialog beim Öffnen der App: alle drei Felder auf einen Blick. */
export function openDaySetup(date = todayStr()) {
  const draw = (host) => {
    host.querySelector('#slots').innerHTML = slotsHtml(date, { showTitle: false });
  };
  modal(`<h2>Dein Tag</h2><p class="muted">Trag Training, Lernen und Lesen ein. Die Zeiten legst du selbst fest, die App plant den Rest darum herum.</p>
    <div id="slots"></div><div class="btns"><button class="btn primary" id="ds-ok">Los</button><button class="btn ghost" data-close>Später</button></div>`, {
    dismissable: false,
    onMount: (el, close) => {
      draw(el);
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act="t-pick"]');
        if (!b) return;
        e.stopPropagation();
        ({ learn: pickLearn, read: pickRead, sport: pickSport })[b.dataset.k](date, () => draw(el));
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

ACT['t-pick'] = (el) => ({ learn: pickLearn, read: pickRead, sport: pickSport })[el.dataset.k](el.dataset.d || todayStr());
ACT['h-late'] = (el) => {
  const date = el.dataset.d || todayStr();
  const b = A.planFor(date).blocks.find((x) => x.id === el.dataset.id);
  if (!b) return;
  const finish = (info) => {
    const r = A.finishLate(date, b.id, info);
    if (!r.ok) toast(r.msg, { kind: 'warn' });
    refresh();
  };
  if (b.kind === 'read') {
    modal(`<h2>Wie viele Seiten?</h2><p class="muted">${esc(b.title)}</p><label class="f" for="lp">Gelesene Seiten</label><input type="number" id="lp" min="0" max="500" value="10" inputmode="numeric">
      <div class="btns"><button class="btn primary" id="lp-ok">Eintragen</button><button class="btn" data-close>Abbrechen</button></div>`, {
      onMount: (m, close) => m.querySelector('#lp-ok').addEventListener('click', () => { const n = Math.max(0, Number(m.querySelector('#lp').value) || 0); close(); finish({ pages: n }); }),
    });
  } else {
    modal(`<h2>Gemacht?</h2><p>${esc(b.title)}, ${fmt(b.start)}–${fmt(b.end)}.</p><p class="muted">Es wird mit den geplanten Zeiten und Punkten eingetragen.</p>
      <div class="btns"><button class="btn primary" id="lt-ok">Ja, hab ich gemacht</button><button class="btn" data-close>Abbrechen</button></div>`, {
      onMount: (m, close) => m.querySelector('#lt-ok').addEventListener('click', () => { close(); finish({}); }),
    });
  }
};
/** "Schon erledigt": offene Dinge von heute auswählen, dann Dauer und Güte angeben. kind begrenzt die Auswahl (Tipp auf eine Leiste oben). */
export function openEarly(kind = null) {
  const date = todayStr();
  const plan = A.planFor(date);
  const all = plan.blocks.filter((b) => A.canFinishEarly(b) && (!kind || b.kind === kind)).sort((a, b) => a.start - b.start);
  const done = kind ? plan.blocks.filter((b) => b.kind === kind && b.status === 'done' && b.dur > 0) : [];
  const finish = (b, info) => {
    const r = A.finishEarly(date, b.id, info);
    toast(r.ok ? 'Eingetragen: erledigt.' : r.msg, { kind: r.ok ? 'good' : 'warn' });
    refresh();
  };
  const form = (m, close, b) => {
    let q = 2;
    m.innerHTML = `<h2>Schon erledigt</h2><p>${esc(b.title)}</p>
      <label class="f" for="ee-d">Wie lange? (Minuten)</label>
      <input type="number" id="ee-d" min="1" max="300" inputmode="numeric" value="${b.dur}">
      <div class="chips-row" style="margin-top:6px">${[15, 30, 45, 60, 90].map((n) => `<button class="chip btn-chip" data-m="${n}">${n} Min</button>`).join('')}</div>
      ${b.kind === 'read' ? '<label class="f" for="ee-p">Gelesene Seiten</label><input type="number" id="ee-p" min="0" max="500" value="10" inputmode="numeric">' : ''}
      <label class="f">Wie gut?</label>
      <div class="btns" id="ee-q">${[1, 2, 3].map((n) => `<button class="btn ${n === 2 ? 'primary' : ''}" data-q="${n}">${A.QUALITY[n][0].toUpperCase() + A.QUALITY[n].slice(1)}</button>`).join('')}</div>
      <div class="btns"><button class="btn primary" id="ee-ok">Eintragen</button><button class="btn" data-close>Abbrechen</button></div>`;
    m.querySelectorAll('[data-m]').forEach((c) => (c.onclick = () => (m.querySelector('#ee-d').value = c.dataset.m)));
    m.querySelectorAll('[data-q]').forEach((c) => {
      c.onclick = () => {
        q = Number(c.dataset.q);
        m.querySelectorAll('[data-q]').forEach((o) => o.classList.toggle('primary', o === c));
      };
    });
    m.querySelector('#ee-ok').onclick = () => {
      const info = { minutes: Number(m.querySelector('#ee-d').value), quality: q, pages: Number(m.querySelector('#ee-p')?.value) || 0 };
      if (!(info.minutes >= 1 && info.minutes <= 300)) return toast('Die Dauer liegt zwischen 1 und 300 Minuten.', { kind: 'warn' });
      close();
      finish(b, info);
    };
  };
  const list = (m, close) => {
    m.innerHTML = `<h2>Schon erledigt</h2>
      ${all.length ? '<p class="muted">Was hast du heute schon gemacht? Tippe es an.</p>' : '<p class="muted">Hier ist nichts mehr offen, das du eintragen könntest.</p>'}
      ${all.map((b) => `<button class="opt" data-id="${esc(b.id)}">${esc(b.title)} <small class="muted">${fmt(b.start)}, ${fmtDur(b.dur)}</small></button>`).join('')}
      ${done.map((b) => `<div class="opt" aria-disabled="true" style="opacity:.6">${icon('check', 16)} ${esc(b.title)} <small class="muted">erledigt</small></div>`).join('')}
      <div class="btns"><button class="btn" data-close>Schließen</button></div>`;
    m.querySelectorAll('[data-id]').forEach((o) => (o.onclick = () => form(m, close, all.find((b) => b.id === o.dataset.id))));
  };
  modal('', { onMount: (m, close) => (all.length === 1 && kind ? form(m, close, all[0]) : list(m, close)) });
}
ACT['h-early'] = (el) => openEarly(el.dataset.k || null);
ACT['t-setup'] = () => openDaySetup(todayStr());
