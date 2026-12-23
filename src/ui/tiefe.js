// Räumliche Kacheln am Computer: Sie neigen sich zur Maus, das Licht wandert mit. Auf dem Handy übernimmt das Scrollen (CSS).
const ZIEL = '.dash .tile, .dash .hero, .wk-tile, .kpi';
export function startTiefe() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let alt = null;
  const weg = () => {
    alt?.classList.remove('neigt');
    alt = null;
  };
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest?.(ZIEL);
    if (el !== alt) weg();
    if (!el) return;
    alt = el;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const kraft = Math.min(9, 2200 / Math.max(r.width, r.height));
    el.style.setProperty('--ry', `${((x - 0.5) * kraft).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${((0.5 - y) * kraft).toFixed(2)}deg`);
    el.style.setProperty('--lx', `${(x * 100).toFixed(1)}%`);
    el.style.setProperty('--ly', `${(y * 100).toFixed(1)}%`);
    el.classList.add('neigt');
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', weg);
}
