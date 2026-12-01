// Fokus-Ansicht: Vollbild mit ruhigem, bewegtem Hintergrund und großem Countdown. Sonst nichts.
import { esc } from '../lib/util.js';

const pad = (n) => String(n).padStart(2, '0');

export function openFocus({ title, sub = '', minutes = 25, color = '#ff6b2c' }) {
  const total = Math.max(1, Math.round(minutes)) * 60;
  const endAt = Date.now() + total * 1000;
  const el = document.createElement('div');
  el.className = 'focus';
  el.style.setProperty('--c', color);
  el.innerHTML = `<div class="aurora"><i></i><i></i><i></i></div><div class="stars"></div>
    <div class="fc"><div class="cap">Fokus</div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}
      <div class="clock num" id="fk-t">--:--</div>
      <div class="fbar"><b id="fk-b"></b></div>
      <p class="hint">Handy weg. Tabs zu. Nur das hier.</p>
      <button class="btn" id="fk-x">Fokus beenden</button></div>`;
  document.body.appendChild(el);
  document.body.style.overflow = 'hidden';
  let lock = null;
  navigator.wakeLock?.request?.('screen').then((l) => (lock = l)).catch(() => {});
  let over = false;
  const t = el.querySelector('#fk-t');
  const bar = el.querySelector('#fk-b');
  const tick = () => {
    const left = Math.max(0, Math.round((endAt - Date.now()) / 1000));
    t.textContent = `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
    bar.style.width = `${Math.min(100, ((total - left) / total) * 100)}%`;
    if (left === 0 && !over) {
      over = true;
      el.querySelector('h1').textContent = 'Geschafft.';
      el.querySelector('.hint').textContent = 'Die Zeit ist um. Zurück in die App und abhaken.';
      el.querySelector('#fk-x').textContent = 'Zurück zur App';
      try { navigator.vibrate?.([200, 100, 200]); } catch { /* ohne Vibration */ }
    }
  };
  tick();
  const iv = setInterval(tick, 500);
  const close = () => {
    clearInterval(iv);
    document.removeEventListener('keydown', onKey);
    document.body.style.overflow = '';
    lock?.release?.().catch(() => {});
    el.classList.add('out');
    setTimeout(() => el.remove(), 250);
  };
  const onKey = (e) => e.key === 'Escape' && close();
  document.addEventListener('keydown', onKey);
  el.querySelector('#fk-x').addEventListener('click', close);
  return { close };
}
