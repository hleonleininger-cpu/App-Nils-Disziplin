import * as anfassen from './anfassen.js';
import * as alltag from './alltag.js';
import { tipWasser } from '../engine/anfassen.js';
import { programCard } from './programm.js';
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import * as disc from '../engine/discipline.js';
import { disziplinIndex, indexTrend, tageBisLevel, tageBisRekord } from '../engine/leistung.js';
import { nowMin, nowDate, todayStr, nowTs, getLearnSpeed } from '../lib/clock.js';
import * as sync from '../core/sync.js';
import { addDays, fmt, fmtDur, hm, niceDate } from '../lib/dates.js';
import { esc, pick, nameOf, addressed } from '../lib/util.js';
import { MOTTOS, DAILY_TEASERS } from '../data/texts.js';
import { COLORS, isGame } from '../engine/plan.js';
import { ring, bar } from './components.js';
import { openFocus } from './fokus.js';
import { icon } from './icons.js';
import { ACT, go } from './nav.js';
import { modal, toast } from './fx.js';
import { isIOS } from '../core/notify.js';
import { trackSeen } from './track.js';
import { slotsHtml, lateButton } from './tag.js';
import { editButton } from './aendern.js';
import * as WS from '../core/werkstatt.js';
import * as W from '../engine/werkstatt.js';
import { weekdayIdx } from '../lib/dates.js';

/** Kleine Zeile über dem Hero: wann zuletzt abgeglichen wurde, plus Knopf zum sofortigen Aktualisieren (nur mit Anmeldung). */
function syncLine(st) {
  if (!sync.cloudConfigured || !sync.isLoggedIn()) return '';
  const busy = st.state === 'syncing';
  const ago = st.last ? Math.max(0, Math.round((Date.now() - st.last) / 60000)) : null;
  const when = busy ? 'Gleiche ab ...' : ago == null ? 'Noch nicht abgeglichen' : ago < 1 ? 'Gerade abgeglichen' : `Abgeglichen vor ${ago} Min`;
  return `<div class="row sp" style="margin:8px 0 0"><small class="muted">${when}</small><button class="btn sm ghost" data-act="h-refresh" ${busy ? 'disabled' : ''} aria-label="Aktualisieren">${icon('repeat', 14)} Aktualisieren</button></div>`;
}

export function greeting() {
  const h = nowDate().getHours();
  return h < 5 ? 'Noch wach' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : h < 22 ? 'Guten Abend' : 'Späte Stunde';
}
export const mottoFor = (date) => pick(MOTTOS, date + 'motto');
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function until(minTarget, now) {
  const d = Math.max(0, minTarget - now);
  const h = Math.floor(d / 60);
  const m = Math.ceil(d % 60);
  return h ? `${h}:${String(m === 60 ? 59 : m).padStart(2, '0')} Std` : `${m} Min`;
}

const MORE = 'disziplin.moreOpen';
const moreOpen = () => {
  try {
    return localStorage.getItem(MORE) !== '0';
  } catch {
    return true;
  }
};
document.addEventListener('toggle', (e) => {
  if (!e.target?.classList?.contains('more')) return;
  try {
    localStorage.setItem(MORE, e.target.open ? '1' : '0');
  } catch (err) {
    console.warn('Anzeige nicht gespeichert', err);
  }
}, true);

