// Kacheln zum Anfassen auf Heute: Schlaf-Regler, Schritte-Läufer, Lese-Schieber und Fokus-Uhr.
// Jede Geste hat auch Knöpfe. Beim Ziehen ändert sich nur das Bild, gespeichert wird beim Loslassen.
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import * as WS from '../core/werkstatt.js';
import * as F from '../engine/anfassen.js';
import { sleepNight } from '../engine/werkstatt.js';
import { todayStr } from '../lib/clock.js';
import { esc, buzz } from '../lib/util.js';
import { ring } from './components.js';
import { ACT, refresh } from './nav.js';

const std = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const tipp = (t, id = '') => `<small class="tipp" ${id ? `id="${id}"` : ''}>${esc(t)}</small>`;
const knopf = (act, v, label, name) => `<button class="btn sm" data-act="${act}" data-v="${v}" aria-label="${name}">${label}</button>`;
const stepGoal = () => store.getSettings().stepGoal || 8000;

// ---------- Schlaf ----------
const bogen = (min) => {
  const winkel = Math.PI * (1 - (min - F.DIAL.min) / (F.DIAL.max - F.DIAL.min));
  return { x: 100 + 80 * Math.cos(winkel), y: 100 - 80 * Math.sin(winkel), pfad: `M20 100 A80 80 0 0 1 ${100 + 80 * Math.cos(winkel)} ${100 - 80 * Math.sin(winkel)}` };
};
const nacht = (today) => sleepNight(store.allDays(), today);

function schlaf(today) {
  const min = nacht(today);
  const zeig = F.clampSleep(min ?? WS.sleepGoal());
  const p = bogen(zeig);
  return `<div class="card tile d-zusatz d-schlaf"><span class="tl-lab">Schlaf</span>
    <svg class="dial ${min == null ? 'leer' : ''}" viewBox="0 0 200 116" role="slider" tabindex="0" aria-label="Schlafdauer letzte Nacht" aria-valuemin="${F.DIAL.min}" aria-valuemax="${F.DIAL.max}" aria-valuenow="${zeig}" aria-valuetext="${min == null ? 'noch nicht eingetragen' : std(min) + ' Stunden'}">
      <path class="bahn" d="M20 100 A80 80 0 0 1 180 100"/><path class="voll" d="${p.pfad}"/><circle cx="${p.x}" cy="${p.y}" r="13"/>
      <text x="100" y="98">${min == null ? '–' : std(min)}</text></svg>
    <div class="btns">${knopf('af-schlaf', -30, '−30 Min', 'Schlaf 30 Minuten weniger')}${knopf('af-schlaf', 30, '+30 Min', 'Schlaf 30 Minuten mehr')}</div>
    ${tipp(F.tipSchlaf(min, WS.sleepGoal()))}</div>`;
}
const setSleep = (m) => {
  store.updateDay(todayStr(), (d) => { d.sleepMin = F.clampSleep(m); });
  refresh();
};

// ---------- Schritte ----------
const laufer = (n, max) => `calc(${Math.min(100, (n / max) * 100)}% - ${Math.min(1, n / max) * 30}px)`;

function schritte(D) {
  const n = D.steps || 0;
  const ziel = stepGoal();
  const max = Math.max(Math.round((ziel * 1.5) / 250) * 250, n);
  return `<div class="card tile d-zusatz d-schritte"><span class="tl-lab">Schritte</span>
    <div class="af-ring">${ring(n / ziel, { size: 118, stroke: 11, color: 'var(--orange)', label: n.toLocaleString('de-DE'), sub: `von ${ziel.toLocaleString('de-DE')}` })}</div>
    <div class="bahn-laufer"><span class="laufer" style="left:${laufer(n, max)}" aria-hidden="true">🏃</span><input type="range" id="af-schritte" min="0" max="${max}" step="250" value="${n}" aria-label="Schritte heute"></div>
    <div class="btns">${knopf('af-schritte', -1000, '−1.000', '1000 Schritte weniger')}${knopf('af-schritte', 250, '+250', '250 Schritte mehr')}${knopf('af-schritte', 1000, '+1.000', '1000 Schritte mehr')}</div>
    ${tipp(F.tipSchritte(n, ziel))}</div>`;
}
const setSteps = (n) => {
  store.updateDay(todayStr(), (d) => { d.steps = Math.max(0, Math.min(100000, Math.round(n))); });
  refresh();
};

// ---------- Lesen ----------
function lesen(today, D) {
  const book = A.pagesBook(today);
  if (!book) return `<div class="card tile d-zusatz d-lesen"><span class="tl-lab">Lesen</span><p class="muted">Noch kein Buch ausgewählt.</p><div class="btns"><a class="btn sm" href="#/buecher">Buch anlegen</a></div></div>`;
  const n = D.pages || 0;
  const max = Math.max(60, n);
  return `<div class="card tile d-zusatz d-lesen"><span class="tl-lab">Lesen</span><small class="buchtitel">${esc(book.title)}</small>
    <div class="buchbild" aria-hidden="true"><i></i><i></i><b id="af-seiten">${n}</b></div>
    <input type="range" id="af-lesen" min="0" max="${max}" step="1" value="${n}" aria-label="Seiten heute">
    <div class="btns">${knopf('af-lesen', -1, '−1', 'Eine Seite weniger')}${knopf('af-lesen', 1, '+1', 'Eine Seite mehr')}${knopf('af-lesen', 10, '+10', 'Zehn Seiten mehr')}</div>
    ${tipp(F.tipLesen(n))}</div>`;
}
const setPages = (n) => {
  A.recordPages(todayStr(), n);
  refresh();
};

