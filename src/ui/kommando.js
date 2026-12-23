// Kommandozentrale: ⌘K oder Strg+K am Computer, Lupe auf dem Handy. Seiten öffnen, Dinge eintragen, frei tippen.
import * as W from '../engine/werkstatt.js';
import { sucheBefehle } from '../engine/leistung.js';
import { esc } from '../lib/util.js';
import { getTheme, setTheme } from '../lib/theme.js';
import { icon } from './icons.js';
import { ACT, go, refresh } from './nav.js';
import { modal, toast } from './fx.js';
import { runBefehl } from './sprache.js';

const seite = (r, titel, ic, worte = '') => ({ titel, ic, worte, art: 'Seite', run: () => go('#/' + r) });
const tu = (act, titel, ic, worte = '', dataset = {}) => ({ titel, ic, worte, art: 'Aktion', run: () => ACT[act]?.({ dataset }) });
const BEFEHLE = [
  tu('h-water', '250 ml Wasser eintragen', 'drop', 'trinken', { ml: '250' }),
  tu('h-water', '500 ml Wasser eintragen', 'drop', 'trinken', { ml: '500' }),
  tu('h-focus', 'Fokus starten', 'eye', 'konzentration ruhe'),
  { titel: 'Lektion starten', ic: 'book', worte: 'lernen', art: 'Aktion', run: () => go('#/session') },
  { titel: '5-Minuten-Lektion', ic: 'bolt', worte: 'mini lernen kurz', art: 'Aktion', run: () => go('#/session?mini=1') },
  tu('h-early', 'Schon erledigt eintragen', 'check', 'fertig nachtragen'),
  tu('h-delay', 'Aufgehalten, Tag verschieben', 'clock', 'verspätung später'),
  tu('h-evening', 'Abendcheck starten', 'moon', 'schlafen tag beenden'),
  { titel: 'Hell oder dunkel umschalten', ic: 'eye', worte: 'design theme farbe', art: 'Aktion', run: () => { setTheme(getTheme() === 'hell' ? 'dunkel' : 'hell'); refresh(); } },
  seite('heute', 'Heute', 'home', 'start'), seite('plan', 'Plan', 'calendar', 'kalender'), seite('lernen', 'Lernen', 'book', 'themen'),
  seite('woche', 'Woche', 'chart', 'statistik lernstadt'), seite('settings', 'Mehr', 'gear', 'einstellungen'), seite('werkstatt', 'Werkstatt', 'wrench'),
  seite('hausaufgaben', 'Hausaufgaben', 'pencil', 'schule'), seite('klausuren', 'Klausuren', 'school', 'prüfung'), seite('karten', 'Karteikarten', 'brain'),
  seite('buecher', 'Bücher', 'book', 'lesen'), seite('nachholen', 'Nachholen', 'repeat'), seite('gestern', 'Gestern nachtragen', 'clock'),
  seite('routinen', 'Routinen', 'repeat'), seite('alltag', 'Listen und Tagebuch', 'check'), seite('stundenplan', 'Stundenplan', 'school'), seite('training', 'Trainingslog', 'dumbbell', 'sport gym'),
  seite('schlaf', 'Schlaf', 'moon'), seite('projekte', 'Projekte', 'flag', 'facharbeit'), seite('skills', 'Skill-Baum', 'trophy'),
  seite('review', 'Review', 'chart', 'rückblick'), seite('labor', 'Zinseszins-Labor', 'coins', 'geld sparen'), seite('sparring', 'Sparringspartner', 'chat', 'reden'),
];

let offen = false;
ACT.cmd = () => {
  if (offen) return;
  offen = true;
  modal(`<div class="cmd-feld">${icon('search', 20)}<input type="text" id="cmd-in" maxlength="120" autocomplete="off" spellcheck="false" placeholder="Suchen oder schreiben, z. B. 300 ml Wasser" aria-label="Befehl oder Seite suchen"></div>
    <div class="cmd-liste" role="listbox" aria-label="Treffer"></div>`, {
    cls: 'cmd',
    onMount: (m, close) => {
      const feld = m.querySelector('#cmd-in');
      const liste = m.querySelector('.cmd-liste');
      let treffer = [];
      let wahl = 0;
      const zeige = () => {
        treffer = sucheBefehle(BEFEHLE, feld.value).slice(0, 8);
        const text = feld.value.trim();
        if (text && W.parseSprache(text)) treffer.unshift({ titel: `„${text}“`, ic: 'bolt', art: 'Ausführen', run: () => toast(runBefehl(text), { kind: 'good', ms: 5000 }) });
        wahl = Math.min(wahl, Math.max(0, treffer.length - 1));
        liste.innerHTML = treffer.map((b, i) => `<button class="cmd-z ${i === wahl ? 'on' : ''}" role="option" aria-selected="${i === wahl}" data-i="${i}">${icon(b.ic, 18)}<span>${esc(b.titel)}</span><small>${b.art}</small></button>`).join('')
          || '<div class="empty">Dazu gibt es nichts. Versuch „Wasser“ oder „Klausuren“.</div>';
      };
      const los = (i) => {
        const b = treffer[i];
        if (!b) return;
        close();
        offen = false;
        setTimeout(b.run, 0);
      };
      feld.addEventListener('input', () => { wahl = 0; zeige(); });
      feld.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          wahl = (wahl + (e.key === 'ArrowDown' ? 1 : -1) + treffer.length) % Math.max(1, treffer.length);
          zeige();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          los(wahl);
        }
      });
      liste.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) los(Number(b.dataset.i)); });
      new MutationObserver((_, o) => { if (!m.isConnected) { offen = false; o.disconnect(); } }).observe(document.body, { childList: true, subtree: true });
      zeige();
      setTimeout(() => feld.focus(), 30);
    },
  });
};

export function startKommando() {
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && document.querySelector('.nav')) {
      e.preventDefault();
      ACT.cmd();
    }
  });
}
