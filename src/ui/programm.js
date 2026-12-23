import * as store from '../core/store.js';
import * as G from '../core/programm.js';
import * as P from '../engine/programm.js';
import { todayStr } from '../lib/clock.js';
import { esc } from '../lib/util.js';
import { bar, pageHead } from './components.js';
import { ACT, refresh, hashParams } from './nav.js';
import { toast } from './fx.js';
import { icon } from './icons.js';

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const monthName = (k) => `${MONATE[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`;
const shift = (k, n) => {
  const d = new Date(Number(k.slice(0, 4)), Number(k.slice(5)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const URTEIL = {
  neu: 'Noch zu früh für eine Bewertung. Ab sieben Tagen gibt es eine.',
  stark: 'Stark. Halte genau dieses Tempo, lege nichts obendrauf.',
  wackelt: 'Es wackelt. Nimm dir die eine Gewohnheit mit dem kleinsten Wert vor.',
  zurueck: 'Zu viel auf einmal. Fahr eine Woche auf „Notfall“ und bau dann wieder auf.',
};

/** Karte auf Heute. Ohne Programm: nichts. */
export function programCard(today) {
  const p = G.getProgram();
  if (!p) return '';
  const s = G.stateFor(p, today);
  const D = store.getDay(today);
  const month = p.months[today.slice(0, 7)];
  const task = P.taskFor(p, today);
  const fehlt = P.slipping(p, today, G.states(p));
  const zeile = (h) => `<div class="pg-row ${h.done ? 'ok' : ''}">
    <span class="grow"><b>${esc(h.name)}</b><small>${h.free ? 'heute frei' : h.done ? 'erledigt' : `${h.min} / ${h.target} Min`}</small></span>
    ${h.free ? '' : `<button class="btn sm ghost" data-act="pg-add" data-id="${esc(h.id)}" aria-label="${esc(h.name)}: 10 Minuten mehr">+10</button><button class="btn sm ${h.done ? 'primary' : ''}" data-act="pg-tick" data-id="${esc(h.id)}" aria-pressed="${h.done}" aria-label="${esc(h.name)} abhaken">${icon('check', 16)}</button>`}</div>`;
  return `<div class="card progkarte" id="a-programm"><div class="row sp"><span class="tl-lab">Programm${today < p.start ? ' · Probelauf' : ''}</span><a class="btn sm" href="#/programm">${month?.theme ? esc(month.theme) : 'Monat'} ›</a></div>
    <div class="chips-row" style="margin:8px 0">${P.LEVELS.map(([id, l]) => `<button class="pill ${s.level === id ? 'on' : ''}" data-act="pg-level" data-v="${id}" aria-pressed="${s.level === id}">${l}</button>`).join('')}</div>
    ${s.habits.map(zeile).join('')}
    ${task ? `<button class="opt" data-act="pg-flip" data-k="task" aria-pressed="${Boolean(D.program?.task)}">${D.program?.task ? '✓' : '○'} Heute: ${esc(task)}</button>` : ''}
    ${month?.skill ? `<button class="opt" data-act="pg-flip" data-k="skill" aria-pressed="${Boolean(D.program?.skill)}">${D.program?.skill ? '✓' : '○'} 30-Tage-Fähigkeit: ${esc(month.skill)}</button>` : ''}
    ${fehlt.length ? `<p class="warn" style="margin-top:8px">${esc(fehlt.map((h) => h.name).join(', '))}: drei Tage ausgefallen. Heute reichen 10 Minuten, Hauptsache angefangen.</p>` : ''}
    <div style="margin-top:8px">${bar(s.of ? s.done / s.of : 0)}<small>${s.done} von ${s.of} erledigt</small></div></div>`;
}

const einlesen = () => `<textarea id="pg-src" style="min-height:120px" placeholder="Inhalt der Programm-Datei einfügen" aria-label="Programm als Text"></textarea>
  <div class="filebtn" style="margin-top:10px"><label class="btn sm" for="pg-file">${icon('upload', 15)} Datei wählen</label><span class="fname">oder Text oben einfügen</span><input type="file" id="pg-file" accept=".json,application/json"></div>
  <div class="btns"><button class="btn primary" data-act="pg-import">Programm übernehmen</button></div>`;

const shown = () => {
  const m = hashParams().m;
  if (/^\d{4}-\d{2}$/.test(m || '')) return m;
  const p = G.getProgram();
  const jetzt = todayStr().slice(0, 7);
  return p && jetzt < p.start.slice(0, 7) ? p.start.slice(0, 7) : jetzt;
};

/** Ziele-Rad: ein Stück je Monat, je weiter nach außen gefüllt, desto mehr Ziele sind geschafft. */
function rad(p, k) {
  const punkt = (r, w) => `${(110 + r * Math.sin(w)).toFixed(1)} ${(110 - r * Math.cos(w)).toFixed(1)}`;
  const stueck = (i, r) => {
    const a = (i / 12) * 2 * Math.PI + 0.02;
    const b = ((i + 1) / 12) * 2 * Math.PI - 0.02;
    return `M${punkt(34, a)} L${punkt(r, a)} A${r} ${r} 0 0 1 ${punkt(r, b)} L${punkt(34, b)} A34 34 0 0 0 ${punkt(34, a)}Z`;
  };
  const jahr = k.slice(0, 4);
  const teile = MONATE.map((name, i) => {
    const key = `${jahr}-${String(i + 1).padStart(2, '0')}`;
    const pct = P.goalPct(p.months[key]);
    const w = ((i + 0.5) / 12) * 2 * Math.PI;
    const text = `${name}${p.months[key]?.theme ? `, ${p.months[key].theme}` : ''}: ${pct} %`;
    return `<a href="#/programm?m=${key}" class="${key === k ? 'on' : ''}" aria-label="${esc(text)}"><title>${esc(text)}</title>
      <path class="grund" d="${stueck(i, 86)}"/>${pct ? `<path class="stand" d="${stueck(i, 34 + (52 * pct) / 100)}"/>` : ''}
      <text x="${punkt(98, w).split(' ')[0]}" y="${punkt(98, w).split(' ')[1]}">${name.slice(0, 3)}</text></a>`;
  }).join('');
  return `<div class="card"><h2>Ziele-Rad ${jahr}</h2><svg class="zielrad" viewBox="0 0 220 220" role="group" aria-label="Fortschritt der Monatsziele ${jahr}">${teile}
    <text class="mitte" x="110" y="108">${P.goalPct(p.months[k])} %</text><text class="unter" x="110" y="124">${MONATE[Number(k.slice(5)) - 1]}</text></svg></div>`;
}

export default {
  route: 'programm',
  live: false,
  render() {
    const p = G.getProgram();
    if (!p) return `${pageHead('Programm', 'Gewohnheiten und Monatsthemen', '#/heute')}<div class="card"><p class="muted" style="margin-bottom:10px">Noch kein Programm. Lade deine Programm-Datei, sie bleibt in deinen Daten.</p>${einlesen()}</div>`;
    const k = shown();
    const m = p.months[k] || P.cleanMonth();
    const r = P.monthReport(p, k, todayStr(), G.states(p), store.getDay);
    const feld = (id, label, v) => `<label class="f">${label}</label><input type="text" id="${id}" value="${esc(v)}">`;
    return `${pageHead('Programm', monthName(k), '#/heute')}
    <div class="row sp"><a class="btn sm" href="#/programm?m=${shift(k, -1)}">‹ ${MONATE[Number(shift(k, -1).slice(5)) - 1]}</a><a class="btn sm" href="#/programm?m=${shift(k, 1)}">${MONATE[Number(shift(k, 1).slice(5)) - 1]} ›</a></div>
    <div class="card"><span class="tl-lab">Thema</span><h2>${esc(m.theme || 'Noch offen')}</h2>${m.mission ? `<p style="margin-top:6px"><b>Mission:</b> ${esc(m.mission)}</p>` : ''}${m.skill ? `<p style="margin-top:6px"><b>30-Tage-Fähigkeit:</b> ${esc(m.skill)} (${r.skillDays} Tage geübt)</p>` : ''}</div>
    ${rad(p, k)}
    <div class="card"><h2>Ziele</h2>${m.goals.map((g) => `<div class="list-item"><div class="grow"><b>${esc(g.text)}</b>${bar(g.done / g.target)}<small>${g.done} von ${g.target}</small></div><button class="btn sm ghost" data-act="pg-goal" data-id="${esc(g.id)}" data-v="-1" aria-label="${esc(g.text)}: eins weniger">−1</button><button class="btn sm" data-act="pg-goal" data-id="${esc(g.id)}" data-v="1" aria-label="${esc(g.text)}: eins mehr">+1</button></div>`).join('') || '<div class="empty">Noch keine Ziele.</div>'}</div>
    <div class="card"><h2>Fortschritt</h2>${r.days ? `${r.habits.map((h) => `<div class="list-item"><div class="grow"><b>${esc(h.name)}</b>${bar(h.pct / 100)}<small>${h.done} von ${h.of} Tagen (${h.pct} %)</small></div></div>`).join('')}<p style="margin-top:8px"><b>${r.total} %</b> in ${r.days} Tagen. ${URTEIL[r.verdict]}</p>` : '<div class="empty">Zählt ab dem ersten vergangenen Tag im Programm.</div>'}</div>
    <details class="card"><summary>${monthName(k)} bearbeiten</summary>${feld('pg-theme', 'Thema', m.theme)}${feld('pg-mission', 'Hauptmission', m.mission)}${feld('pg-skill', '30-Tage-Fähigkeit', m.skill)}
      <label class="f">Kleine Tagesaufgaben, eine je Zeile</label><textarea id="pg-tasks" style="min-height:120px">${esc(m.tasks.join('\n'))}</textarea>
      <label class="f">Ziele, je Zeile: Text | Zahl</label><textarea id="pg-goals" style="min-height:90px">${esc(m.goals.map((g) => `${g.text} | ${g.target}`).join('\n'))}</textarea>
      <div class="btns"><button class="btn primary" data-act="pg-save">Monat speichern</button></div></details>
    <details class="card"><summary>Programm-Datei neu laden</summary><p class="muted" style="margin:8px 0">Ersetzt Gewohnheiten und Monate. Der Stand gleich benannter Ziele bleibt.</p>${einlesen()}</details>`;
  },
  mount(root) {
    const f = root.querySelector('#pg-file');
    if (f) f.onchange = async () => {
      if (!f.files[0]) return;
      root.querySelector('#pg-src').value = await f.files[0].text();
      ACT['pg-import']();
    };
  },
};

const val = (id) => document.getElementById(id)?.value || '';
const lines = (id) => val(id).split('\n').map((l) => l.trim()).filter(Boolean);

ACT['pg-import'] = () => {
  const r = G.importProgram(val('pg-src'));
  if (r.error) return toast(r.error, { kind: 'warn' });
  toast('Programm übernommen.', { kind: 'good' });
  refresh();
};
ACT['pg-save'] = () => {
  G.saveMonth(shown(), {
    theme: val('pg-theme'), mission: val('pg-mission'), skill: val('pg-skill'), tasks: lines('pg-tasks'),
    goals: lines('pg-goals').map((l) => {
      const [text, target] = l.split('|');
      return { text: text.trim(), target: Number(target) || 1 };
    }),
  });
  toast('Monat gespeichert.', { kind: 'good' });
  refresh();
};
ACT['pg-goal'] = (el) => { G.stepGoal(shown(), el.dataset.id, Number(el.dataset.v)); refresh(); };
ACT['pg-level'] = (el) => { G.setLevel(todayStr(), el.dataset.v); refresh(); };
ACT['pg-add'] = (el) => { G.addMin(todayStr(), el.dataset.id, 10); refresh(); };
ACT['pg-tick'] = (el) => { G.tick(todayStr(), el.dataset.id); refresh(); };
ACT['pg-flip'] = (el) => { G.flip(todayStr(), el.dataset.k); refresh(); };
