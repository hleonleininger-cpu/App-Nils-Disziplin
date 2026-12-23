import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import * as sync from '../core/sync.js';
import * as N from '../core/notify.js';
import { todayStr, nowTs, isSimulated, nowMin, takeSimExpiredNotice, setDayEnd } from '../lib/clock.js';
import { weekdayIdx, fmt, addDays, niceDate } from '../lib/dates.js';
import { DAY_COLORS } from '../data/texts.js';
import { setSoundEnabled } from '../lib/sound.js';
import { esc, nameOf } from '../lib/util.js';
import { ACT, setRefresh } from './nav.js';
import { initFx, modal, toast } from './fx.js';
import { startTastatur } from './tastatur.js';
import { startKommando } from './kommando.js';
import { startTiefe } from './tiefe.js';
import { icon } from './icons.js';
import { authHtml } from './auth.js';
import { showOnboarding } from './onboarding.js';
import heute from './heute.js';
import bock from './bock.js';
import lernen from './lernen.js';
import session from './session.js';
import plan, { onChange as planChange } from './plan.js';
import abend from './abend.js';
import woche from './woche.js';
import settings, { onChange as settingsChange } from './settings.js';
import stundenplan, { onChange as ttChange } from './stundenplan.js';
import routinen from './routinen.js';
import programm from './programm.js';
import alltag from './alltag.js';
import buecher from './buecher.js';
import importScreen from './import.js';
import hausaufgaben from './hausaufgaben.js';
import nachholen from './nachholen.js';
import gestern from './gestern.js';
import './aendern.js';
import { reportError, installGlobalHandlers } from '../lib/errlog.js';
import { backupReminder } from './backup.js';
import { ensureDailySnapshot } from '../core/snapshots.js';
import { showSimCleanup } from './settings.js';
import { shouldAsk, openDaySetup } from './tag.js';
import { checkAlarms } from './alarm.js';
import { dayChecklist, openCount } from '../engine/checklist.js';
import { parseAktion } from '../core/aktion.js';
import { WERKSTATT_SCREENS } from './werkstatt.js';
import './sprache.js';

const SCREENS = Object.fromEntries([heute, bock, lernen, session, plan, abend, woche, settings, stundenplan, buecher, importScreen, hausaufgaben, nachholen, gestern, routinen, programm, alltag, ...WERKSTATT_SCREENS].map((s) => [s.route, s]));
const TABS = [
  ['heute', 'home', 'Heute'],
  ['plan', 'calendar', 'Plan'],
  ['lernen', 'book', 'Lernen'],
  ['woche', 'chart', 'Woche'],
  ['settings', 'gear', 'Mehr'],
];
/** Zusätzliche Ziele in der Seitenleiste: nur am Mac und auf dem iPad quer sichtbar. */
const SEITEN_BREIT = [
  ['programm', 'star', 'Programm'],
  ['alltag', 'check', 'Listen'],
  ['werkstatt', 'wrench', 'Werkstatt'],
  ['hausaufgaben', 'pencil', 'Hausaufgaben'],
  ['karten', 'brain', 'Karteikarten'],
  ['buecher', 'read', 'Bücher'],
  ['klausuren', 'school', 'Klausuren'],
  ['nachholen', 'repeat', 'Nachholen'],
];
const TAB_OF = { alltag: 'heute', bock: 'heute', session: 'lernen', abend: 'heute', stundenplan: 'settings', buecher: 'lernen', import: 'lernen', hausaufgaben: 'heute', nachholen: 'plan', gestern: 'heute', routinen: 'settings', programm: 'heute', werkstatt: 'settings', karten: 'lernen', klausuren: 'settings', projekte: 'settings', training: 'settings', schlaf: 'settings', skills: 'lernen', labor: 'settings', review: 'woche', diagnose: 'settings', sparring: 'lernen' };
const CHANGE = { 'p-cancel': planChange, 's-set': settingsChange, 't-cell': ttChange };

let current = null;
let view = null;
let lastDate = null;