// ---------- Schnellleiste: sprungfertig und mit Markierung, wo man gerade ist ----------
const RAIL = ['a-jetzt', 'a-wasser', 'a-plan', 'a-taten', 'a-nachholen'];
let railWatch = null;
/** Unterkante der oberen Leiste (inklusive Statusleiste des Geräts) plus etwas Luft: dort soll der Abschnitt beginnen. */
function topOffset() {
  const st = document.getElementById('strip');
  return (st && !st.hidden ? st.getBoundingClientRect().bottom : 0) + 12;
}
function railMark(force) {
  const rail = document.querySelector('.rail');
  if (!rail) return;
  const off = topOffset();
  let cur = force || RAIL[0];
  if (!force) {
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atEnd) cur = [...RAIL].reverse().find((id) => document.getElementById(id)) || cur;
    else for (const id of RAIL) {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= off + 24) cur = id;
    }
  }
  rail.querySelectorAll('button').forEach((b) => {
    const on = b.dataset.t === cur;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
}

function heroHtml(plan, today, S) {
  const now = nowMin();
  const b = plan.current;
  const D = store.getDay(today);
  if (!b) {
    return `<div class="hero" style="--c:#34c98b"><div class="lab">${icon('check', 14)} Alles erledigt</div><h2>Das war's für heute${nameOf(S) ? `, ${esc(nameOf(S))}` : ''}.</h2>
      <div class="sub">Den Abendcheck startest du selbst, sobald du zu Hause bist (reserviert ab ${fmt(plan.eveStart)}). Danach Handy aus und lesen. Freizeit gibt es unten, solange der Tag es hergibt.</div>
      <div class="actions"><button class="btn big" data-act="h-evening">Abendcheck starten</button></div></div>`;
  }
  const lab = b.status === 'running' ? 'Läuft gerade' : b.start > now + 2 ? `Als Nächstes · in ${until(b.start, now)}` : 'Jetzt';
  const color = b.color || COLORS[b.kind] || '#ff6b2c';
  const timeLine = b.kind === 'bock' ? '' : `${fmt(b.start)} – ${fmt(b.end)} · ${fmtDur(b.dur)}`;
  let title = b.title;
  let sub = b.sub || '';
  let actions = '';
  let extra = '';
  const run = b.status === 'running' && !b.fixed;
  const started = D.started?.[b.id];
  const idq = esc(b.id);
  const swap = `<button class="btn" data-act="h-swap">${icon('swap', 16)} Anderes zuerst</button>`;
  switch (b.kind) {
    case 'delay': {
      const dl = (D.delays || []).find((x) => `delay-${x.id}` === b.id);
      title = b.title;
      sub = b.status === 'running' ? `Noch ${until(b.end, now)}. Danach geht es weiter.` : `Ab ${fmt(b.start)}. Der Rest ist nach hinten geschoben.`;
      if (dl) actions = `<button class="btn big" data-act="h-delay-end" data-id="${esc(dl.id)}">Fertig, weiter</button><button class="btn" data-act="h-delay-more" data-id="${esc(dl.id)}">+10 Minuten</button>`;
      break;
    }
    case 'morning':
      if (now < plan.planWake - 5) {
        title = `Aufstehen um ${fmt(plan.planWake)}`;
        sub = `Noch ${until(plan.planWake, now)}.`;
      } else {
        title = 'Aufstehen. Jetzt.';
        sub = now > plan.planWake + 10 ? `Es ist ${fmt(now)}. Der Plan wartet nicht.` : 'Wasser trinken, fertig machen, los.';
      }
      actions = `<button class="btn big" data-act="h-wake">Ich bin wach</button><button class="btn" data-act="h-oversleep">Verschlafen</button>`;
      break;
    case 'school':
      sub = `${b.sub}. ${b.status === 'running' ? 'Noch ' + until(b.end, now) + '.' : 'Los zur Schule.'}`;
      actions = `<button class="btn" data-act="h-cancel" data-id="${idq}">Diese Stunde fällt aus</button>`;
      break;
    case 'travel':
      sub = b.status === 'running' ? 'Unterwegs.' : 'Los, damit du pünktlich bist.';
      break;
    case 'lunch':
      actions = `<button class="btn big" data-act="h-lunch">Ich bin zu Hause</button>`;
      break;
    case 'bock':
      title = addressed(S, 'was jetzt?');
      sub = 'Du entscheidest, der Tag passt sich an. Dein Plan steht direkt darunter.';
      actions = `<button class="btn big" data-act="h-bock">Auswählen</button>`;
      break;
    case 'evening':
      title = 'Abendcheck';
      sub = 'Starte ihn, sobald du zu Hause bist. Rückblick, Abfrage, Vaterunser, eigene Worte. Danach Handy aus.';
      actions = `<button class="btn big" data-act="h-evening">Abendcheck starten</button>`;
      break;
    case 'sport':
      if (b.fixedSport) {
        sub = b.status === 'running' ? 'Läuft gerade. Gib alles.' : `Fester Termin, Beginn ${fmt(b.start)}.`;
        actions = `<button class="btn" data-act="h-skip-fixed" data-id="${idq}">Fällt heute aus</button>`;
        break;
      }
    // eslint-disable-next-line no-fallthrough
    default: {
      if (b.unpicked && b.status !== 'running') {
        actions = `<button class="btn big" data-act="t-pick" data-k="${b.kind === 'read' ? 'read' : 'learn'}" data-d="${today}">Erst auswählen: ${b.kind === 'read' ? 'Welches Buch?' : 'Was lernst du?'}</button>`;
        if (b.kind === 'read') actions += `<button class="btn" data-act="h-start" data-id="${idq}">Trotzdem starten</button>`;
        else actions += `<button class="btn" data-act="h-learn" data-id="${idq}">Mit dem Vorschlag starten</button>`;
      } else if (b.kind === 'learn' && !b.school) {
        actions = `<button class="btn big" data-act="h-learn" data-id="${idq}">${started ? 'Weiterlernen' : 'Lektion starten'}</button>
          <div class="two"><button class="btn" data-act="h-focus">Fokus starten</button><button class="btn" data-act="h-mini">5-Min-Mini</button></div>${swap}${started ? `<button class="btn ghost" data-act="h-unstart" data-id="${idq}">Aus Versehen gestartet</button>` : ''}`;
      } else if (run) {
        const limit = b.kind === 'free' ? b.dur * 60 : 0;
        extra = `<div class="timer" data-since="${started.ts}" ${limit ? `data-limit="${limit}"` : ''}>00:00</div>`;
        actions = `<button class="btn big" data-act="h-done" data-id="${idq}">${b.kind === 'free' ? 'Freizeit beenden' : 'Fertig'}</button>${A.canBackdate(b) ? `<button class="btn" data-act="a-back" data-id="${idq}" data-d="${today}">${icon('clock', 16)} Beginn korrigieren</button>` : ''}<button class="btn ghost" data-act="h-unstart" data-id="${idq}">Aus Versehen gestartet</button>`;
      } else {
        const label = b.kind === 'free' ? 'Freizeit starten' : b.kind === 'sport' ? (isGame(b.title) ? 'Spiel starten' : 'Los geht\'s') : 'Starten';
        actions = `<button class="btn big" data-act="h-start" data-id="${idq}">${label}</button>${b.punish ? '' : `<div class="two">${swap}${b.kind === 'free' ? '' : `<button class="btn" data-act="h-skip" data-id="${idq}">Später</button>`}</div>`}${A.canBackdate(b) ? `<button class="btn ghost" data-act="a-back" data-id="${idq}" data-d="${today}">${icon('clock', 16)} Schon angefangen?</button>` : ''}`;
      }
    }
  }
  return `<div class="hero" style="--c:${color}">
    <div class="lab">${icon(b.icon || 'bolt', 15)} ${lab}</div>
    ${timeLine ? `<div class="time">${timeLine}</div>` : ''}
    <h2>${esc(title)}</h2>
    ${sub ? `<div class="sub">${esc(sub)}</div>` : ''}${extra}
${b.dur > 0 && b.start <= now && now < b.end && !['bock', 'evening', 'morning'].includes(b.kind) ? `<div class="hbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(((now - b.start) / b.dur) * 100)}"><i style="width:${Math.min(100, Math.max(2, ((now - b.start) / b.dur) * 100))}%"></i></div>` : ''}
    <div class="actions">${actions}</div></div>`;
}

/** Morgenbriefing: eine Karte mit dem, was heute wichtig ist. Lässt sich für den Tag wegklicken. */
function briefing(today, D, streak, plan) {
  if (D.briefingOff) return '';
  const projects = WS.getProjects().map((p) => ({ title: p.title, next: W.projectProgress(p).next }));
  const proj = projects.filter((p) => p.next).sort((a, b) => a.next.date.localeCompare(b.next.date))[0] || null;
  const open = store.allHomework().filter((h) => !h.done).length;
  const nowB = plan.current;
  const lines = W.briefingLines({
    today, streak, exam: W.nextExam(WS.getExams(), today), project: proj, cardsDue: WS.srsOverview(today).due, homeworkOpen: open,
    debt: W.sleepDebt(store.allDays(), today, WS.sleepGoal()).debt, weekday: weekdayIdx(today), next: nowB ? `${nowB.title} (${fmt(nowB.start)})` : null,
  });
  return `<div class="card tight brief"><div class="row sp"><b>${icon('bolt', 16)} Briefing</b><button class="btn sm ghost" data-act="h-brief-x" aria-label="Ausblenden">${icon('x', 14)}</button></div>
    ${lines.map((l) => `<p style="margin-top:6px">${esc(l)}</p>`).join('')}<div class="btns" style="margin-top:8px"><a class="btn sm" href="#/werkstatt">Werkstatt</a></div></div>`;
}
ACT['h-brief-x'] = () => {
  store.updateDay(todayStr(), (d) => { d.briefingOff = true; });
  document.dispatchEvent(new Event('app-refresh'));
};

let foldOpen = false;
function timeline(plan) {
  const all = plan.blocks.filter((b) => b.kind !== 'bock' && b.status !== 'skipped' && b.dur > 0);
  // Schon Erledigtes klappt zusammen, damit das, was jetzt und gleich dran ist, oben steht
  const doneN = all.filter((b) => b.status === 'done' || b.status === 'slept').length;
  const fold = doneN > 0 && doneN < all.length;
  const items = fold && !foldOpen ? all.filter((b) => !(b.status === 'done' || b.status === 'slept')) : all;
  return `${fold ? `<button class="tl-fold" data-act="h-fold" aria-expanded="${foldOpen}">${foldOpen ? '▾ Erledigtes ausblenden' : `▸ ${doneN} schon erledigt anzeigen`}</button>` : ''}<div class="tl">${items
    .map((b) => {
      const isNow = plan.current && plan.current.id === b.id;
      const st = b.status === 'done' ? icon('check', 16) : b.status === 'slept' ? icon('moon', 16) : b.status === 'missed' ? `<span class="bad">${icon('x', 16)}</span>` : b.status === 'running' ? icon('play', 14) : '';
      return `<div class="tl-item ${b.status === 'done' || b.status === 'slept' ? 'done' : ''} ${isNow ? 'now' : ''}" style="--c:${b.color}"><div class="t">${fmt(b.start)}</div><div class="n"><b>${esc(b.title)}</b><small>${esc(b.sub || '')}</small>${b.unpicked && b.status === 'pending' ? '<small class="pickme">Wähle aus</small>' : ''}</div>${lateButton(b, plan.date)}${editButton(b, plan.date)}<div class="st ${b.status === 'missed' ? 'bad' : ''}">${st}</div></div>`;
    })
    .join('')}</div>`;
}

// ---------- Energiekern: 3D-Bild des Tages mit Index und Zielen ----------
/** Prognosen aus den letzten zwei Wochen: Tage bis zum nächsten Level und bis zum Kettenrekord. */
function prognose(today, meta, lvl, streak) {
  const days = store.allDays();
  const reihe = Array.from({ length: 14 }, (_, i) => addDays(today, -1 - i)).filter((d) => d >= (meta.startDate || today));
  const schnitt = reihe.length ? reihe.reduce((a, d) => a + (days[d]?.points || 0), 0) / reihe.length : 0;
  return { level: tageBisLevel(lvl.need - lvl.into, schnitt), rekord: tageBisRekord(streak, disc.bestStreak(days, today, meta)) };
}
function indexReihe(today, meta) {
  return Array.from({ length: 21 }, (_, i) => addDays(today, i - 20)).map((d) => {
    const D = store.getDay(d);
    const st = disc.dayStatus(D, d, today, meta);
    const zaehlt = d >= (meta.startDate || today) && st !== 'excused' && st !== 'open';
    return { zaehlt, gelernt: st === 'done', frac: zaehlt ? A.statsFor(d).frac : 0 };
  });
}
function kernHtml({ today, S, meta, plan, stats, frac, waterFrac, D, schmal }) {
  const reihe = indexReihe(today, meta);
  const ix = disziplinIndex(reihe);
  const tr = indexTrend(reihe);
  const an = S.mechanics.goals;
  const zeilen = [...stats.goals.map((g) => ({ label: g.label, text: g.text, frac: g.frac })), { label: 'Wasser', text: `${((D.water || 0) / 1000).toFixed(1).replace('.', ',')} L`, frac: waterFrac }];
  const ringe = zeilen.map((g) => (an ? g.frac : 0).toFixed(3)).join(',');
  const cur = plan.current;
  const pc = Math.round(frac * 100);
  return `<section class="kern" aria-label="Dein Tag im Überblick">
    <div class="kern-buehne" data-kern data-ziele="${ringe}" data-e="${frac.toFixed(3)}">${ring(frac, { size: 150, stroke: 12, color: '#ff7a1a' })}</div>
    <div class="kern-pc"><b>${pc}<i>%</i></b><span>des Tages</span></div>
    <div class="kern-ix"><span class="tl-lab">Disziplin-Index</span><b>${ix ?? '–'}</b><span class="kern-tr ${tr > 0 ? 'auf' : tr < 0 ? 'ab' : ''}">${ix == null ? 'ab deinem ersten Tag' : tr == null ? 'aus den letzten Tagen' : tr === 0 ? 'wie vor einer Woche' : `${tr > 0 ? '▲' : '▼'} ${Math.abs(tr)} zur Vorwoche`}</span></div>
    ${an ? `<button class="kern-ziele" data-act="h-goals" aria-label="Tagesziele ansehen">${zeilen.map((g, i) => `<span class="kz ${g.frac >= 1 ? 'ok' : ''}" style="--z:${ZIEL_FARBEN[i]}"><i></i><b>${g.label}</b><small>${esc(g.text)}</small></span>`).join('')}</button>` : ''}
    <button class="kern-cmd" data-act="cmd" aria-label="Befehl oder Seite suchen">${icon('search', 18)}<kbd>${/Mac|iP/.test(navigator.platform || '') ? '⌘K' : 'Strg K'}</kbd></button>
    ${schmal ? '' : jetztKnopf(cur)}
  </section>`;
}
const jetztKnopf = (cur) => `<button class="kern-jetzt" data-act="h-jump" data-t="a-jetzt"><span class="tl-lab">${cur ? (cur.status === 'running' ? 'Läuft' : 'Als Nächstes') : 'Geschafft'}</span><b>${cur ? esc(cur.title) : 'Alles erledigt'}</b><span aria-hidden="true">›</span></button>`;
const ZIEL_FARBEN = ['#ff7a1a', '#ff3d6e', '#ffd166', '#38bdf8'];
let kernModul = null;
function kernAn() {
  const host = document.querySelector('[data-kern]');
  if (host && kernModul) kernModul.zeigeKern(host, { ziele: host.dataset.ziele.split(',').map(Number), energie: Number(host.dataset.e) });
}
/** Der 3D-Teil lädt erst nach dem ersten Bild. Klappt das nicht, bleibt der einfache Ring stehen. */
function kernLaden() {
  if (kernModul) return kernAn();
  setTimeout(() => import('./kern3d.js').then((m) => { kernModul = m; kernAn(); }).catch((e) => console.warn('3D-Kern nicht verfügbar', e)), 250);
}

export default {
  route: 'heute',
  live: true,
  render() {
    const today = todayStr();
    const S = store.getSettings();
    const meta = store.getMeta();
    const plan = A.planFor(today);
    const stats = A.statsFor(today);
    const streak = A.streakNow();
    const lvl = disc.levelProgress(meta.points);
    const D = store.getDay(today);
    const now = nowMin();
    const doneToday = disc.learnMinutes(D) >= disc.STREAK_MIN;
    const frac = S.mechanics.goals ? stats.frac : (() => { const f = plan.blocks.filter((b) => !b.fixed && b.dur > 0); return f.length ? f.filter((b) => b.status === 'done').length / f.length : 0; })();
    const nf = plan.nextFixed;
    const teaser = pick(DAILY_TEASERS, today + 't');
    const waterFrac = Math.min(1, (D.water || 0) / S.waterGoal);
    const free = plan.free;
    const prog = prognose(today, meta, lvl, streak);
    const miss = A.picksMissing(today);
    const st0 = sync.syncStatus();
    const speed = getLearnSpeed();
    const warn = `${st0.state === 'error' ? `<div class="card tight" style="border-color:var(--bad);margin-top:12px"><b>Sync-Problem</b><div class="muted" style="font-size:13px;margin-top:2px">Deine Daten bleiben auf diesem Gerät und werden später hochgeladen. ${esc(st0.error || '')}</div></div>` : ''}${speed !== 1 ? `<div class="card tight" style="border-color:#e8b04a;margin-top:12px"><b>Test-Beschleuniger ×${speed} aktiv</b><div class="muted" style="font-size:13px;margin-top:2px">Lernzeit zählt auf diesem Gerät schneller. Unter Mehr, Test-Werkzeuge, auf ×1 stellen.</div></div>` : ''}`;
    const rc = A.recoveryInfo();
    const recBanner = rc ? `<div class="card tight" style="border-color:var(--accent);margin-top:12px"><div class="row sp"><div><b>Wiedereinstieg</b><div class="muted" style="font-size:14px;margin-top:2px">Noch ${plural(rc.remaining, 'Mini-Lektion', 'Mini-Lektionen')}, dann bist du bei ${rc.target} (Hälfte von ${rc.prev}).</div></div><a class="btn sm primary" href="#/session?mini=1">Mini-Lektion</a></div></div>` : '';
    // Am Handy steht „Jetzt dran“ ganz oben, über der Kugel.
    const schmal = Boolean(window.matchMedia?.('(max-width: 743px)').matches);
    const hero = `<div class="d-hero" id="a-jetzt">${heroHtml(plan, today, S)}</div>`;
    return `
    <div class="hwrap">
    <div class="top"><div><div class="date">${nameOf(S) ? `<span class="nm">${esc(nameOf(S))}</span> · ` : ''}${niceDate(today)}</div><div class="motto">${esc(mottoFor(today))}</div></div>
      ${S.mechanics.points ? `<div class="pts" data-act="h-points"><b>${meta.points}</b><span class="lvl">${S.mechanics.titles ? disc.titleFor(lvl.level) + ' · ' : ''}Level ${lvl.level}</span></div>` : ''}</div>
    ${syncLine(st0)}${warn}${recBanner}
    ${schmal ? hero : ''}
    ${programCard(today)}
    ${kernHtml({ today, S, D, meta, plan, stats, streak, frac, waterFrac, schmal })}
    ${miss.length ? slotsHtml(today) : ''}
    <div class="dash">
    ${schmal ? '' : hero}
    <div class="stat tile d-level"><span class="tl-lab">Level</span><span class="big">${lvl.level}</span>${bar(lvl.frac)}<span class="lab2">Noch ${lvl.need - lvl.into} Punkte${prog.level ? `, beim jetzigen Tempo etwa ${plural(prog.level, 'Tag', 'Tage')}` : ''}</span></div>
    <div class="stat tile d-streak flame ${S.mechanics.streak ? '' : 'off'}" data-act="h-streak"><span class="tl-lab">Streak</span>${icon('flame', 22)}<span class="big">${S.mechanics.streak ? streak : '–'}</span><span class="lab2">${plural(streak, 'Tag', 'Tage')} Streak${doneToday && S.mechanics.streak ? ' · heute gesichert' : ''}${S.mechanics.streak && streak ? (prog.rekord ? ` · Rekord in ${plural(prog.rekord, 'Tag', 'Tagen')}` : ' · dein Rekord') : ''}</span></div>
    <div class="card tile d-water" id="a-wasser"><div class="row sp"><span class="tl-lab">Wasser</span><small class="num">${((D.water || 0) / 1000).toFixed(2).replace('.', ',')} / ${(S.waterGoal / 1000).toString().replace('.', ',')} L</small></div>
      <div class="water"><button class="glas" data-act="h-water" data-ml="250" aria-label="Glas antippen: 250 ml trinken"><i style="height:${Math.round(waterFrac * 100)}%"></i></button>
      <div class="grow"><div class="btns" style="margin:0"><button class="btn" data-act="h-water" data-ml="250">+250 ml</button><button class="btn" data-act="h-water" data-ml="500">+500 ml</button></div>
      <div class="btns" style="margin-top:8px"><button class="btn sm ghost" data-act="h-water" data-ml="-250" ${(D.water || 0) <= 0 ? 'disabled' : ''}>−250 ml korrigieren</button></div></div></div><small class="tipp">${tipWasser(D.water || 0, S.waterGoal, now)}</small></div>
    ${alltag.KACHEL_NAMEN.filter(([id]) => alltag.sichtbar(id)).map(([id]) => (anfassen.KACHELN[id] || alltag.KACHELN[id])(today, D)).join('')}
    <div class="card planbox d-plan" id="a-plan"><div class="row sp"><h2>Dein Plan heute</h2><div class="row" style="gap:6px"><button class="btn sm" data-act="a-custom" data-d="${today}">+ Punkt</button><a class="btn sm" href="#/plan">Plan</a></div></div>
      <button class="btn" data-act="h-early" style="width:100%;margin:8px 0">Schon erledigt eintragen</button>
      ${timeline(plan)}</div>
    <div class="stat tile d-clock" data-act="h-plan"><span class="tl-lab">Uhr</span>${icon('clock', 22)}<span class="big num" data-clock>${fmt(now)}</span><span class="lab2">${nf ? `${esc(nf.title)} ${fmt(nf.start)}, in ${until(nf.start, now)}` : 'Kein fester Termin mehr'}</span></div>
    <a class="card tile d-carry" id="a-nachholen" href="#/nachholen"><span class="tl-lab">Nachholen</span>${icon('repeat', 22)}<span class="big num">${A.carryList().length}</span><span class="lab2">Liegen geblieben oder auf später verschoben</span></a>
    <div class="card tile d-deeds" id="a-taten"><div class="row sp"><span class="tl-lab">${icon('star', 14)} Gute Taten</span><small class="num">${(D.deeds || []).length} heute</small></div>
      <p class="muted" style="margin:6px 0 8px;font-size:13px">Etwas Gutes getan? Trag es ein. Für die ersten ${disc.POINTS.deedsPerDay} am Tag gibt es je ${disc.POINTS.deed} Punkte.</p>
      ${(D.deeds || []).length ? `<ul class="deeds">${D.deeds.map((x) => `<li><span>${esc(x.text)}</span><button class="btn sm ghost" data-act="h-deed-x" data-id="${esc(x.id)}" aria-label="Entfernen">${icon('x', 14)}</button></li>`).join('')}</ul>` : ''}
      <div class="chips-row">${['Im Haushalt geholfen', 'Zimmer aufgeräumt', 'Jemandem geholfen', 'Müll rausgebracht'].map((t) => `<button class="chip btn-chip" data-act="h-deed-q" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><input type="text" id="deed-t" maxlength="80" placeholder="Etwas anderes ..." aria-label="Gute Tat"><button class="btn" data-act="h-deed-add">Eintragen</button></div></div>
    <div class="card tile d-teaser" data-act="h-teaser"><div class="row sp"><span class="tl-lab">${icon('bulb', 14)} Denkaufgabe des Tages</span><small>Tippen für Lösung</small></div><p style="margin-top:8px">${esc(teaser.q)}</p><p class="ok teaser-a" hidden>${esc(teaser.a)}</p></div>
    </div>
    ${briefing(today, D, streak, plan)}
    <details class="more" ${moreOpen() ? 'open' : ''}><summary>Weiteres für heute <small>Aufgehalten, Freizeit, Gestern</small></summary>
    ${miss.length ? '' : slotsHtml(today)}
    <div class="card tight"><div class="row sp"><div><b>Aufgehalten?</b><div class="muted" style="font-size:13px">Du isst noch oder bist später dran? Sag, wie lange. Der Rest des Tages rückt nach hinten.</div></div><button class="btn sm" data-act="h-delay">Eintragen</button></div></div>
    <div class="cap rare">Selten gebraucht</div>
    <div class="card"><div class="row sp"><h2>Freizeit</h2><small>${free.takenMin ? `${free.takenMin} Min genommen` : 'noch nichts genommen'}${free.pending ? ` · ${free.pending} geplant` : ''}</small></div>
      <p class="muted" style="margin:6px 0 0;font-size:13px">Erst die Aufgaben. Jeder Druck schiebt den Rest des Tages um 15 Minuten nach hinten, aber nur, wenn danach noch alles reinpasst.</p>
      <div class="btns"><button class="btn" data-act="h-free">15 Minuten Freizeit</button><button class="btn" data-act="h-early">Schon erledigt</button></div></div>
    <div class="card"><div class="row sp"><h2>Gestern nachtragen</h2><a class="btn sm" href="#/gestern">Öffnen</a></div>
      <p class="muted" style="margin:6px 0 0;font-size:13px">Lernzeit, Wasser, Aufgaben und den Abendcheck für gestern eintragen, zum Beispiel wenn du nach Mitternacht weitergemacht hast.</p></div>
    <div class="btns"><a class="btn" href="#/hausaufgaben">${icon('pencil', 16)} Hausaufgabe eintragen</a></div>
    <div class="btns"><button class="btn" data-act="h-oversleep">Verschlafen</button><button class="btn" data-act="h-evening">Abendcheck</button></div></details></div>`;
  },
  mount(root) {
    kernLaden();
    anfassen.an(root);
    alltag.an(root);
    trackSeen();
    railWatch = () => railMark();
    window.addEventListener('scroll', railWatch, { passive: true });
    window.addEventListener('resize', railWatch);
    railMark();
  },
  unmount() {
    anfassen.aus();
    window.removeEventListener('scroll', railWatch);
    window.removeEventListener('resize', railWatch);
    railWatch = null;
  },
};

// ---------- Aktionen ----------
const today = () => todayStr();
const blockById = (id) => A.planFor(today()).blocks.find((b) => b.id === id);

ACT['h-wake'] = () => {
  A.confirmWake();
  toast('Der Tag läuft.', { kind: 'good' });
};
ACT['h-oversleep'] = () => {
  const d = nowDate();
  const val = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  modal(
    `<h2>Verschlafen</h2><p class="muted">Wann bist du wirklich aufgestanden? Der Rest des Tages verschiebt sich.</p>
    <label class="f">Aufstehzeit</label><input type="time" id="ov-time" value="${val}">
    <div class="btns"><button class="btn" data-close>Abbrechen</button><button class="btn primary" id="ov-ok">Tag verschieben</button></div>`,
    {
      onMount: (m, close) => {
        m.querySelector('#ov-ok').onclick = () => {
          const t = m.querySelector('#ov-time').value;
          if (!t) return;
          A.setWake(today(), hm(t), true);
          close();
          toast(`Aufgestanden um ${t}. Der Tag ist neu geplant.`, { kind: 'warn' });
        };
      },
    },
  );
};
ACT['h-free'] = () => {
  const r = A.requestFree(today());
  if (r.ok) toast('15 Minuten Freizeit eingeplant. Der Rest rutscht nach hinten.', { kind: 'good' });
  else toast(r.msg, { kind: 'hard', ms: 6500 });
};
ACT['h-lunch'] = () => A.completeLunch();
ACT['h-strip'] = () => go('#/heute');
ACT['h-strip-miss'] = () => go('#/plan');
ACT['h-fold'] = () => {
  foldOpen = !foldOpen;
  document.dispatchEvent(new Event('app-refresh'));
};
ACT['h-delay'] = () => {
  const reasons = ['Esse noch', 'Familie', 'Telefon', 'Bus zu spät', 'Hausarbeit'];
  modal(`<h2>Was hält dich auf?</h2><p class="muted">Der Rest des Tages rückt um die Zeit nach hinten. Wenn dann nicht mehr alles reinpasst, siehst du es im Plan.</p>
    <label class="f">Grund</label><div class="chips-row">${reasons.map((r) => `<button class="chip btn-chip" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>
    <input type="text" id="dl-r" maxlength="60" placeholder="Oder selbst schreiben" aria-label="Grund" style="margin-top:8px">
    <label class="f">Wie lange?</label><div class="chips-row">${A.DELAY_OPTIONS.map((m) => `<button class="chip btn-chip dl-m ${m === 20 ? 'sel' : ''}" data-m="${m}">${m} Min</button>`).join('')}</div>
    <div class="btns"><button class="btn primary" id="dl-ok">Eintragen</button><button class="btn" data-close>Abbrechen</button></div>`, {
    onMount: (m, close) => {
      let mins = 20;
      m.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => (m.querySelector('#dl-r').value = b.dataset.r)));
      m.querySelectorAll('.dl-m').forEach((b) => b.addEventListener('click', () => {
        mins = Number(b.dataset.m);
        m.querySelectorAll('.dl-m').forEach((x) => x.classList.toggle('sel', x === b));
      }));
      m.querySelector('#dl-ok').addEventListener('click', () => {
        const r = A.addDelay(todayStr(), m.querySelector('#dl-r').value, mins);
        if (!r.ok) return toast(r.msg, { kind: 'warn' });
        close();
        const left = A.planFor(todayStr()).overflow;
        toast(left.length ? 'Eingetragen. Nicht mehr alles passt in den Tag, siehst du unter Plan.' : 'Eingetragen. Der Rest ist nach hinten geschoben.', { kind: left.length ? 'warn' : 'good', ms: 5000 });
        document.dispatchEvent(new Event('app-refresh'));
      });
    },
  });
};
ACT['h-delay-end'] = (el) => {
  A.endDelay(todayStr(), el.dataset.id);
  document.dispatchEvent(new Event('app-refresh'));
};
ACT['h-delay-more'] = (el) => {
  A.extendDelay(todayStr(), el.dataset.id, 10);
  document.dispatchEvent(new Event('app-refresh'));
};
const deedDone = (r) => (r.ok ? document.dispatchEvent(new Event('app-refresh')) : toast(r.msg, { kind: 'warn' }));
ACT['h-deed-q'] = (el) => deedDone(A.addDeed(todayStr(), el.dataset.t));
ACT['h-deed-add'] = () => {
  const inp = document.getElementById('deed-t');
  const r = A.addDeed(todayStr(), inp?.value);
  if (r.ok && inp) inp.value = '';
  deedDone(r);
};
ACT['h-deed-x'] = (el) => {
  A.removeDeed(todayStr(), el.dataset.id);
  document.dispatchEvent(new Event('app-refresh'));
};
ACT['h-bock'] = () => go('#/bock');
ACT['h-evening'] = () => go('#/abend');
ACT['h-refresh'] = async () => {
  if (!sync.cloudConfigured || !sync.isLoggedIn()) return;
  await sync.syncNow();
  document.dispatchEvent(new Event('app-refresh'));
  const st = sync.syncStatus();
  toast(st.state === 'error' ? 'Abgleich hat nicht geklappt. Versuch es gleich noch einmal.' : 'Aktualisiert.', { kind: st.state === 'error' ? 'warn' : 'good' });
};
ACT['h-plan'] = () => go('#/plan');
ACT['h-learn'] = (el) => {
  const b = blockById(el.dataset.id);
  if (b && !store.getDay(today()).started?.[b.id]) A.startBlock(today(), b.id);
  go(`#/session?block=${encodeURIComponent(el.dataset.id)}`);
};
ACT['h-mini'] = () => go('#/session?mini=1');
ACT['h-start'] = (el) => A.startBlock(today(), el.dataset.id);
ACT['h-unstart'] = (el) => {
  A.cancelStart(today(), el.dataset.id);
  toast('Start zurückgenommen. Der Block ist wieder offen.', { kind: 'good' });
};
ACT['h-done'] = (el) => {
  const b = blockById(el.dataset.id);
  if (!b) return;
  if (b.kind === 'read') {
    const book = A.currentBook();
    modal(
      `<h2>Wie viele Seiten?</h2><p class="muted">${book ? esc(book.title) + ' (Seite ' + (book.page || 0) + ')' : 'Kein Buch angelegt. Du kannst eins unter Lernen > Bücher hinzufügen.'}</p>
       <label class="f">Gelesene Seiten</label><input type="number" id="pg" min="0" max="500" value="10" inputmode="numeric">
       <div class="btns"><button class="btn primary" id="pg-ok">Fertig</button></div>`,
      { onMount: (m, close) => (m.querySelector('#pg-ok').onclick = () => { const n = Math.max(0, Number(m.querySelector('#pg').value) || 0); close(); A.finishBlock(today(), b, { pages: n }); }) },
    );
  } else if (b.kind === 'free') {
    const st = store.getDay(today()).started?.[b.id];
    const mins = Math.max(1, Math.round((nowTs() - (st?.ts || nowTs())) / 60000));
    A.finishBlock(today(), b, { minutes: mins });
  } else {
    const st = store.getDay(today()).started?.[b.id];
    const elapsed = st ? Math.round((nowTs() - st.ts) / 60000) : null;
    const needs = ['sport', 'sd', 'read', 'project', 'hw', 'comp'].includes(b.kind) || b.school;
    if (needs && elapsed != null && b.dur >= 10 && elapsed < Math.ceil(b.dur * 0.3) && getLearnSpeed() === 1) {
      modal(`<h2>Wirklich schon fertig?</h2><p>Du hast erst <b>${elapsed} Min</b> von geplanten <b>${b.dur} Min</b> gemacht. Disziplin heißt, es durchzuziehen.</p><div class="btns"><button class="btn primary" data-close>Weitermachen</button><button class="btn" id="fin-anyway">Trotzdem fertig</button></div>`, { onMount: (m, close) => (m.querySelector('#fin-anyway').onclick = () => { close(); A.finishBlock(today(), b); }) });
    } else A.finishBlock(today(), b);
  }
};
ACT['h-skip'] = (el) => {
  A.skipBlock(today(), el.dataset.id);
  toast('Verschoben. Fehlendes wird auf die nächsten Tage verteilt.', { kind: 'warn' });
};
ACT['h-skip-fixed'] = (el) => {
  A.skipBlock(today(), el.dataset.id);
  toast('Handball fällt aus. Hol den Sport anders nach.', { kind: 'warn' });
};
ACT['h-cancel'] = (el) => {
  const b = blockById(el.dataset.id);
  if (!b || !b.periods) return;
  const D = store.getDay(today());
  const add = Array.from({ length: b.periods[1] - b.periods[0] + 1 }, (_, i) => b.periods[0] + i);
  A.setCancelled(today(), [...(D.cancelled || []), ...add]);
  toast('Ausfall eingetragen. Neue Vorschläge unter Plan.', { kind: 'good', actions: [{ label: 'Zum Plan', run: () => go('#/plan?day=' + today()) }] });
};
ACT['h-focus'] = () => {
  const S = store.getSettings();
  const cur = A.planFor(today()).current;
  openFocus({ title: cur?.title || 'Fokus', sub: cur?.sub || '', minutes: cur?.dur || S.learnTarget?.wk || 25, color: cur?.color });
  // Auf dem iPhone startet zusätzlich dein Kurzbefehl (Fokus-Modus, Nicht stören).
  if (isIOS()) setTimeout(() => (location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(S.focusShortcut)}`), 400);
};
ACT['h-swap'] = () => {
  const plan = A.planFor(today());
  const cand = plan.blocks.filter((b) => !b.fixed && b.status === 'pending' && b.id !== plan.current?.id && b.kind !== 'bock');
  modal(`<h2>Was zuerst?</h2><p class="muted">Du darfst tauschen. Am Ende muss alles Wichtige trotzdem erledigt sein.</p>
    ${cand.map((b) => `<button class="opt" data-pick="${esc(b.kind)}" data-bid="${esc(b.id)}">${esc(b.title)} <small>· ${fmtDur(b.dur)}</small></button>`).join('') || '<div class="empty">Nichts anderes offen.</div>'}`,
    { onMount: (m, close) => m.addEventListener('click', (e) => { const o = e.target.closest('[data-pick]'); if (o) { A.chooseBock(today(), o.dataset.pick, o.dataset.bid); close(); } }) });
};
ACT['h-jump'] = (el) => {
  const t = document.getElementById(el.dataset.t);
  if (!t) return;
  const d = t.closest('details.more');
  if (d && !d.open) d.open = true;
  railMark(el.dataset.t); // sofort markieren, nicht erst, wenn das Scrollen fertig ist
  const top = el.dataset.t === RAIL[0] ? 0 : Math.max(0, window.scrollY + t.getBoundingClientRect().top - topOffset()); // „Jetzt“ ganz nach oben
  window.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  t.classList.add('flash');
  setTimeout(() => t.classList.remove('flash'), 1200);
};
ACT['h-water'] = (el) => A.addWater(today(), Number(el.dataset.ml));
ACT['h-teaser'] = (el) => {
  const a = el.querySelector('.teaser-a');
  if (a) a.hidden = !a.hidden;
};
ACT['h-streak'] = () => {
  A.trackUsage('streak');
  const meta = store.getMeta();
  const best = disc.bestStreak(store.allDays(), today(), meta);
  modal(`<h2>Streak</h2><p>Ein Tag zählt ab <b>${disc.STREAK_MIN} Minuten</b> Lernen (Lektionen, Hausaufgaben). Aktuell: <b>${A.streakNow()}</b>. Rekord: <b>${best}</b>.</p>
    <p class="muted" style="margin-top:8px">Kein Tag fällt ohne Grund aus. Ohne Lernzeit und ohne akzeptierte Begründung am gleichen Tag reißt die Kette.</p><div class="btns"><a class="btn primary" href="#/woche" data-close>Wochenrückblick</a><button class="btn" data-act="a-learnfix" data-d="${today()}" data-close>Lernzeit heute korrigieren</button></div>`);
};
ACT['h-points'] = () => {
  A.trackUsage('points');
  const meta = store.getMeta();
  const S = store.getSettings();
  const l = disc.levelProgress(meta.points);
  modal(`<h2>Punkte und Level</h2><p>${meta.points} Punkte. Level ${l.level}${S.mechanics.titles ? ' · ' + disc.titleFor(l.level) : ''}.</p><div style="margin:8px 0">${bar(l.frac)}</div><small>${l.into} / ${l.need} bis Level ${l.level + 1}</small>
    <hr><h3>Zuletzt</h3>${meta.pointsLog.slice(-8).reverse().map((p) => `<div class="list-item"><div class="grow">${esc(p.why)}</div><b>+${p.n}</b></div>`).join('') || '<div class="empty">Noch nichts.</div>'}`);
};
ACT['h-goals'] = () => {
  A.trackUsage('goals');
  const st = A.statsFor(today());
  modal(`<h2>Tagesziele</h2>${st.goals.map((g) => `<div class="list-item">${icon(g.icon, 20)}<div class="grow"><b>${g.label}</b><br><small>${g.text}</small></div>${g.frac >= 1 ? icon('check', 18) : ''}</div>`).join('')}`);
};
