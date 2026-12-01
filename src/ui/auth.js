import * as sync from '../core/sync.js';
import { esc } from '../lib/util.js';
import { icon } from './icons.js';
import { ACT } from './nav.js';
import { reportError } from '../lib/errlog.js';

export function authHtml(msg = '', kind = 'err') {
  return `<div class="big-msg" style="margin-top:40px"><div class="big-ic">${icon('flame', 30)}</div><h1 style="margin-top:12px">Disziplin</h1><p class="muted">Melde dich an, damit alles auf iPhone, MacBook und PC gleich ist.</p></div>
  <div class="card"><label class="f" style="margin-top:0">E-Mail</label><input type="email" id="au-mail" autocomplete="email" inputmode="email">
  <label class="f">Passwort</label><input type="password" id="au-pw" autocomplete="current-password">
  <div class="btns"><button class="btn primary" data-act="au-in">Anmelden</button><button class="btn" data-act="au-up">Konto anlegen</button></div>
  ${msg ? `<p class="${kind === 'ok' ? 'ok' : 'err'}" role="status">${esc(msg)}</p>` : ''}
  <hr><details><summary>Anmelden mit Code per E-Mail</summary><div class="btns"><button class="btn" data-act="au-code">Code senden</button></div><input type="text" id="au-tok" placeholder="6-stelliger Code" inputmode="numeric" style="margin-top:8px"><div class="btns"><button class="btn" data-act="au-verify">Code prüfen</button></div></details></div>
  <div class="btns"><button class="btn ghost" data-act="au-skip">Ohne Anmeldung weitermachen (nur dieses Gerät)</button></div>`;
}

const val = (id) => document.getElementById(id)?.value.trim();
export function germanAuthError(msg = '') {
  const m = String(msg);
  if (/invalid login credentials/i.test(m)) return 'E-Mail oder Passwort stimmt nicht.';
  if (/already registered|already been registered/i.test(m)) return 'Dieses Konto gibt es schon. Melde dich an.';
  if (/at least (\d+) characters/i.test(m)) return `Das Passwort ist zu kurz (mindestens ${m.match(/at least (\d+)/i)[1]} Zeichen).`;
  if (/email not confirmed/i.test(m)) return 'Die E-Mail ist noch nicht bestätigt. Schau in dein Postfach.';
  if (/valid email|invalid email|unable to validate email/i.test(m)) return 'Das ist keine gültige E-Mail-Adresse.';
  if (/rate limit|too many/i.test(m)) return 'Zu viele Versuche. Warte kurz und probiere es dann nochmal.';
  if (/failed to fetch|network|load failed/i.test(m)) return 'Keine Verbindung. Prüfe dein Internet und versuche es nochmal.';
  if (/signups? not allowed|signup is disabled/i.test(m)) return 'Neue Konten sind ausgeschaltet.';
  if (/token has expired|otp/i.test(m)) return 'Der Code ist falsch oder abgelaufen.';
  return m;
}
async function wrap(fn) {
  try {
    await fn();
    location.reload();
  } catch (e) {
    // Erfolgsmeldungen (Konto angelegt, E-Mail bestätigen) grün, Fehler rot
    document.getElementById('app').innerHTML = e?.ok ? authHtml(e.message, 'ok') : authHtml(germanAuthError(e.message || String(e)));
  }
}
ACT['au-in'] = () => wrap(() => sync.signIn(val('au-mail'), document.getElementById('au-pw').value));
ACT['au-up'] = () => wrap(async () => {
  const invite = new URLSearchParams(location.search).get('invite') || '';
  const r = await sync.signUp(val('au-mail'), document.getElementById('au-pw').value, invite);
  if (!r.session) throw Object.assign(new Error('Konto angelegt. Bestätige die E-Mail (Link im Postfach), dann melde dich an.'), { ok: true });
});
ACT['au-code'] = async () => {
  try {
    await sync.sendCode(val('au-mail'));
    alert('Code ist unterwegs. Schau ins Postfach.');
  } catch (e) {
    alert(germanAuthError(e.message));
  }
};
ACT['au-verify'] = () => wrap(() => sync.verifyCode(val('au-mail'), val('au-tok')));
ACT['au-skip'] = () => {
  try {
    localStorage.setItem('disziplin.skipAuth', '1');
  } catch (e) {
    reportError('Einstellung „ohne Konto“ konnte nicht gespeichert werden', e, { visible: true });
  }
  location.reload();
};