function routeName() {
  return (location.hash.replace(/^#\/?/, '').split('?')[0] || 'heute').toLowerCase();
}

function paintNav() {
  const r = routeName();
  const on = TAB_OF[r] || r;
  const breit = matchMedia('(min-width: 1000px)').matches && SEITEN_BREIT.some(([x]) => x === r);
  document.querySelector('.nav')?.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.x ? a.dataset.x === r : !breit && a.dataset.r === on));
  paintStrip();
}

// Die Leiste oben und die Zahlen an den Reitern: damit nichts untergeht
const STATE_TXT = { done: 'erledigt', running: 'läuft', missed: 'verpasst', late: 'spät!', open: 'offen', unplanned: 'Zeit eintragen' };
function paintStrip() {
  const strip = document.getElementById('strip');
  if (!strip) return;
  const r = routeName();
  const today = todayStr();
  const plan = A.planFor(today);
  const stats = A.statsFor(today);
  const list = dayChecklist(plan, stats.goals, nowMin());
  const hide = ['session', 'abend'].includes(r);
  strip.hidden = hide || store.getMeta().onboarded !== true;
  strip.innerHTML = `<div class="strip-in">${list.items.map((i) => `<button class="sc st-${i.state}" data-act="${i.state === 'unplanned' ? 't-pick' : 'h-early'}" data-k="${i.id}" data-d="${today}" aria-label="${esc(i.label)}: ${STATE_TXT[i.state]}">
      <span class="sc-ic">${i.state === 'done' ? icon('check', 22) : icon(i.id === 'sport' ? 'dumbbell' : 'book', 22)}</span>
      <span class="sc-t"><b>${esc(i.short)}</b><small>${i.state === 'open' && i.time != null ? fmt(i.time) : STATE_TXT[i.state]}</small></span></button>`).join('')}</div>
    ${list.missed.length ? `<div class="strip-miss" data-act="h-strip-miss">${icon('warn', 18)} <b>Verpasst:</b> ${esc(list.missed.slice(0, 2).map((b) => b.title.replace(/^Lernen: /, '')).join(', '))}${list.missed.length > 2 ? ` und ${list.missed.length - 2} mehr` : ''} <u>Ansehen</u></div>` : ''}`;
  // Zahlen an den Reitern und am App-Symbol
  const open = openCount(list);
  const carry = A.carryList().length;
  const badge = (route, n) => {
    const a = document.querySelector(`.nav a[data-r="${route}"]`);
    if (!a) return;
    let b = a.querySelector('.nbadge');
    if (!n) return void b?.remove();
    if (!b) {
      b = document.createElement('span');
      b.className = 'nbadge';
      a.appendChild(b);
    }
    b.textContent = n > 9 ? '9+' : String(n);
  };
  badge('heute', open);
  badge('plan', carry);
  try {
    if (open > 0) navigator.setAppBadge?.(open);
    else navigator.clearAppBadge?.();
  } catch {
    // Badge nicht verfügbar (nur Homescreen-App auf iPhone und Chrome)
  }
}

/** Kurzbefehl-Adresse (#/aktion/...) ausführen und danach die Adresse durch Heute ersetzen, damit ein Neuladen nichts doppelt tut. */
function runAktionHash() {
  const a = parseAktion(location.hash);
  if (!a) return false;
  history.replaceState(null, '', location.pathname + location.search + (a.type === 'mini' ? '#/session?mini=1' : '#/heute'));
  if (a.type === 'wasser') {
    A.addWater(todayStr(), a.ml);
    toast(`${a.ml} ml eingetragen. Heute: ${((store.getDay(todayStr()).water || 0) / 1000).toFixed(2).replace('.', ',')} von ${store.getSettings().waterGoal / 1000} Litern.`, { title: 'Wasser', ms: 4000 });
  } else if (a.type === 'ungueltig') toast(a.grund, { kind: 'warn', title: 'Kurzbefehl', ms: 8000 });
  return true;
}

/** Seiten, die als Kachelraster laufen. Abläufe wie Lektion, Abendcheck und Karteikarten bleiben eine schmale Spalte. */
const DASH_ROUTES = new Set(['woche', 'lernen', 'settings', 'plan', 'werkstatt', 'nachholen', 'hausaufgaben', 'routinen', 'stundenplan', 'buecher', 'gestern', 'programm', 'alltag', 'klausuren', 'projekte', 'training', 'schlaf', 'skills', 'review', 'labor', 'diagnose']);

