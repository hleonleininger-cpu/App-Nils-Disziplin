// Werkstatt: Übersicht und die zusätzlichen Seiten (Karteikarten, Klausuren, Projekte, Training, Schlaf, Skills,
// Zinseszins-Labor, Review, Diagnose). Die Rechenlogik steht in engine/werkstatt.js, der Speicherzugriff in core/werkstatt.js.
import { withMood } from '../engine/alltag.js';
import { diaryAll } from './alltag.js';
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import * as WS from '../core/werkstatt.js';
import * as W from '../engine/werkstatt.js';
import * as L from '../engine/learning.js';
import * as sync from '../core/sync.js';
import * as N from '../core/notify.js';
import { CHANGES } from '../data/changelog.js';
import { errorLog } from '../lib/errlog.js';
import { todayStr } from '../lib/clock.js';
import { addDays, niceDate, shortDate, diffDays, fmt, fmtDur } from '../lib/dates.js';
import { esc } from '../lib/util.js';
import { pageHead, bar, kpis } from './components.js';
import { icon } from './icons.js';
import { ACT, refresh } from './nav.js';
import { toast } from './fx.js';

const tile = (href, ic, title, sub) => `<a class="card tight wk-tile" href="${href}"><div class="row sp"><div class="row" style="gap:12px">${icon(ic, 22)}<div><b>${title}</b><div class="muted" style="font-size:13px">${sub}</div></div></div><span class="muted">›</span></div></a>`;
const inDays = (n) => (n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`);

// ---------- Übersicht ----------
const hub = {
  route: 'werkstatt',
  live: false,
  render() {
    const today = todayStr();
    const cards = WS.srsOverview(today);
    const ne = W.nextExam(WS.getExams(), today);
    const debt = W.sleepDebt(store.allDays(), today, WS.sleepGoal());
    return `${pageHead('Werkstatt', 'Werkzeuge rund um Lernen, Training und Schlaf.', '#/settings')}
    ${kpis([
      { label: 'Karten', value: cards.due + cards.fresh, sub: 'bereit' },
      { label: 'Klausur', value: ne ? diffDays(today, ne.date) : '–', sub: ne ? 'Tage bis zum Termin' : 'keine eingetragen' },
      { label: 'Schlaf', value: debt.nights.length ? fmtDur(debt.avg) : '–', sub: 'Schnitt' },
      { label: 'Projekte', value: WS.getProjects().length, sub: 'laufend' },
    ])}
    ${tile('#/karten', 'brain', 'Karteikarten', cards.total ? `${cards.due + cards.fresh} bereit (${cards.due} fällig, ${cards.fresh} neu)` : 'Noch keine Karten in den Paketen')}
    ${tile('#/klausuren', 'school', 'Klausuren', ne ? `${esc(ne.title)} ${inDays(diffDays(today, ne.date))}` : 'Termine eintragen, Lernplan bekommen')}
    ${tile('#/projekte', 'flag', 'Projekte', `${WS.getProjects().length ? WS.getProjects().length + ' laufend' : 'Facharbeit und Co. in Meilensteine zerlegen'}`)}
    ${tile('#/training', 'dumbbell', 'Trainingslog', 'Übungen, Sätze, Gewichte und Steigerung')}
    ${tile('#/schlaf', 'moon', 'Schlaf', debt.nights.length ? `Schnitt ${fmtDur(debt.avg)}${debt.debt ? `, Schuld ${fmtDur(debt.debt)}` : ''}` : 'Einschlafzeit festhalten')}
    ${tile('#/skills', 'trophy', 'Skill-Baum', 'Ein Level je Thema, von Prototyp bis Mark X')}
    ${tile('#/review', 'chart', 'Review', 'Wochenrückblick und was deine Laune beeinflusst')}
    ${tile('#/labor', 'coins', 'Zinseszins-Labor', 'Sparrate, Zins und Laufzeit durchspielen')}
    ${tile('#/sparring', 'chat', 'Sparringspartner', 'Reden und Verhandeln üben')}
    ${tile('#/diagnose', 'wrench', 'Diagnose', 'Sync, Push, Speicher, Version, Fehler')}
    <div class="card tight"><div class="row sp"><div class="row" style="gap:12px">${icon('mic', 22)}<div><b>Sprachbefehl</b><div class="muted" style="font-size:13px">Next, Status, Wasser, Guten Morgen</div></div></div><button class="btn sm" data-act="v-open">Sprechen</button></div></div>`;
  },
};

// ---------- Karteikarten ----------
let R = null;
const karten = {
  route: 'karten',
  live: false,
  render() {
    const today = todayStr();
    if (R && !R.done) {
      const c = R.queue[R.i];
      return `<div class="row sp"><a class="back" href="#/karten" data-act="k-quit">‹</a><small>Karte ${R.i + 1} von ${R.queue.length}</small></div>
      <div class="prog">${R.queue.map((_, k) => `<i class="${k < R.i ? 'on' : k === R.i ? 'cur' : ''}"></i>`).join('')}</div>
      <div class="card"><small class="muted">${esc(c.pack)}${c.uncertain ? ' · unsicher belegt' : ''}</small><h2 style="margin:8px 0">${esc(c.q)}</h2>
      ${R.flip ? `<div class="ok-box" style="margin:12px 0;padding:12px;border-radius:12px;background:var(--s2)"><b>${esc(c.a)}</b></div><p class="muted">Wusstest du es, ohne zu raten?</p>
        <div class="btns"><button class="btn primary big" data-act="k-ans" data-ok="1">Gewusst</button><button class="btn big" data-act="k-ans" data-ok="0">Nicht gewusst</button></div>`
        : `<div class="btns"><button class="btn primary big" data-act="k-flip">Antwort zeigen</button></div>`}</div>`;
    }
    if (R && R.done) {
      const pct = Math.round((R.right / R.queue.length) * 100);
      return `${pageHead('Fertig', '', '#/werkstatt')}<div class="big-msg"><div class="big-ic">${icon('check', 30)}</div><h2>${pct >= 80 ? 'Stark.' : pct >= 50 ? 'Solide.' : 'Das sitzt noch nicht.'}</h2><p class="muted">${R.right} von ${R.queue.length} gewusst · ${Math.max(1, Math.round(R.sec / 60))} Min Lernzeit gutgeschrieben</p></div>
      <p class="muted">Nicht gewusste Karten kommen morgen wieder, gewusste mit wachsendem Abstand (1, 3, 7, 16, 35 Tage).</p><div class="btns"><a class="btn primary" href="#/heute">Weiter zum Tag</a><button class="btn" data-act="k-quit">Zur Übersicht</button></div>`;
    }
    const s = WS.srsOverview(today);
    return `${pageHead('Karteikarten', 'Jede Karte kommt wieder, bis sie sitzt.', '#/werkstatt')}
    <div class="card"><div class="row sp"><b>Heute bereit</b><span class="chip">${s.due + s.fresh}</span></div>
      <p class="muted" style="margin:6px 0">${s.due} fällig zur Wiederholung, ${s.fresh} neu. Eine Runde hat bis zu 10 Karten.</p>
      <div class="btns"><button class="btn primary big" data-act="k-start" ${s.due + s.fresh ? '' : 'disabled'}>Runde starten</button></div></div>
    <div class="card"><b>Deine Fächer</b><div class="row" style="gap:6px;margin-top:10px">${s.boxes.map((n, i) => `<div style="flex:1;text-align:center"><div class="big num" style="font-size:20px">${n}</div><small class="muted">Fach ${i + 1}<br>${W.BOX_DAYS[i]} T</small></div>`).join('')}</div>
      <small class="muted">${s.total} Karten insgesamt, ${s.mastered} im letzten Fach. Lernzeit zählt für den Streak.</small></div>`;
  },
};
ACT['k-start'] = () => {
  const queue = WS.srsQueue(10);
  if (!queue.length) return toast('Heute ist nichts fällig.', { kind: 'good' });
  R = { queue, i: 0, flip: false, right: 0, sec: 0, last: Date.now(), done: false };
  refresh();
};
ACT['k-flip'] = () => {
  if (R) R.flip = true;
  refresh();
};
ACT['k-ans'] = (el) => {
  if (!R || R.done) return;
  const ok = el.dataset.ok === '1';
  WS.srsAnswerCard(R.queue[R.i].id, ok);
  if (ok) R.right++;
  const now = Date.now();
  R.sec += Math.min(120, Math.round((now - R.last) / 1000)); // lange Pausen zählen nicht als Lernzeit
  R.last = now;
  R.flip = false;
  R.i++;
  if (R.i >= R.queue.length) {
    R.done = true;
    A.addLearnSeconds(todayStr(), Math.max(30, R.sec), { future: false });
  }
  refresh();
};
ACT['k-quit'] = () => {
  if (R && !R.done && R.i > 0) A.addLearnSeconds(todayStr(), Math.max(30, R.sec), { future: false });
  R = null;
  location.hash = '#/karten';
  refresh();
};

// ---------- Klausuren ----------
const klausuren = {
  route: 'klausuren',
  live: false,
  render() {
    const today = todayStr();
    const list = WS.getExams();
    return `${pageHead('Klausuren', 'Termin eintragen, die App rechnet den Lernplan zurück.', '#/werkstatt')}
    ${kpis([{ label: 'Klausuren', value: list.length, sub: 'eingetragen' }])}
    <div class="card"><h2>Neue Klausur</h2>
      <label class="f" for="ex-t">Fach oder Titel</label><input type="text" id="ex-t" maxlength="60" placeholder="z. B. Mathe Klausur 2">
      <label class="f" for="ex-d">Datum</label><input type="date" id="ex-d" min="${today}">
      <label class="f" for="ex-m">Lernaufwand insgesamt (Minuten)</label><input type="number" id="ex-m" min="15" max="3000" value="300" inputmode="numeric">
      <div class="btns"><button class="btn primary" data-act="ex-add">Eintragen</button></div></div>
    ${list.length ? list.map((e) => {
      const p = W.examPlan(e, today);
      return `<div class="card"><div class="row sp"><div><b>${esc(e.title)}</b><br><small class="muted">${niceDate(e.date)} · ${p.left < 0 ? 'vorbei' : inDays(p.left)}</small></div><button class="btn sm ghost" data-act="ex-del" data-id="${esc(e.id)}" aria-label="Löschen">${icon('x', 14)}</button></div>
      ${p.rows.length ? `<p style="margin:8px 0 4px"><b>${p.todayMin ? `Heute: ${p.todayMin} Min lernen` : 'Heute nichts Festes'}</b> <small class="muted">· ${p.perDay} Min pro Tag, ${p.rows.length} Tage</small></p>${p.tight ? '<p class="warn">Das ist knapp. Mehr als eine Stunde pro Tag, fang heute an.</p>' : ''}
      <details><summary class="muted">Plan ansehen</summary>${p.rows.map((r) => `<div class="list-item"><div class="grow">${niceDate(r.date)}</div><small>${r.min} Min</small></div>`).join('')}</details>` : '<p class="muted">Kein Plan mehr möglich.</p>'}</div>`;
    }).join('') : '<div class="empty">Noch keine Klausur eingetragen.</div>'}
    <p class="muted">Der Plan zeigt, wie viel du pro Tag lernen solltest. Die Zeit planst du im normalen Lernblock ein, die App legt dafür keine eigenen Blöcke an. Heute steht die nächste Klausur im Morgenbriefing.</p>`;
  },
};
ACT['ex-add'] = () => {
  const v = (id) => document.getElementById(id)?.value ?? '';
  const r = WS.addExam({ title: v('ex-t'), date: v('ex-d'), minutes: v('ex-m') });
  if (!r.ok) return toast(r.msg, { kind: 'warn' });
  toast('Klausur eingetragen.', { kind: 'good' });
  refresh();
};
ACT['ex-del'] = (el) => {
  if (!confirm('Klausur löschen?')) return;
  WS.removeExam(el.dataset.id);
  refresh();
};

// ---------- Projekte ----------
const projekte = {
  route: 'projekte',
  live: false,
  render() {
    const today = todayStr();
    const list = WS.getProjects();
    return `${pageHead('Projekte', 'Große Aufgaben in Meilensteine zerlegt, zum Beispiel die Facharbeit.', '#/werkstatt')}
    ${kpis([{ label: 'Projekte', value: list.length, sub: 'laufend' }])}
    <div class="card"><h2>Neues Projekt</h2>
      <label class="f" for="pr-t">Titel</label><input type="text" id="pr-t" maxlength="80" placeholder="z. B. Facharbeit Geschichte">
      <label class="f" for="pr-d">Abgabe</label><input type="date" id="pr-d" min="${today}">
      <div class="btns"><button class="btn primary" data-act="pr-add">Anlegen mit Meilensteinen</button></div>
      <small class="muted">Die fünf Schritte (Thema, Quellen, Rohfassung, Überarbeitung, Abgabe) werden gleichmäßig bis zur Abgabe verteilt.</small></div>
    ${list.length ? list.map((p) => {
      const pr = W.projectProgress(p);
      return `<div class="card"><div class="row sp"><div><b>${esc(p.title)}</b><br><small class="muted">Abgabe ${niceDate(p.due)} · ${inDays(diffDays(today, p.due))}</small></div><button class="btn sm ghost" data-act="pr-del" data-id="${esc(p.id)}" aria-label="Löschen">${icon('x', 14)}</button></div>
      <div style="margin:8px 0">${bar(pr.frac, 'var(--good)')}</div>
      ${p.milestones.map((m) => `<label class="list-item" style="cursor:pointer"><input type="checkbox" data-act="pr-tog" data-p="${esc(p.id)}" data-m="${esc(m.id)}" ${m.done ? 'checked' : ''}><div class="grow ${m.done ? 'muted' : ''}" style="${m.done ? 'text-decoration:line-through' : ''}">${esc(m.title)}</div><small class="${!m.done && m.date < today ? 'warn' : 'muted'}">${shortDate(m.date)}</small></label>`).join('')}</div>`;
    }).join('') : '<div class="empty">Noch kein Projekt.</div>'}`;
  },
};
ACT['pr-add'] = () => {
  const v = (id) => document.getElementById(id)?.value ?? '';
  const r = WS.addProject({ title: v('pr-t'), due: v('pr-d') });
  if (!r.ok) return toast(r.msg, { kind: 'warn' });
  toast('Projekt angelegt.', { kind: 'good' });
  refresh();
};
ACT['pr-tog'] = (el) => {
  WS.toggleMilestone(el.dataset.p, el.dataset.m);
  refresh();
};
ACT['pr-del'] = (el) => {
  if (!confirm('Projekt löschen?')) return;
  WS.removeProject(el.dataset.id);
  refresh();
};

// ---------- Training ----------
const kg = (n) => String(n).replace('.', ',');
const training = {
  route: 'training',
  live: false,
  render() {
    const hist = WS.getTraining();
    const names = [...new Set(hist.flatMap((s) => s.exercises.map((e) => e.name.trim())))];
    const sug = names.map((n) => ({ n, s: W.trainingSuggest(hist, n) })).filter((x) => x.s);
    const recent = [...hist].reverse().slice(0, 8);
    return `${pageHead('Trainingslog', 'Eine Zeile pro Übung, Sätze als Gewicht mal Wiederholungen.', '#/werkstatt')}
    ${kpis([{ label: 'Einheiten', value: hist.length, sub: 'eingetragen' }, { label: 'Übungen', value: names.length, sub: 'verschiedene' }])}
    <div class="card"><h2>Einheit eintragen</h2>
      <label class="f" for="tr-text">Übungen</label><textarea id="tr-text" rows="5" placeholder="Bankdrücken 60x8 60x8 50x10&#10;Kniebeuge 80x5 80x5 80x5"></textarea>
      <div class="btns"><button class="btn primary" data-act="tr-add">Speichern</button></div>
      <small class="muted">Heute, ${niceDate(todayStr())}. Dezimalkomma geht (62,5x8).</small></div>
    ${sug.length ? `<div class="card"><b>Nächstes Mal</b>${sug.map((x) => `<div class="list-item"><div class="grow">${esc(x.n)}</div><small>${x.s.up ? `<span class="ok">${kg(x.s.next)} kg (+2,5)</span>` : `${kg(x.s.next)} kg halten`}</small></div>`).join('')}<small class="muted">Steigern, wenn alle schweren Sätze mit mindestens 8 Wiederholungen liefen.</small></div>` : ''}
    <div class="sec-title"><h2>Letzte Einheiten</h2></div>
    ${recent.length ? recent.map((s) => `<div class="card tight"><div class="row sp"><b>${niceDate(s.date)}</b><div class="row" style="gap:6px"><small class="muted">${W.volume(s)} kg Volumen</small><button class="btn sm ghost" data-act="tr-del" data-id="${esc(s.id)}" aria-label="Löschen">${icon('x', 14)}</button></div></div>
      ${s.exercises.map((e) => `<div class="muted" style="font-size:14px;margin-top:4px"><b style="color:var(--text)">${esc(e.name)}</b> ${e.sets.map((x) => `${kg(x.kg)}×${x.reps}`).join(', ')}</div>`).join('')}</div>`).join('') : '<div class="empty">Noch nichts eingetragen.</div>'}`;
  },
};
ACT['tr-add'] = () => {
  const r = WS.addTraining(document.getElementById('tr-text')?.value || '');
  if (!r.ok) return toast(r.msg, { kind: 'warn', ms: 6000 });
  toast(r.errors.length ? `Gespeichert. Nicht lesbar: ${r.errors.slice(0, 2).join(' | ')}` : 'Einheit gespeichert.', { kind: r.errors.length ? 'warn' : 'good', ms: 5000 });
  refresh();
};
ACT['tr-del'] = (el) => {
  if (!confirm('Einheit löschen?')) return;
  WS.removeTraining(el.dataset.id);
  refresh();
};

// ---------- Schlaf ----------
const schlaf = {
  route: 'schlaf',
  live: false,
  render() {
    const today = todayStr();
    const days = store.allDays();
    const goal = WS.sleepGoal();
    const d = W.sleepDebt(days, today, goal, 7);
    const bed = days[today]?.sleep?.bed;
    return `${pageHead('Schlaf', 'Drück abends, wenn du ins Bett gehst. Morgens zählt „Ich bin wach".', '#/werkstatt')}
    ${kpis([{ label: 'Schnitt', value: d.nights.length ? fmtDur(d.avg) : '–', sub: 'letzte 7 Nächte' }, { label: 'Schlafschuld', value: d.debt ? fmtDur(d.debt) : 'keine', sub: `Ziel ${fmtDur(goal)}` }])}
    <div class="card"><div class="btns" style="margin:0"><button class="btn primary big" data-act="sl-bed">${icon('moon', 18)} Ich gehe jetzt schlafen</button></div>
      <small class="muted">${bed != null ? `Heute eingetragen: ${fmt(bed)} Uhr.` : 'Heute noch nichts eingetragen.'} Die Dauer rechnet die App aus Einschlafzeit und der Aufstehzeit am nächsten Morgen.</small></div>
    <div class="card"><div class="row sp"><b>Letzte 7 Nächte</b><small class="muted">Ziel ${fmtDur(goal)}</small></div>
      ${d.nights.length ? d.nights.map((n) => `<div class="list-item"><div class="grow">${niceDate(n.date)}</div><small class="${n.dur >= goal - 30 ? 'ok' : 'warn'}">${fmtDur(n.dur)}</small></div>`).join('') + `<p style="margin-top:8px"><b>Schnitt ${fmtDur(d.avg)}</b> · Schlafschuld ${d.debt ? fmtDur(d.debt) : 'keine'}</p>` : '<p class="muted" style="margin-top:6px">Noch keine Nacht vollständig. Es braucht eine Einschlafzeit am Abend und die Aufstehzeit am Morgen.</p>'}</div>
    <div class="card"><b>Schlafziel</b><div class="pill-row" style="margin-top:8px">${[420, 450, 480, 510, 540].map((m) => `<span class="pill ${goal === m ? 'on' : ''}" data-act="sl-goal" data-m="${m}">${fmtDur(m)}</span>`).join('')}</div></div>`;
  },
};
ACT['sl-bed'] = () => {
  const m = WS.goToBed(todayStr());
  toast(`Eingetragen: ${fmt(m)} Uhr. Gute Nacht.`, { kind: 'good', title: 'Schlaf' });
  refresh();
};
ACT['sl-goal'] = (el) => {
  store.updateSettings((s) => { s.sleepGoal = Number(el.dataset.m) || 480; });
  refresh();
};

// ---------- Skill-Baum ----------
const skills = {
  route: 'skills',
  live: false,
  render() {
    const learn = store.getLearn();
    const rows = A.getTopics().map((t) => {
      const p = L.progressOf(learn, t.id);
      return { t, p, s: W.skillOf(p) };
    }).sort((a, b) => b.s.xp - a.s.xp);
    const total = rows.reduce((a, r) => a + r.s.level, 0);
    return `${pageHead('Skill-Baum', `${total} Level insgesamt. Sitzungen, Wissensstand und „Erklär es einem Freund" bringen XP.`, '#/werkstatt')}
    ${rows.map(({ t, p, s }) => `<div class="card tight"><div class="row sp"><b>${esc(t.name)}</b><span class="chip" style="--c:${t.color || 'var(--accent)'}">${W.markName(s.level)}</span></div>
      <div style="margin:8px 0 4px">${bar(s.frac, t.color || 'var(--accent)')}</div><small class="muted">${s.xp} XP${s.level < 10 ? `, nächstes Level bei ${s.nextAt}` : ', höchstes Level'} · ${p.sessions || 0} Sitzungen · Wissensstand ${p.k || 0}%</small></div>`).join('')}`;
  },
};

// ---------- Zinseszins-Labor ----------
const LB = { start: 1000, monthly: 100, rate: 7, years: 20 };
const eur = (n) => Number(n).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
function chartSvg(rows) {
  const w = 300, h = 120;
  const max = Math.max(1, ...rows.map((r) => r.value));
  const x = (i) => (i / Math.max(1, rows.length - 1)) * w;
  const y = (v) => h - 6 - (v / max) * (h - 14);
  const line = (key) => rows.map((r, i) => `${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="height:120px" role="img" aria-label="Verlauf von Einzahlungen und Wert"><polyline points="${line('paid')}" fill="none" stroke="#8d96a8" stroke-width="2" stroke-dasharray="4 3"/><polyline points="${line('value')}" fill="none" stroke="#34c98b" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function labOut() {
  const r = W.sparplan({ start: LB.start, monthly: LB.monthly, ratePct: LB.rate, years: LB.years });
  return `${chartSvg(r.rows)}
    <div class="row sp" style="margin-top:8px"><span class="muted">Eingezahlt</span><b class="num">${eur(r.paid)}</b></div>
    <div class="row sp"><span class="muted">Zinsen</span><b class="num ok">${eur(r.gain)}</b></div>
    <div class="row sp"><span class="muted">Endwert nach ${LB.years} Jahren</span><b class="num" style="font-size:20px">${eur(r.value)}</b></div>
    ${r.doubling ? `<small class="muted">Faustregel: Bei ${LB.rate} % verdoppelt sich Geld in etwa ${String(r.doubling).replace('.', ',')} Jahren (72 geteilt durch den Zins).</small>` : ''}`;
}
const labor = {
  route: 'labor',
  live: false,
  render() {
    return `${pageHead('Zinseszins-Labor', 'Spiel mit den Zahlen. Das ist eine Rechnung, keine Prognose.', '#/werkstatt')}
    <div class="card"><label class="f" for="lb-s">Startbetrag (€)</label><input type="number" id="lb-s" min="0" max="1000000" value="${LB.start}" inputmode="decimal">
      <label class="f" for="lb-m">Sparrate pro Monat (€)</label><input type="number" id="lb-m" min="0" max="100000" value="${LB.monthly}" inputmode="decimal">
      <label class="f" for="lb-r">Zins pro Jahr (%)</label><input type="number" id="lb-r" min="0" max="30" step="0.1" value="${LB.rate}" inputmode="decimal">
      <label class="f" for="lb-y">Laufzeit (Jahre)</label><input type="number" id="lb-y" min="1" max="60" value="${LB.years}" inputmode="numeric">
      <div class="pill-row" style="margin-top:10px"><span class="pill" data-act="lb-preset" data-r="2">Sparbuch 2 %</span><span class="pill" data-act="lb-preset" data-r="5">vorsichtig 5 %</span><span class="pill" data-act="lb-preset" data-r="7">Welt-ETF-Schnitt 7 %</span></div></div>
    <div class="card" id="lb-out">${labOut()}</div>
    <p class="muted">Gerechnet mit gleichmäßigem Zins, ohne Steuern, Gebühren und Inflation. Tatsächliche Aktienkurse schwanken stark, ein Welt-ETF kann auch Jahre im Minus sein. Mehr dazu im Paket „Zinseszins".</p>`;
  },
  mount(root) {
    const read = () => {
      LB.start = Math.max(0, Number(root.querySelector('#lb-s').value) || 0);
      LB.monthly = Math.max(0, Number(root.querySelector('#lb-m').value) || 0);
      LB.rate = Math.max(0, Math.min(30, Number(root.querySelector('#lb-r').value) || 0));
      LB.years = Math.max(1, Math.min(60, Math.round(Number(root.querySelector('#lb-y').value) || 1)));
      root.querySelector('#lb-out').innerHTML = labOut();
    };
    root.querySelectorAll('#lb-s,#lb-m,#lb-r,#lb-y').forEach((i) => i.addEventListener('input', read));
  },
};
ACT['lb-preset'] = (el) => {
  LB.rate = Number(el.dataset.r);
  refresh();
};

// ---------- Review ----------
const review = {
  route: 'review',
  live: false,
  render() {
    const today = todayStr();
    const days = store.allDays();
    const S = store.getSettings();
    const r = W.weekReview(days, store.getMeta(), today);
    const mood = W.moodInsights(withMood(days, diaryAll()), today, { sleepGoal: WS.sleepGoal(), learnTarget: S.learnTarget.wk, waterGoal: S.waterGoal });
    const focus = Object.values(days).reduce((a, D) => ({ s: a.s + (D.focus?.sessions || 0), b: a.b + (D.focus?.breaks || 0) }), { s: 0, b: 0 });
    return `${pageHead('Review', 'Was diese Woche gelaufen ist, und was deine Tage beeinflusst.', '#/werkstatt')}
    <div class="card"><b>Diese Woche</b>${r.lines.length ? r.lines.map((l) => `<p style="margin-top:6px">${esc(l)}</p>`).join('') : '<p class="muted" style="margin-top:6px">Die Woche hat gerade erst begonnen.</p>'}
      ${r.cur.best ? `<p class="ok" style="margin-top:6px">Bester Tag: ${niceDate(r.cur.best.date)} mit ${r.cur.best.min} Minuten.</p>` : ''}
      <small class="muted">Vorwoche: ${r.prev.learnMin} Min Lernen, ${r.prev.sport} Sporttage, ${r.prev.pages} Seiten.</small></div>
    <div class="card"><b>Stimmung und Leistung</b>
      ${mood.out.length ? mood.out.map((o) => `<div class="list-item"><div class="grow"><b>${o.factor}</b><br><small class="muted">Bewertung mit ${o.nYes} Tagen: ${String(o.yes).replace('.', ',')} · ohne (${o.nNo} Tage): ${String(o.no).replace('.', ',')}</small></div><b class="${o.diff > 0 ? 'ok' : 'warn'}">${o.diff > 0 ? '+' : '−'}${String(Math.abs(o.diff)).replace('.', ',')}</b></div>`).join('') + '<small class="muted">Das ist ein Vergleich von Durchschnittswerten, kein Beweis. Es kann auch andersherum sein: An guten Tagen machst du mehr.</small>'
        : `<p class="muted" style="margin-top:6px">Noch zu wenig Daten (${mood.rated} bewertete Abende). Es braucht je Vergleich mindestens drei Tage mit und drei ohne.</p>`}</div>
    <div class="card"><b>Fokus beim Lernen</b><p class="muted" style="margin-top:6px">${focus.s ? `${focus.s} Sitzungen, ${focus.b} Mal die App währenddessen verlassen (${(focus.b / focus.s).toFixed(1).replace('.', ',')} pro Sitzung).` : 'Noch keine Sitzung aufgezeichnet.'}</p></div>`;
  },
};

// ---------- Diagnose ----------
const diagnose = {
  route: 'diagnose',
  live: false,
  render() {
    const st = sync.syncStatus();
    const size = (() => {
      try {
        return Math.round((localStorage.getItem(store.REAL_KEY) || '').length / 1024);
      } catch {
        return null;
      }
    })();
    const errs = errorLog();
    const row = (k, v, cls = '') => `<div class="list-item"><div class="grow">${k}</div><small class="${cls}">${v}</small></div>`;
    return `${pageHead('Diagnose', 'Zustand der App auf diesem Gerät.', '#/werkstatt')}
    <div class="card"><b>App</b>${row('Version', esc(CHANGES[0].version))}${row('Modus', N.isStandalone() ? 'Homescreen-App' : 'Browser-Tab')}${row('Simulation', store.inSandbox() ? '<span class="warn">Testmodus aktiv</span>' : 'aus')}${row('Tage gespeichert', Object.keys(store.allDays()).length)}${row('Speicher', size == null ? 'unbekannt' : `${size} KB`)}</div>
    <div class="card"><b>Cloud</b>${row('Konfiguriert', sync.cloudConfigured ? 'ja' : 'nein (Lokal-Modus)')}${row('Angemeldet', st.user ? esc(st.user) : 'nein')}${row('Sync-Status', st.state === 'error' ? `<span class="warn">Fehler: ${esc(st.error || '')}</span>` : esc(st.state))}${row('Zuletzt abgeglichen', st.last ? new Date(st.last).toLocaleTimeString('de-DE') : 'noch nicht')}${row('Live-Abgleich', sync.realtimeOn() ? '<span class="ok">verbunden</span>' : 'aus (Abgleich jede Minute)')}${row('Offene Änderungen', store.dirtyKeys().length)}</div>
    <div class="card"><b>Benachrichtigungen</b>${row('Erlaubnis', esc(N.permission()))}${row('Server-Push', N.serverPushOn() ? 'an' : 'aus')}${row('Geräteuhr zu Serverzeit', `${Math.round(store.getSkew() / 1000)} s`)}</div>
    <div class="card"><div class="row sp"><b>Fehler</b><small class="${errs.length ? 'warn' : 'ok'}">${errs.length ? `${errs.length} im Protokoll` : 'keine'}</small></div>${errs.slice(-3).reverse().map((e) => `<p class="muted" style="font-size:13px;margin-top:6px">${new Date(e.at).toLocaleString('de-DE')}: ${esc(e.msg)}</p>`).join('')}</div>
    <div class="btns"><button class="btn" data-act="dg-sync">${icon('repeat', 16)} Jetzt abgleichen</button></div>`;
  },
};
ACT['dg-sync'] = async () => {
  await sync.syncNow();
  toast('Abgleich angestoßen.', { kind: 'good' });
  refresh();
};

// ---------- Sparringspartner ----------
const SZENEN = [
  ['taschengeld', 'Taschengeld verhandeln', 'Du sprichst mit deinen Eltern.'],
  ['nebenjob', 'Vorstellungsgespräch Schülerjob', 'Eine Chefin stellt dir Fragen.'],
  ['referat', 'Nachfragen zum Referat', 'Ein Lehrer will es genau wissen.'],
  ['streit', 'Sachlich widersprechen', 'Ein Mitschüler sieht es anders.'],
];
let SP = null; // { szene, msgs: [{rolle, text}], busy }
const sparring = {
  route: 'sparring',
  live: false,
  render() {
    if (!SP) {
      return `${pageHead('Sparringspartner', 'Übe Gespräche gegen eine KI. Nichts davon wird gespeichert.', '#/werkstatt')}
      ${!sync.cloudConfigured || !sync.isLoggedIn() ? '<div class="card tight" style="border-color:#e8b04a"><b>Anmeldung nötig</b><div class="muted" style="font-size:13px">Der Sparringspartner läuft über deinen Konto-Zugang. Melde dich unter Mehr an.</div></div>' : ''}
      ${SZENEN.map(([id, t, sub]) => `<button class="card tight wk-tile" style="text-align:left;width:100%" data-act="sp-start" data-id="${id}"><b>${t}</b><div class="muted" style="font-size:13px">${sub}</div></button>`).join('')}`;
    }
    const t = SZENEN.find((x) => x[0] === SP.szene)[1];
    return `<div class="row sp"><a class="back" href="#/sparring" data-act="sp-quit">‹</a><b>${t}</b><span></span></div>
    <div class="card" style="min-height:200px">${SP.msgs.length ? SP.msgs.map((m) => `<p style="margin:8px 0;${m.rolle === 'nutzer' ? 'text-align:right' : ''}"><small class="muted">${m.rolle === 'nutzer' ? 'Du' : m.rolle === 'fehler' ? 'Hinweis' : 'Gegenüber'}</small><br>${esc(m.text)}</p>`).join('') : '<p class="muted">Fang an. Du sprichst zuerst.</p>'}${SP.busy ? '<p class="muted">…</p>' : ''}</div>
    <div class="row"><input type="text" id="sp-in" maxlength="300" placeholder="Deine Antwort" aria-label="Deine Antwort" ${SP.busy ? 'disabled' : ''}><button class="btn primary" data-act="sp-send" ${SP.busy ? 'disabled' : ''}>Senden</button></div>
    <div class="btns"><button class="btn" data-act="sp-eval" ${SP.busy || SP.msgs.length < 2 ? 'disabled' : ''}>Auswertung</button></div>`;
  },
};
ACT['sp-start'] = (el) => {
  SP = { szene: el.dataset.id, msgs: [], busy: false };
  refresh();
};
ACT['sp-quit'] = () => {
  SP = null;
  refresh();
};
async function spSend(text) {
  const c = sync.getClient();
  if (!c || !sync.isLoggedIn()) {
    SP.msgs.push({ rolle: 'fehler', text: 'Du bist nicht angemeldet.' });
    return refresh();
  }
  SP.msgs.push({ rolle: 'nutzer', text });
  SP.busy = true;
  refresh();
  try {
    const { data, error } = await c.functions.invoke('sparring', { body: { szene: SP.szene, nachrichten: SP.msgs.filter((m) => m.rolle !== 'fehler') } });
    if (error || !data?.text) {
      const code = error?.context?.status; // Bei Fehlerstatus liefert die Bibliothek die Antwort hier
      const nicht = data?.fehler === 'nicht_eingerichtet' || code === 503 || code === 404;
      SP.msgs.push({ rolle: 'fehler', text: nicht ? 'Der Sparringspartner ist noch nicht eingerichtet. Dafür braucht der Server einen KI-Schlüssel.' : 'Das hat nicht geklappt. Versuch es gleich noch einmal.' });
    } else SP.msgs.push({ rolle: 'gegenueber', text: data.text });
  } catch {
    SP.msgs.push({ rolle: 'fehler', text: 'Keine Verbindung.' });
  }
  SP.busy = false;
  refresh();
}
ACT['sp-send'] = () => {
  const el = document.getElementById('sp-in');
  const t = (el?.value || '').trim();
  if (!t || !SP || SP.busy) return;
  spSend(t);
};
ACT['sp-eval'] = () => {
  if (SP && !SP.busy) spSend('Auswertung');
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target?.id === 'sp-in') ACT['sp-send']();
});

export const WERKSTATT_SCREENS = [hub, karten, klausuren, projekte, training, schlaf, skills, labor, review, diagnose, sparring];
