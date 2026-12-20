// Sprachbefehle (Titan-Bible TB-015): Morning, Next, Status, Done, Focus, Wasser, Abend.
// Spracherkennung des Browsers (de-DE). Wo es sie nicht gibt (zum Beispiel manche iPhone-Modi), tippt man den Befehl ein.
import * as store from '../core/store.js';
import * as A from '../core/actions.js';
import * as W from '../engine/werkstatt.js';
import * as WS from '../core/werkstatt.js';
import { todayStr } from '../lib/clock.js';
import { fmt } from '../lib/dates.js';
import { esc } from '../lib/util.js';
import { ACT, go } from './nav.js';
import { modal, toast } from './fx.js';
import { icon } from './icons.js';

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

/** Führt einen erkannten Text aus. Gibt die Antwort als Text zurück (wird angezeigt und, wo möglich, vorgelesen). */
export function runBefehl(text) {
  const cmd = W.parseSprache(text);
  const today = todayStr();
  if (!cmd) return 'Das habe ich nicht verstanden. Probier: „Was ist als Nächstes dran?", „Status", „Ich habe 250 ml Wasser getrunken", „Fertig", „Lernen starten".';
  const plan = A.planFor(today);
  if (cmd.cmd === 'wasser') {
    A.addWater(today, cmd.ml);
    return `${cmd.ml} ml Wasser eingetragen. Heute: ${((store.getDay(today).water || 0) / 1000).toFixed(2).replace('.', ',')} Liter.`;
  }
  if (cmd.cmd === 'next') {
    const b = plan.current || plan.blocks.find((x) => x.status === 'pending' && x.dur > 0);
    return b ? `${b.title}, ${b.status === 'running' ? 'läuft schon' : `ab ${fmt(b.start)}`}.` : 'Heute ist nichts mehr offen.';
  }
  if (cmd.cmd === 'status') {
    const st = A.statsFor(today);
    return `Tagesziele ${Math.round(st.frac * 100)} Prozent, Serie ${A.streakNow()} Tage, Wasser ${((store.getDay(today).water || 0) / 1000).toFixed(1).replace('.', ',')} Liter.`;
  }
  if (cmd.cmd === 'morning') {
    const ex = W.nextExam(WS.getExams(), today);
    const cards = WS.srsOverview(today).due;
    const b = plan.blocks.find((x) => x.status === 'pending' && x.dur > 0);
    return [`Guten Morgen. Serie: ${A.streakNow()} Tage.`, b ? `Zuerst: ${b.title} um ${fmt(b.start)}.` : '', ex ? `${ex.title} am ${ex.date.slice(8)}.${ex.date.slice(5, 7)}.` : '', cards ? `${cards} Karteikarten warten.` : ''].filter(Boolean).join(' ');
  }
  if (cmd.cmd === 'done') {
    const b = plan.blocks.find((x) => x.status === 'running' && !x.fixed);
    if (!b) return 'Gerade läuft kein Block, den ich abschließen könnte.';
    ACT['h-done']?.({ dataset: { id: b.id } });
    return `${b.title} abgeschlossen.`;
  }
  if (cmd.cmd === 'focus') {
    go('#/session');
    return 'Lernsitzung geöffnet.';
  }
  if (cmd.cmd === 'evening') {
    go('#/abend');
    return 'Abendcheck geöffnet.';
  }
  return '';
}

function speak(t) {
  try {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'de-DE';
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch {
    /* Vorlesen ist nur ein Zusatz */
  }
}

ACT['v-open'] = () => {
  modal(
    `<h2>${icon('mic', 18)} Sprachbefehl</h2>
     <p class="muted">${SR ? 'Tippe auf Sprechen und sag zum Beispiel „Status" oder „Ich habe 500 ml Wasser getrunken".' : 'Dein Browser kann nicht zuhören. Schreib den Befehl stattdessen.'}</p>
     <div class="row" style="margin-top:8px"><input type="text" id="v-in" maxlength="120" placeholder="z. B. Was ist als Nächstes dran?" aria-label="Befehl"><button class="btn primary" id="v-go">Los</button></div>
     ${SR ? `<div class="btns"><button class="btn" id="v-mic">${icon('mic', 16)} Sprechen</button></div>` : ''}
     <div id="v-out" class="card tight" style="margin-top:10px" hidden></div>`,
    {
      onMount: (m) => {
        const out = m.querySelector('#v-out');
        const run = (t) => {
          const r = runBefehl(t);
          out.hidden = false;
          out.innerHTML = `<small class="muted">${esc(t)}</small><p style="margin-top:4px">${esc(r)}</p>`;
          speak(r);
        };
        m.querySelector('#v-go').onclick = () => run(m.querySelector('#v-in').value);
        m.querySelector('#v-in').addEventListener('keydown', (e) => e.key === 'Enter' && run(e.target.value));
        const mic = m.querySelector('#v-mic');
        if (mic && SR) {
          mic.onclick = () => {
            try {
              const rec = new SR();
              rec.lang = 'de-DE';
              rec.interimResults = false;
              rec.onresult = (e) => {
                const t = e.results[0][0].transcript;
                m.querySelector('#v-in').value = t;
                run(t);
              };
              rec.onerror = () => toast('Ich konnte nichts verstehen. Prüf die Mikrofon-Erlaubnis oder tipp den Befehl.', { kind: 'warn' });
              rec.start();
            } catch {
              toast('Mikrofon nicht verfügbar.', { kind: 'warn' });
            }
          };
        }
      },
    },
  );
};