function render(keepScroll = false) {
  // Nicht neu zeichnen, während in ein Feld getippt wird, sonst sind Fokus und Text weg
  if (keepScroll && (SCREENS[routeName()] || heute) === current && document.activeElement?.matches?.('[data-halten]')) return;
  const y = window.scrollY;
  const r = routeName();
  const scr = SCREENS[r] || heute;
  const prevScreen = current;
  if (scr !== current || !keepScroll) current?.unmount?.();
  current = scr;
  view.classList.toggle('noanim', keepScroll && scr === prevScreen);
  view.dataset.route = r;
  if (DASH_ROUTES.has(r)) view.dataset.dash = '1';
  else delete view.dataset.dash;
  view.innerHTML = scr.render();
  scr.mount?.(view);
  paintNav();
  window.scrollTo(0, keepScroll ? y : 0);
}

function shell() {
  const app = document.getElementById('app');
  app.innerHTML = `<div id="sim" class="sim" hidden></div>${installBanner()}<div id="strip" class="strip" hidden></div><div id="view"></div>
  <nav class="nav">${TABS.map(([r, ic, l]) => `<a href="#/${r}" data-r="${r}">${icon(ic, 22)}<span>${l}</span></a>`).join('')}${SEITEN_BREIT.map(([r, ic, l]) => `<a class="nav-x" href="#/${r}" data-x="${r}">${icon(ic, 20)}<span>${l}</span></a>`).join('')}<button class="nav-cmd" data-act="cmd" aria-label="Befehl oder Seite suchen">${icon('search', 20)}<span>Suche</span></button></nav>`;
  view = document.getElementById('view');
}

function installBanner() {
  let dismissed = false;
  try {
    dismissed = localStorage.getItem('disziplin.installHint') === '1';
  } catch {
    // nicht lesbar: Hinweis einfach zeigen
  }
  if (dismissed || !N.isIOS() || N.isStandalone()) return '';
  return `<div class="card tight" id="inst" style="border-color:var(--accent)"><b>Auf den Homescreen legen</b><p class="muted" style="margin-top:4px">In Safari unten auf Teilen tippen (Quadrat mit Pfeil), dann "Zum Home-Bildschirm". So läuft die App vollbildig und kann Hinweise schicken.</p><div class="btns"><button class="btn sm" data-act="inst-x">Verstanden</button></div></div>`;
}
ACT['inst-x'] = () => {
  try {
    localStorage.setItem('disziplin.installHint', '1');
  } catch (e) {
    reportError('Hinweis-Einstellung konnte nicht gespeichert werden', e);
  }
  document.getElementById('inst')?.remove();
};

