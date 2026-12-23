import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import * as sync from '../core/sync.js';
import * as N from '../core/notify.js';
import { MECHANICS } from '../core/defaults.js';
import { setSoundEnabled } from '../lib/sound.js';
import { getOffset, isSimulated, setSimulated, resetClock, todayStr, nowDate, getLearnSpeed, setLearnSpeed, setDayEnd } from '../lib/clock.js';
import { weekType, WD_LONG, fmt, isoWeek } from '../lib/dates.js';
import { esc, copyText } from '../lib/util.js';
import { pageHead, kpis } from './components.js';
import { ACT, refresh } from './nav.js';
import { toast, modal } from './fx.js';
import { authHtml } from './auth.js';
import { icon } from './icons.js';
import { getTheme, setTheme, applyTheme, THEMES } from '../lib/theme.js';
import { FARBEN, getFarbe, setFarbe } from '../lib/farbe.js';
import { saveBackup, backupAgeDays } from './backup.js';
import { listSnapshots, restoreSnapshot, snapshotBeforeAction, lastSnapshotAt, BEFORE_ID } from '../core/snapshots.js';
import { reportError } from '../lib/errlog.js';
import { errorLog, errorLogText, clearErrorLog } from '../lib/errlog.js';
import { VERSION, CHANGES } from '../data/changelog.js';

const sw = (path, on) => `<label class="sw"><input type="checkbox" data-chg="s-set" data-path="${path}" ${on ? 'checked' : ''}><span></span></label>`;
const inp = (path, v, type = 'text', extra = '') => `<input type="${type}" data-chg="s-set" data-path="${path}" value="${esc(v)}" ${extra}>`;
const row = (label, ctrl, hint = '') => `<div class="list-item"><div class="grow"><b>${label}</b>${hint ? `<br><small>${hint}</small>` : ''}</div><div style="width:${ctrl.includes('type="checkbox"') ? 'auto' : ctrl.includes('type="time"') ? '150px' : '130px'}">${ctrl}</div></div>`;

const TOOLS = 'disziplin.devtools';
function toolsVisible() {
  if (isSimulated() || import.meta.env.DEV || import.meta.env.MODE === 'e2e') return true;
  try {
    return localStorage.getItem(TOOLS) === '1';
  } catch {
    return false;
  }
}