// ---------- Fokus-Uhr ----------
const KEY = 'disziplin.kachelfokus';
const lade = () => {
  try {
    return F.readTimer(localStorage.getItem(KEY));
  } catch {
    return F.timer(25);
  }
};
const merke = (t) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    // ohne Speicher läuft die Uhr nur bis zum Neuladen
  }
  refresh();
};
const uhr = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function fokus() {
  const t = lade();
  const s = F.rest(t, Date.now());
  const laeuft = Boolean(t.endAt) && s > 0;
  return `<div class="card tile d-zusatz d-fokus"><span class="tl-lab">Fokus-Uhr</span>
    <span class="big num" id="af-uhr" role="timer">${uhr(s)}</span>
    <div class="chips-row">${[5, 15, 25, 45].map((m) => `<button class="pill ${t.total === m * 60 ? 'on' : ''}" data-act="af-zeit" data-v="${m}" aria-pressed="${t.total === m * 60}">${m} Min</button>`).join('')}</div>
    <div class="btns"><button class="btn primary" data-act="af-lauf">${laeuft ? 'Pause' : s > 0 && s < t.total ? 'Weiter' : 'Start'}</button><button class="btn" data-act="af-reset">Reset</button></div>
    ${tipp(laeuft ? 'Handy weg. Nur das eine.' : s === 0 ? 'Geschafft. Kurz aufstehen.' : 'Stell die Uhr und fang an.')}</div>`;
}

export const KACHELN = { schlaf: (today) => schlaf(today), schritte: (today, D) => schritte(D), lesen, fokus: () => fokus() };

// ---------- Anfassen ----------
let takt = null;
export function aus() {
  clearInterval(takt);
  takt = null;
}
export function an(root) {
  aus();
  const anfassen = (el) => {
    el.classList.add('ziehend');
    const los = () => el.classList.remove('ziehend');
    window.addEventListener('pointerup', los, { once: true });
    window.addEventListener('pointercancel', los, { once: true });
  };
  const dial = root.querySelector('.dial');
  if (dial) {
    let wert = Number(dial.getAttribute('aria-valuenow'));
    const zeige = (e) => {
      const box = dial.getBoundingClientRect();
      wert = F.dialMinutes(e.clientX - (box.left + box.width / 2), e.clientY - (box.top + (box.height * 100) / 116));
      const p = bogen(wert);
      dial.classList.remove('leer');
      dial.querySelector('.voll').setAttribute('d', p.pfad);
      dial.querySelector('circle').setAttribute('cx', p.x);
      dial.querySelector('circle').setAttribute('cy', p.y);
      dial.querySelector('text').textContent = std(wert);
    };
    dial.onpointerdown = (e) => {
      anfassen(dial);
      dial.setPointerCapture?.(e.pointerId);
      zeige(e);
      dial.onpointermove = zeige;
    };
    dial.onpointerup = () => {
      dial.onpointermove = null;
      setSleep(wert);
    };
    dial.onpointercancel = () => { dial.onpointermove = null; };
    dial.onkeydown = (e) => {
      const d = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15 }[e.key];
      if (!d) return;
      e.preventDefault();
      setSleep(wert + d);
      document.querySelector('.dial')?.focus();
    };
  }
  const schieber = (id, zeige, speichern) => {
    const el = root.querySelector(id);
    if (!el) return;
    el.onpointerdown = () => anfassen(el);
    el.oninput = () => zeige(Number(el.value), Number(el.max));
    el.onchange = () => speichern(Number(el.value));
  };
  schieber('#af-schritte', (n, max) => {
    root.querySelector('.laufer').style.left = laufer(n, max);
    root.querySelector('.d-schritte .ring-c b').textContent = n.toLocaleString('de-DE');
  }, setSteps);
  schieber('#af-lesen', (n) => { root.querySelector('#af-seiten').textContent = n; }, setPages);

  const anzeige = root.querySelector('#af-uhr');
  if (anzeige && lade().endAt) {
    takt = setInterval(() => {
      const t = lade();
      const s = F.rest(t, Date.now());
      anzeige.textContent = uhr(s);
      if (s === 0 && t.endAt) {
        aus();
        buzz([200, 100, 200]);
        merke({ ...t, left: 0, endAt: null });
      }
    }, 500);
  }
}

ACT['af-schlaf'] = (el) => setSleep((nacht(todayStr()) ?? WS.sleepGoal()) + Number(el.dataset.v));
ACT['af-schritte'] = (el) => setSteps((store.getDay(todayStr()).steps || 0) + Number(el.dataset.v));
ACT['af-lesen'] = (el) => setPages((store.getDay(todayStr()).pages || 0) + Number(el.dataset.v));
ACT['af-zeit'] = (el) => merke(F.timer(Number(el.dataset.v)));
ACT['af-lauf'] = () => {
  const t = lade();
  const jetzt = Date.now();
  merke(t.endAt && F.rest(t, jetzt) > 0 ? F.pause(t, jetzt) : F.start(t, jetzt));
};
ACT['af-reset'] = () => merke(F.timer(lade().total / 60));