// ---------- Hinweise (verpasster Tag, Wiedereinstieg) ----------
function showAlerts() {
  const al = A.pendingAlerts()[0];
  if (!al) return;
  const S = store.getSettings();
  const hard = S.hardTone;
  const name = nameOf(S);
  if (al.type === 'missed') {
    const restore = Math.ceil(al.prev / 2);
    const when = al.date === addDays(todayStr(), -1) ? 'Gestern' : niceDate(al.date);
    modal(`<div class="alert-miss big-msg"><div class="big-ic" style="color:#ff9b99">${icon('warn', 30)}</div><h2>${hard ? `${name ? `${esc(name)}. ` : ''}${when} ist komplett ausgefallen. Du Versager.` : `${name ? `${esc(name)}, ` : ''}${name ? when.charAt(0).toLowerCase() + when.slice(1) : when} ist komplett ausgefallen.`}</h2>
      <p>${al.prev ? `Deine Kette von <b>${al.prev}</b> ${al.prev === 1 ? 'Tag' : 'Tagen'} ist gerissen.` : 'Die Kette ist weg.'}</p>
      ${store.getMeta().comps?.[todayStr()]?.punish ? `<p style="margin-top:8px;color:#ff9b99"><b>Strafe: Heute kommen ${store.getMeta().comps[todayStr()].freeMinus} Minuten Extra-Lernen dazu.</b> Du findest sie im Plan.</p>` : ''}
      <p class="muted" style="margin-top:8px">${hard ? 'Das war es. Aber das hier ist nicht das Ende:' : ''} Mach heute <b>drei Mini-Lektionen</b> ${al.prev ? `und deine Streak steht wieder bei <b>${restore}</b>.` : 'und du bist wieder drin.'}</p>
      <p style="margin-top:8px"><b>Nächster Schritt: Mini-Lektion 1 von 3. Jetzt.</b></p></div>
      <div class="btns"><a class="btn primary big" href="#/session?mini=1" data-close>Mini-Lektion starten</a></div>`, {
      dismissable: false,
      onMount: (m, close) => m.querySelector('a').addEventListener('click', () => A.markAlertSeen(al.id)),
    });
  } else if (al.type === 'restored') {
    modal(`<div class="big-msg"><div class="big-ic">${icon('flame', 30)}</div><h2>Wieder drin.</h2><p>Drei Lektionen geschafft. Deine Streak steht wieder bei <b>${al.value}</b> (vorher ${al.prev}).</p></div><div class="btns"><button class="btn primary big" data-close>Weiter</button></div>`, {
      onMount: (m) => m.querySelector('button').addEventListener('click', () => A.markAlertSeen(al.id)),
    });
  }
}

// ---------- Ticker ----------
function tick1s() {
  document.querySelectorAll('[data-since]').forEach((el) => {
    const el0 = Math.max(0, Math.floor((nowTs() - Number(el.dataset.since)) / 1000));
    const limit = Number(el.dataset.limit || 0);
    let s = el0;
    if (limit) {
      s = limit - el0;
      if (s <= 0) {
        el.textContent = 'Schluss!';
        el.style.color = '#ff8da1';
        if (!window.__freeWarned) {
          window.__freeWarned = true;
          toast('Freizeit aufgebraucht. Schluss, jetzt wird gearbeitet.', { kind: 'hard', ms: 8000 });
        }
        return;
      }
    }
    el.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  });
  const sim = document.getElementById('sim');
  if (sim) {
    sim.hidden = !isSimulated();
    if (isSimulated()) sim.textContent = `Testmodus (Kopie) · ${fmt(nowMin())}`;
  }
}
function tick20s() {
  const t = todayStr();
  if (lastDate && lastDate !== t) {
    A.rollover();
    document.documentElement.style.setProperty('--day', DAY_COLORS[weekdayIdx(t)]);
    setTimeout(showAlerts, 400);
  }
  lastDate = t;
  ensureDailySnapshot();
  N.tickReminders();
  if (current?.live && !document.querySelector('.ziehend')) render(true); // nicht beim Ziehen neu zeichnen
  else paintStrip();
  checkAlarms();
}

