import * as A from '../core/actions.js';
import * as store from '../core/store.js';
import { icon } from './icons.js';
import { modal } from './fx.js';
import { esc, addressed } from '../lib/util.js';
import * as sync from '../core/sync.js';

export function showOnboarding(done) {
  const S = store.getSettings();
  modal(`<div class="big-msg"><div class="big-ic">${icon('flame', 30)}</div><h1 style="margin-top:12px">Disziplin</h1><p style="margin-top:6px"><b>Disziplin schlägt Motivation.</b></p>
    <p class="muted" style="margin-top:8px">${esc(addressed(S, 'diese App führt dich'))} durch den Tag und sagt dir jederzeit, was als Nächstes dran ist.</p></div>
    ${sync.isLoggedIn()
      ? `<div class="btns"><button class="btn primary big" id="ob-fresh">Los geht's</button></div><p class="muted" style="font-size:12px;margin-top:8px">Du bist angemeldet. Deine Daten liegen in der Cloud und sind auf allen Geräten gleich.</p>`
      : `<div class="btns"><button class="btn primary big" id="ob-demo">Mit Testdaten starten</button></div><div class="btns"><button class="btn big" id="ob-fresh">Sauber starten</button></div><p class="muted" style="font-size:12px;margin-top:8px">Testdaten: 14 Tage Verlauf mit einem verpassten und einem entschuldigten Tag. Jederzeit unter Mehr wieder löschbar.</p>`}`,
    {
      dismissable: false,
      onMount: (m, close) => {
        const demo = m.querySelector('#ob-demo');
        if (demo) demo.onclick = () => { A.loadDemoData(); close(); done(); };
        m.querySelector('#ob-fresh').onclick = () => { A.startFresh(); close(); done(); };
      },
    });
}