export default {
  route: 'settings',
  live: false,
  mount(view) {
    fillSnaps(view.querySelector('#snaps'));
  },
  render() {
    const S = store.getSettings();
    const meta = store.getMeta();
    const today = todayStr();
    const wt = weekType(today, S.weekFlip);
    const st = sync.syncStatus();
    const perm = N.permission();
    const nowD = nowDate();
    return `${pageHead('Mehr', 'Einstellungen und Admin')}
    ${kpis([
      { label: 'Aufstehen', value: nowD.getDay() % 6 === 0 ? S.wake.we : S.wake.wk, sub: 'heute' },
      { label: 'Lernziel', value: nowD.getDay() % 6 === 0 ? S.learnTarget.we : S.learnTarget.wk, sub: 'Minuten heute' },
      { label: 'Wasser', value: (S.waterGoal / 1000).toString().replace('.', ','), sub: 'Liter am Tag' },
      { label: 'Version', value: VERSION, sub: 'dieser App' },
    ])}
    <div class="card"><h2>Design</h2>${row('Darstellung', `<select data-chg="s-set" data-path="theme">${THEMES.map(([v, l]) => `<option value="${v}" ${getTheme() === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`, 'Gilt nur für dieses Gerät')}${row('Farbe', `<select data-chg="s-set" data-path="farbe" aria-label="Farbe">${FARBEN.map(([v, l]) => `<option value="${v}" ${getFarbe() === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`, 'Dieselben Farben wie bei JARVIS')}</div>
    <div class="card"><h2>Ton und Name</h2>
      ${row('Name', inp('name', S.name, 'text', 'maxlength="30" autocomplete="given-name"'))}
      ${row('Harter Ton', sw('hardTone', S.hardTone), 'Zweite, härtere Erinnerung und "Du Versager" bei einem verpassten Tag. Mit Vornamen.')}
      ${row('Töne', sw('sound', S.sound), 'Kleine Töne beim Abhaken')}
      ${row('Nachrichten im Abendcheck', sw('newsCard', S.newsCard), 'Zeigt vor dem Gebet bis zu fünf Schlagzeilen des Tages von tagesschau.de. Braucht Internet.')}</div>
    <div class="card"><h2>Zeiten</h2>
      ${row('Aufstehen Mo–Fr', inp('wake.wk', S.wake.wk, 'time'))}${row('Aufstehen Wochenende', inp('wake.we', S.wake.we, 'time'))}
      ${row('Abendcheck-Richtzeit Mo–Fr', inp('evening.wk', S.evening.wk, 'time'), 'Bis dahin plant die App deine Aufgaben. Gestartet wird der Abendcheck per Knopf, sobald du zu Hause bist.')}${row('Abendcheck-Richtzeit Wochenende', inp('evening.we', S.evening.we, 'time'))}
      ${row('Aufstehen Ferien und Urlaub', inp('wake.fr', S.wake.fr, 'time'))}${row('Abendcheck-Richtzeit Ferien und Urlaub', inp('evening.fr', S.evening.fr, 'time'))}
      ${row('Der Tag endet um', `<select data-chg="s-set" data-path="dayEnd">${[[0, 'Mitternacht'], [60, '01:00'], [120, '02:00'], [180, '03:00'], [240, '04:00']].map(([v, l]) => `<option value="${v}" ${(S.dayEnd || 0) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`, 'Wenn du nach Mitternacht noch wach bist, zählt die Zeit bis dahin noch zum Vortag. Abendcheck, Lernen und Abhaken landen dann im alten Tag.')}
      ${row('Wasserziel (ml)', inp('waterGoal', S.waterGoal, 'number', 'min="500" step="250" inputmode="numeric"'))}
      ${row('Schritte-Ziel', inp('stepGoal', S.stepGoal, 'number', 'min="1000" step="500" inputmode="numeric"'))}
      ${row('Lernziel Mo–Fr (Min)', inp('learnTarget.wk', S.learnTarget.wk, 'number', 'min="10" inputmode="numeric"'))}${row('Lernziel Wochenende (Min)', inp('learnTarget.we', S.learnTarget.we, 'number', 'min="10" inputmode="numeric"'))}
      ${row('Lesezeit (Min)', inp('readMinutes', S.readMinutes, 'number', 'min="5" inputmode="numeric"'))}
      ${row('Wochenherausforderung: Seiten', inp('weeklyPages', S.weeklyPages, 'number', 'min="10" step="10" inputmode="numeric"'), 'Ziel für die Herausforderung "Seitenfresser"')}
      ${row('Projekt (optional)', inp('project', S.project), 'Eigener Block, z. B. Euro Wellness')}
      ${row('Heimweg von der Schule (Min)', inp('commute', S.commute, 'number', 'min="0" max="120" inputmode="numeric"'), 'Schulschluss plus Heimweg ergibt, wann du zu Hause bist. Bei 15:20 und 40 Minuten: 16:00.')}
      ${row('Selbstverteidigung als Plan-Block', `<select data-chg="s-set" data-path="sdMinutes">${[0, 15, 20, 30].map((v) => `<option value="${v}" ${S.sdMinutes === v ? 'selected' : ''}>${v === 0 ? 'aus' : v + ' Min'}</option>`).join('')}</select>`, 'Standard: aus. Der Plan hat drei Kernaufgaben: Lernen, Sport, Lesen. Hier kannst du einen täglichen Block dazunehmen.')}</div>
    <div class="card"><h2>Wochentyp A/B</h2><p>Diese Woche: <b>Woche ${wt}</b> (KW ${isoWeek(today).week}). Automatisch fortlaufend: KW 47 = A, KW 48 = B, danach abwechselnd.</p>
      <div class="btns"><button class="btn" data-act="s-wt" data-w="A">Diese Woche ist A</button><button class="btn" data-act="s-wt" data-w="B">Diese Woche ist B</button></div>
      <div class="btns"><a class="btn primary" href="#/stundenplan">${icon('calendar', 16)} Stundenplan bearbeiten</a></div></div>
    <div class="card"><h2>Werkstatt</h2><p class="muted">Karteikarten, Klausuren, Projekte, Training, Schlaf, Skills, Review und mehr.</p><div class="btns"><a class="btn primary" href="#/werkstatt">${icon('wrench', 16)} Werkstatt öffnen</a></div></div>
    <div class="card"><h2>Listen &amp; Tagebuch</h2><p class="muted">Routine-Listen, Supplements, Tagebuch und welche Kacheln auf Heute stehen.</p><div class="btns"><a class="btn primary" href="#/alltag">Öffnen</a></div></div>
    <div class="card"><h2>Programm</h2><p class="muted">Tägliche Gewohnheiten in drei Stufen und ein Thema je Monat.</p><div class="btns"><a class="btn primary" href="#/programm">${icon('star', 16)} Programm öffnen</a></div></div>
    <div class="card"><h2>Routinen</h2><p class="muted">Eigene Punkte mit Uhrzeit und Wochentagen, die im Plan stehen.</p><div class="btns"><a class="btn primary" href="#/routinen">${icon('repeat', 16)} Routinen verwalten</a></div></div>
    <div class="card"><h2>Sport pro Wochentag</h2>${WD_LONG.map((d, i) => {
      const sp = S.sport[i] || { type: 'none' };
      return `<div class="list-item" style="flex-wrap:wrap"><div style="width:90px"><b>${d.slice(0, 2)}</b></div><select data-chg="s-set" data-path="sport.${i}.type" style="flex:1" aria-label="Sport am ${d}">${[['gym', 'Gym'], ['jog', 'Joggen'], ...(i === 0 || i === 4 ? [['handball', 'Handball (fest)']] : []), ['custom', 'Eigener Sport'], ['none', 'Frei']].map(([v, l]) => `<option value="${v}" ${sp.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>${sp.type === 'handball' ? `<input type="time" data-chg="s-set" data-path="sport.${i}.start" value="${sp.start || '18:00'}" style="width:96px" aria-label="Beginn am ${d}"><input type="time" data-chg="s-set" data-path="sport.${i}.end" value="${sp.end || '20:00'}" style="width:96px" aria-label="Ende am ${d}">` : ''}${sp.type === 'custom' ? `<div class="row" style="width:100%;margin-top:6px"><input type="text" data-chg="s-set" data-path="sport.${i}.name" value="${esc(sp.name || '')}" placeholder="Was machst du? z. B. Boxen" maxlength="30"><input type="number" data-chg="s-set" data-path="sport.${i}.dur" value="${sp.dur || 60}" min="10" max="240" inputmode="numeric" style="width:90px" aria-label="Minuten"><small style="align-self:center">Min</small></div>` : ''}</div>`;
    }).join('')}
      <p class="muted" style="margin-top:8px">Welche Sportart an welchem Tag dran ist, steht hier. Die Uhrzeiten legst du jeden Tag selbst fest. Bei "Eigener Sport" trägst du selbst ein, was du machst (zum Beispiel Boxen) und wie lange. Er wird wie Joggen flexibel ab der Joggen-Zeit eingeplant. Handball gibt es nur Montag und Freitag, mit je 20 Minuten Hin- und Rückweg.</p>
      ${row('Zeiten automatisch vorschlagen', sw('autoSportTimes', S.autoSportTimes), 'Aus (Standard): Du trägst Beginn, Dauer und Fahrzeit des Trainings selbst im Dialog „Dein Tag“ ein. An: Die App schlägt Zeiten vor (Gym ab der Uhrzeit unten, Handball fest).')}
      ${row('Gym-Dauer inkl. Hin- und Rückweg (Min), nur bei automatischen Zeiten', inp('sportDur.gym', S.sportDur.gym, 'number', 'inputmode="numeric"'))}${row('Gym frühestens ab', inp('gymEarliest', S.gymEarliest, 'time'), 'Gym liegt immer abends')}
      ${row('Joggen-Dauer (Min)', inp('sportDur.jog', S.sportDur.jog, 'number', 'inputmode="numeric"'))}${row('Joggen frühestens ab', inp('sportEarliest', S.sportEarliest, 'time'))}</div>
    <div class="card"><h2>Motivation: ausprobieren</h2><p class="muted" style="margin-bottom:6px">Schalte an und aus, was dir gefällt. Die App protokolliert, was du nutzt (Woche-Ansicht).</p>${MECHANICS.map((m) => row(m.name, sw('mechanics.' + m.id, S.mechanics[m.id]), m.desc)).join('')}</div>
    <div class="card"><h2>Lernen</h2>
      ${row('Thema mindestens (Tage)', inp('topicDays.min', S.topicDays.min, 'number', 'min="1" inputmode="numeric"'), 'So viele Lerntage am Stück bleibt ein Thema dran, bevor die App wechseln darf. Bei 3 lernst du ein Thema mindestens drei Tage hintereinander.')}${row('Thema höchstens (Tage)', inp('topicDays.max', S.topicDays.max, 'number', 'min="2" inputmode="numeric"'), 'So lange bleibt ein Thema höchstens am Stück dran, auch wenn du es noch nicht sicher kannst. Danach kommt das nächste Thema.')}
      ${row('Begründungen pro Woche', inp('maxExcuses', S.maxExcuses, 'number', 'min="0" max="7" inputmode="numeric"'))}
      <div class="btns"><a class="btn" href="#/import">Inhalte importieren</a><a class="btn" href="#/buecher">Bücher</a><a class="btn" href="#/hausaufgaben">Hausaufgaben</a></div></div>
    <div class="card"><h2>Fokus und Benachrichtigungen</h2>
      ${row('Kurzbefehl-Name (iPhone)', inp('focusShortcut', S.focusShortcut), 'Muss genau so in der Kurzbefehle-App heißen')}
      <p style="margin-top:8px">Status: <b>${perm === 'granted' ? 'erlaubt' : perm === 'denied' ? 'blockiert' : perm === 'unsupported' ? 'nicht unterstützt' : 'noch nicht gefragt'}</b>${N.isIOS() && !N.isStandalone() ? '<p class="warn">Auf dem iPhone gehen Benachrichtigungen nur, wenn die App zum Homescreen hinzugefügt und von dort geöffnet ist (iOS 16.4 oder neuer).</p>' : ''}</p>
      <div class="btns"><button class="btn" data-act="s-notif">${icon('bell', 16)} Erlauben</button><button class="btn" data-act="s-push">Push aktivieren</button><button class="btn" data-act="s-test">Test-Erinnerung</button></div>
      <p style="margin-top:8px">Push bei geschlossener App: <b>${N.serverPushOn() ? 'aktiv' : 'noch nicht aktiviert'}</b></p>
      <details style="margin-top:8px"><summary>Was geht auf iOS, was nicht?</summary><p class="muted" style="margin-top:6px">Push geht auf dem iPhone nur, wenn die App zum Homescreen hinzugefügt ist und von dort geöffnet wird (iOS 16.4 oder neuer). Dann: Erlauben tippen, danach Push aktivieren. Meldungen haben dort keine Knöpfe, Tippen öffnet die App. Eine Zustellung auf die Minute ist nicht garantiert. Eine echte App-Sperre geht erst mit einer nativen App.</p></details></div>
    <div class="card"><h2>Cloud-Sync</h2>
      <p>${sync.cloudConfigured ? (st.user ? `Angemeldet als <b>${esc(st.user)}</b>. Status: ${st.state}${st.error ? ' · ' + esc(st.error) : ''}` : 'Nicht angemeldet.') : '<b>Nicht eingerichtet.</b> Die App läuft nur lokal auf diesem Gerät. Siehe README, Abschnitt Supabase.'}</p>
      ${sync.cloudConfigured ? `<div class="btns">${st.user ? '<button class="btn" data-act="s-sync">Jetzt synchronisieren</button><button class="btn danger" data-act="s-logout">Abmelden</button>' : '<button class="btn primary" data-act="s-login">Anmelden</button>'}</div>` : ''}</div>
    <div class="card"><h2>Daten</h2>
      <p>${backupAgeDays() === null ? '<b>Noch keine Sicherung gespeichert.</b>' : `Letzte Sicherung: <b>${backupAgeDays() === 0 ? 'heute' : `vor ${backupAgeDays()} ${backupAgeDays() === 1 ? 'Tag' : 'Tagen'}`}</b>`}${backupAgeDays() === null || backupAgeDays() >= 7 ? ' <span class="chip" style="--c:#e8b04a">fällig</span>' : ''}</p>
      <div class="btns"><button class="btn" data-act="s-export">Sicherung speichern</button><button class="btn" data-act="s-import">Sicherung laden</button></div>
      ${A.simLeftovers() ? '<p class="warn">Es gibt Reste einer früheren Simulation in deinen echten Daten.</p><div class="btns"><button class="btn" data-act="s-simclean">Simulationsreste ansehen</button></div>' : ''}
      <div class="btns"><button class="btn" data-act="s-demo">Testdaten laden</button><button class="btn danger" data-act="s-fresh">Sauber neu starten</button></div></div>
    <div class="card"><h2>Automatische Sicherung</h2>
      <p class="muted" style="margin-top:4px">Jeden Tag wird dein Stand auf diesem Gerät gesichert, die letzten 7 Tage bleiben. Vor jeder Wiederherstellung wird der aktuelle Stand extra abgelegt.</p>
      <div id="snaps"><p class="muted">Lädt ...</p></div></div>
    <div class="card"><h2>Fehlerprotokoll</h2><p class="muted">${errorLog().length ? `${errorLog().length} Einträge auf diesem Gerät.` : 'Keine Fehler auf diesem Gerät.'}</p>
      ${errorLog().length ? '<div class="btns"><button class="btn" data-act="s-errlog">Ansehen und kopieren</button><button class="btn" data-act="s-errclear">Leeren</button></div>' : ''}</div>
    ${toolsVisible() ? `<div class="card"><h2>Test-Werkzeuge</h2>
      <p class="muted">Die Simulation läuft in einer <b>getrennten Kopie</b> deiner Daten. Simulierte Tage landen nie in deinen echten Daten und nicht in der Cloud, Erinnerungen per Push werden in dieser Zeit nicht verschickt. „Echte Zeit“ verwirft die Kopie mit allen simulierten Tagen.</p>
      ${isSimulated() ? '<p class="warn">Testmodus aktiv: Du siehst gerade die Kopie, nicht deine echten Daten.</p>' : ''}
      <label class="f">Datum und Uhrzeit simulieren</label><div class="row"><input type="date" id="sim-d" value="${todayStr()}"><input type="time" id="sim-t" value="${String(nowD.getHours()).padStart(2, '0')}:${String(nowD.getMinutes()).padStart(2, '0')}"></div>
      <div class="btns"><button class="btn" data-act="s-sim">Setzen</button><button class="btn" data-act="s-simreset">Echte Zeit</button></div>
      ${isSimulated() ? `<label class="f">Lernzeit-Beschleuniger</label><select data-chg="s-set" data-path="learnSpeed">${[1, 10, 60].map((v) => `<option value="${v}" ${getLearnSpeed() === v ? 'selected' : ''}>×${v}${v === 60 ? ' (1 Sekunde = 1 Minute)' : ''}</option>`).join('')}</select>
      <small>Wirkt nur im Testmodus, also nur in der Kopie.</small>` : '<p class="muted" style="margin-top:8px">Der Lernzeit-Beschleuniger steht nur im Testmodus zur Verfügung.</p>'}
      <div class="btns"><button class="btn sm" data-act="s-toolsoff">Werkzeuge ausblenden</button></div></div>` : ''}
    <div class="card"><h2>Was ist neu</h2><p class="muted">Version ${VERSION}</p><ul style="margin:8px 0 0 18px;padding:0">${CHANGES[0].items.map((x) => `<li style="margin-top:4px">${esc(x)}</li>`).join('')}</ul>
      <div class="btns"><button class="btn sm" data-act="s-changes">Alle Änderungen</button></div></div>
    <p class="muted" style="text-align:center;margin-top:16px;font-size:12px;user-select:none" data-act="s-ver">Disziplin v${VERSION} · Start ${esc(meta.startDate || '')}</p>`;
  },
};

// Zulässige Bereiche. Ungültige Eingaben (leer, 0, Buchstaben) würden sonst den Plan zerstören.
const RANGES = {
  waterGoal: [500, 10000], stepGoal: [1000, 30000], 'learnTarget.wk': [10, 600], 'learnTarget.we': [10, 600], readMinutes: [5, 180], weeklyPages: [10, 2000],
  'sportDur.gym': [30, 180], commute: [0, 120], 'sportDur.jog': [15, 180], 'topicDays.min': [1, 30], 'topicDays.max': [2, 60], maxExcuses: [0, 7],
};
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function onChange(el) {
  const raw = el.dataset.path;
  const path = raw.split('.');
  if (raw === 'farbe') {
    setFarbe(el.value);
    applyTheme();
    return;
  }
  if (raw === 'theme') {
    setTheme(el.value);
    return;
  }
  if (raw === 'learnSpeed') {
    setLearnSpeed(Number(el.value));
    document.dispatchEvent(new Event('app-refresh'));
    return;
  }
  let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
  const bad = (msg) => {
    toast(msg, { kind: 'warn' });
    document.dispatchEvent(new Event('app-refresh'));
  };
  if (el.type === 'number') {
    const r = RANGES[raw];
    if (el.value === '' || !Number.isFinite(v)) return bad('Das ist keine gültige Zahl. Der alte Wert bleibt.');
    if (r && (v < r[0] || v > r[1])) return bad(`Erlaubt sind ${r[0]} bis ${r[1]}. Der alte Wert bleibt.`);
  }
  if (/^sport\.\d\.dur$/.test(raw) && (!Number.isFinite(v) || v < 10 || v > 240)) return bad('Erlaubt sind 10 bis 240 Minuten. Der alte Wert bleibt.');
  if (raw === 'name') v = String(v).trim().slice(0, 30);
  if (/^sport\.\d\.name$/.test(raw)) v = String(v).trim().slice(0, 30);
  if (el.type === 'time' && !TIME_RE.test(el.value)) return bad('Bitte eine Uhrzeit eintragen. Der alte Wert bleibt.');
  if (el.tagName === 'SELECT' && !isNaN(Number(v)) && ['sdMinutes', 'dayEnd'].includes(raw)) v = Number(v);
  if (raw === 'topicDays.max' && v < store.getSettings().topicDays.min) return bad('Das Maximum darf nicht kleiner sein als das Minimum.');
  if (raw === 'topicDays.min' && v > store.getSettings().topicDays.max) return bad('Das Minimum darf nicht größer sein als das Maximum.');
  const hb = path[0] === 'sport' && (path[2] === 'start' || path[2] === 'end');
  if (hb) {
    const sp = store.getSettings().sport[path[1]] || {};
    const start = path[2] === 'start' ? v : sp.start;
    const end = path[2] === 'end' ? v : sp.end;
    if (start && end && start >= end) return bad('Das Ende muss nach dem Beginn liegen.');
  }
  store.updateSettings((s) => {
    let o = s;
    for (let i = 0; i < path.length - 1; i++) o = o[path[i]] = o[path[i]] ?? {};
    o[path[path.length - 1]] = v;
  });
  setSoundEnabled(store.getSettings().sound);
  if (raw === 'dayEnd') {
    setDayEnd(store.getSettings().dayEnd);
    document.dispatchEvent(new Event('app-refresh'));
  }
  if (el.tagName === 'SELECT' && path[0] === 'sport') document.dispatchEvent(new Event('app-refresh'));
}

ACT['s-wt'] = (el) => {
  const today = todayStr();
  const S = store.getSettings();
  const want = el.dataset.w;
  const cur = weekType(today, S.weekFlip);
  if (cur !== want) store.updateSettings((s) => (s.weekFlip = !s.weekFlip));
  toast(`Diese Woche ist jetzt Woche ${want}.`, { kind: 'good' });
  document.dispatchEvent(new Event('app-refresh'));
};
ACT['s-notif'] = async () => {
  const p = await N.requestPermission();
  toast(p === 'granted' ? 'Benachrichtigungen erlaubt.' : 'Nicht erlaubt: ' + p, { kind: p === 'granted' ? 'good' : 'warn' });
  document.dispatchEvent(new Event('app-refresh'));
};
ACT['s-test'] = async () => {
  toast('Schon getrunken? Test-Erinnerung.', { kind: 'info', actions: [{ label: '+250 ml', run: () => A.addWater(todayStr(), 250) }] });
  if (N.permission() === 'granted') {
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification('Nils.', { body: 'Test: So sehen Erinnerungen aus.', icon: './icons/icon-192.png' });
    } catch (e) {
      toast('Systemmeldung nicht möglich: ' + e.message, { kind: 'warn' });
    }
  }
};
ACT['s-push'] = async () => {
  try {
    await N.enableServerPush();
    await N.syncReminders();
    toast('Push ist aktiv. Erinnerungen kommen jetzt auch bei geschlossener App.', { kind: 'good', ms: 5000 });
    document.dispatchEvent(new Event('app-refresh'));
  } catch (e) {
    toast(e.message || String(e), { kind: 'hard', ms: 6000 });
  }
};
ACT['s-sync'] = () => sync.syncNow().then(() => toast('Synchronisiert.', { kind: 'good' }));
ACT['s-logout'] = async () => {
  await sync.signOut();
  location.reload();
};
ACT['s-login'] = () => {
  document.getElementById('app').innerHTML = authHtml();
};
ACT['s-export'] = async () => {
  if (await saveBackup()) document.dispatchEvent(new Event('app-refresh'));
};
let verTaps = [];
ACT['s-ver'] = () => {
  // Fünfmal schnell auf die Versionsnummer tippen blendet die Test-Werkzeuge ein oder aus.
  const now = Date.now();
  verTaps = [...verTaps.filter((t) => now - t < 3000), now];
  if (verTaps.length < 5) return;
  verTaps = [];
  const on = !toolsVisible();
  try {
    if (on) localStorage.setItem(TOOLS, '1');
    else localStorage.removeItem(TOOLS);
  } catch (e) {
    toast('Konnte nicht gespeichert werden: ' + e.message, { kind: 'warn' });
  }
  toast(on ? 'Test-Werkzeuge eingeblendet (ganz unten).' : 'Test-Werkzeuge ausgeblendet.', { kind: 'info' });
  document.dispatchEvent(new Event('app-refresh'));
};
ACT['s-toolsoff'] = () => {
  if (isSimulated()) return toast('Erst „Echte Zeit“ wählen, dann ausblenden.', { kind: 'warn' });
  try {
    localStorage.removeItem(TOOLS);
  } catch (e) {
    toast('Konnte nicht gespeichert werden: ' + e.message, { kind: 'warn' });
  }
  document.dispatchEvent(new Event('app-refresh'));
};
ACT['s-errlog'] = () => {
  const txt = errorLogText();
  modal(`<h2>Fehlerprotokoll</h2><p class="muted">Nur auf diesem Gerät. Kopieren und an Claude schicken, wenn etwas hakt.</p><textarea readonly style="min-height:240px;font-size:12px;font-family:ui-monospace,monospace">${esc(txt)}</textarea><div class="btns"><button class="btn primary" id="cp">Kopieren</button><button class="btn" data-close>Schließen</button></div>`, {
    onMount: (m) => m.querySelector('#cp').addEventListener('click', async () => toast((await copyText(txt)) ? 'Kopiert.' : 'Kopieren ging nicht, bitte markieren und manuell kopieren.', { kind: 'info' })),
  });
};
ACT['s-errclear'] = () => {
  clearErrorLog();
  document.dispatchEvent(new Event('app-refresh'));
};
ACT['s-changes'] = () => {
  modal(`<h2>Änderungen</h2>${CHANGES.map((c) => `<h3 style="margin-top:12px">${esc(c.version)} · ${esc(c.date)}</h3><ul style="margin:6px 0 0 18px;padding:0">${c.items.map((x) => `<li style="margin-top:4px">${esc(x)}</li>`).join('')}</ul>`).join('')}<div class="btns"><button class="btn primary" data-close>Schließen</button></div>`);
};
ACT['s-simclean'] = () => showSimCleanup();
export function showSimCleanup() {
  const f = A.simLeftovers();
  if (!f) return toast('Keine Simulationsreste gefunden.', { kind: 'good' });
  const lines = [
    f.days.length ? `${f.days.length} Tag${f.days.length === 1 ? '' : 'e'} in der Zukunft (${f.days.slice(0, 4).join(', ')}${f.days.length > 4 ? ' …' : ''})` : '',
    f.excuses.length ? `${f.excuses.length} Begründung(en) ab heute` : '',
    f.alerts ? `${f.alerts} Hinweis(e) zu verpassten Tagen ab heute` : '',
    f.points ? `${f.points} Punkte aus der Zukunft` : '',
    f.rec ? 'ein Wiedereinstieg, der sich auf einen Tag ab heute bezieht' : '',
    f.lastAhead ? 'der Verarbeitungsstand steht in der Zukunft (dadurch würden verpasste Tage nicht erkannt)' : '',
  ].filter(Boolean);
  modal(`<h2>Simulationsreste</h2><p>Vor Version 1.1 schrieb die Test-Uhr in deine echten Daten. Gefunden:</p><ul style="margin:8px 0 0 18px;padding:0">${lines.map((l) => `<li style="margin-top:4px">${esc(l)}</li>`).join('')}</ul>
    <p class="muted" style="margin-top:10px">Aufräumen entfernt genau diese Einträge, auch in der Cloud. Alles bis gestern bleibt unverändert. Speichere vorher eine Sicherung.</p>
    <div class="btns"><button class="btn" id="bk">Erst Sicherung speichern</button><button class="btn danger" id="go">Aufräumen</button><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (m, close) => {
      m.querySelector('#bk').addEventListener('click', () => saveBackup());
      m.querySelector('#go').addEventListener('click', () => {
        A.cleanSimLeftovers();
        close();
        toast('Simulationsreste entfernt.', { kind: 'good' });
        document.dispatchEvent(new Event('app-refresh'));
      });
    },
  });
}
ACT['s-import'] = () => {
  const f = document.createElement('input');
  f.type = 'file';
  f.accept = 'application/json';
  f.onchange = async () => {
    try {
      const obj = JSON.parse(await f.files[0].text());
      if (!obj || obj.app !== 'nils-disziplin' || !obj.data) throw new Error('Keine gültige Sicherung.');
      await snapshotBeforeAction('Stand vor dem Laden einer Sicherung');
      store.importAll(obj);
      toast('Sicherung geladen.', { kind: 'good' });
    } catch (e) {
      toast(e.message, { kind: 'hard' });
    }
  };
  f.click();
};
ACT['s-demo'] = () => {
  if (!confirm(sync.isLoggedIn() ? 'ACHTUNG: Du bist angemeldet. Testdaten ersetzen ALLE deine Daten, auch in der Cloud, auf allen Geräten. Wirklich?' : 'Testdaten laden? Alle bisherigen Daten werden ersetzt.')) return;
  snapshotBeforeAction('Stand vor den Testdaten');
  A.loadDemoData();
  toast('Testdaten geladen: 14 Tage Verlauf, zwei Bücher.', { kind: 'good' });
  location.hash = '#/heute';
};
ACT['s-fresh'] = () => {
  if (!confirm(sync.isLoggedIn() ? 'ACHTUNG: Du bist angemeldet. Das löscht alle Tage, Streak, Punkte und Bücher auch in der Cloud, auf allen Geräten. Einstellungen und Stundenplan bleiben. Wirklich?' : 'Wirklich alles löschen und sauber neu starten? (Einstellungen und Stundenplan bleiben)')) return;
  snapshotBeforeAction('Stand vor „Sauber neu starten“');
  A.startFresh();
  location.hash = '#/heute';
};
ACT['s-sim'] = () => {
  const d = document.getElementById('sim-d').value;
  const t = document.getElementById('sim-t').value;
  if (!d || !t) return;
  setSimulated(d, t);
  location.hash = '#/heute';
  location.reload();
};
ACT['s-simreset'] = () => {
  resetClock();
  location.reload();
};

// ---------- Automatische Sicherung: Liste und Wiederherstellen ----------
const fmtAt = (at) => new Date(at).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
async function fillSnaps(el) {
  if (!el) return;
  if (store.inSandbox()) {
    el.innerHTML = '<p class="warn">Testmodus: Hier gibt es keine Sicherungen. Sie gehören zu deinen echten Daten.</p>';
    return;
  }
  try {
    const list = await listSnapshots();
    const last = lastSnapshotAt();
    el.innerHTML = `${last ? `<p>Letzte Sicherung: <b>${fmtAt(last)}</b></p>` : '<p class="warn"><b>Es gibt noch keine automatische Sicherung.</b></p>'}
      ${list.map((r) => `<div class="list-item"><div class="grow"><b>${r.id === BEFORE_ID ? 'Stand vor der letzten Aktion' : esc(r.id)}</b><br><small>${fmtAt(r.at)} · ${r.days} Tage, ${r.keys} Einträge${r.id === BEFORE_ID ? ' · ' + esc(r.label || '') : ''}</small></div><button class="btn sm" data-act="s-restore" data-id="${esc(r.id)}">Wiederherstellen</button></div>`).join('')}`;
  } catch (e) {
    reportError('Sicherungen konnten nicht gelesen werden', e);
    el.innerHTML = '<p class="warn"><b>Die automatische Sicherung ist auf diesem Gerät nicht verfügbar.</b> Speichere deine Sicherung bis dahin von Hand.</p>';
  }
}
ACT['s-restore'] = async (el) => {
  const id = el.dataset.id;
  const msg = `Stand „${id === BEFORE_ID ? 'vor der letzten Aktion' : id}“ wiederherstellen?\n\nDeine Daten werden auf diesen Stand zurückgesetzt, alles, was danach dazukam, verschwindet${sync.isLoggedIn() ? ', auch in der Cloud und auf deinen anderen Geräten' : ''}.\n\nDer jetzige Stand wird vorher gesichert, du kannst also zurück.`;
  if (!confirm(msg)) return;
  try {
    await restoreSnapshot(id);
    toast('Stand wiederhergestellt. Der vorherige Stand liegt unter „Stand vor der letzten Aktion“.', { kind: 'good', ms: 7000 });
    document.dispatchEvent(new Event('app-refresh'));
    await fillSnaps(document.getElementById('snaps'));
  } catch (e) {
    reportError('Wiederherstellen fehlgeschlagen', e, { visible: true });
    toast(e.message || 'Wiederherstellen fehlgeschlagen.', { kind: 'hard' });
  }
};