export async function start() {
  // Service Worker gleich zu Beginn registrieren, auch vor der Anmeldung (Offline-Hülle, Push)
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register('./sw.js').catch((e) => reportError('Service Worker konnte nicht starten', e));
  }
  installGlobalHandlers();
  document.addEventListener('app-error', (ev) => {
    const msg = ev.detail?.msg || 'Fehler';
    const text = msg === 'Speichern fehlgeschlagen'
      ? 'Deine letzte Änderung ist auf diesem Gerät nicht gespeichert. Speicher voll oder privater Modus? Sicherung speichern und unter Mehr > Fehlerprotokoll nachsehen.'
      : 'Details unter Mehr > Fehlerprotokoll.';
    toast(text, { kind: 'hard', title: msg, ms: 9000 });
  });
  initFx();
  startTastatur();
  startKommando();
  startTiefe();
  if (store.lastSaveFailed()) document.dispatchEvent(new CustomEvent('app-error', { detail: { msg: 'Speichern fehlgeschlagen' } }));
  setSoundEnabled(store.getSettings().sound);
  shell();
  document.documentElement.style.setProperty('--day', DAY_COLORS[weekdayIdx(todayStr())]);

  // Anmeldung
  if (sync.cloudConfigured) {
    await sync.initAuth().catch((e) => reportError('Anmeldung konnte nicht geprüft werden', e));
    let skip = false;
    try {
      skip = localStorage.getItem('disziplin.skipAuth') === '1';
    } catch {
      skip = false;
    }
    if (!sync.isLoggedIn() && !skip) {
      document.getElementById('app').innerHTML = authHtml();
      bindGlobal();
      return;
    }
    if (sync.isLoggedIn()) {
      await Promise.race([sync.syncNow(), new Promise((r) => setTimeout(r, 3500))]);
    }
    sync.startAutoSync();
  }

  bindGlobal();
  setRefresh(() => render(true));
  A.migrateSettings();
  setDayEnd(store.getSettings().dayEnd);
  A.rollover();
  lastDate = todayStr();
  if (store.getMeta().onboarded) runAktionHash();
  render();
  if (!store.getMeta().onboarded) showOnboarding(() => { render(); });
  else {
    showAlerts();
    // Vor allem anderen: Was machst du heute? (nicht, solange ein Hinweis zu einem verpassten Tag offen ist)
    if (!A.pendingAlerts().length && shouldAsk()) openDaySetup();
    setTimeout(() => {
      if (A.simLeftovers()) toast('In deinen echten Daten stecken Reste einer früheren Simulation.', { kind: 'warn', title: 'Simulationsreste', ms: 12000, actions: [{ label: 'Ansehen', run: () => showSimCleanup() }] });
      if (!document.getElementById('ds-ok')) backupReminder(); // nicht gleichzeitig mit dem Auswahl-Dialog
      checkAlarms(); // gleich beim Öffnen prüfen, nicht erst nach 20 Sekunden
      ensureDailySnapshot();
      if (takeSimExpiredNotice()) toast('Die Test-Uhr war noch an und ist jetzt aus. Deine echten Daten wurden nicht verändert.', { kind: 'warn', title: 'Test-Uhr beendet', ms: 10000 });
    }, 1200);
  }

  store.onChange((key) => {
    if (key === 'settings') setSoundEnabled(store.getSettings().sound);
    if (current?.live) {
      clearTimeout(start._t);
      start._t = setTimeout(() => render(true), 40);
    }
  });
  sync.onSyncStatus(() => { if (current?.live) { clearTimeout(start._s); start._s = setTimeout(() => render(true), 60); } });
  window.addEventListener('hashchange', () => { runAktionHash(); render(); });
  document.addEventListener('app-refresh', () => render(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tick20s();
  });
  const syncRem = () => N.syncReminders().catch((e) => reportError('Erinnerungen konnten nicht abgeglichen werden', e));
  syncRem();
  setInterval(syncRem, 10 * 60000);
  // Sofort nach einer Änderung des heutigen Tages oder der Einstellungen abgleichen, damit der Server nichts Veraltetes schickt
  store.onChange((k) => { if (k === '*' || k === 'settings') setDayEnd(store.getSettings().dayEnd); });
  store.onChange((k) => { if (k === '*' || k === 'settings' || k === 'day:' + todayStr()) N.scheduleReminderSync(); });
  A.ensureDefaultBooks();
  setInterval(tick1s, 1000);
  setInterval(tick20s, 20000);
  tick1s();
  setTimeout(() => N.tickReminders(), 1500);

}

let bound = false;
function bindGlobal() {
  if (bound) return;
  bound = true;
  document.addEventListener('click', (e) => {
    N.ackAllOnInteraction();
    const el = e.target.closest('[data-act]');
    if (!el) return;
    // Am iPhone bleibt das Feld beim Tippen auf einen Knopf oft aktiv, dann würde nicht neu gezeichnet
    if (document.activeElement?.matches?.('[data-halten]')) document.activeElement.blur();
    const f = ACT[el.dataset.act];
    if (f) {
      try {
        f(el, e);
      } catch (err) {
        console.error(err);
        toast('Fehler: ' + err.message, { kind: 'hard' });
      }
    }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-chg]');
    if (!el) return;
    CHANGE[el.dataset.chg]?.(el);
  });
}
