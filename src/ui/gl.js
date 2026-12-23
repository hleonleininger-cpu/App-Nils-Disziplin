// Kleiner WebGL-Unterbau für den Energiekern und die Lernstadt. Keine Bibliothek, nur das Nötige.
export const wenigBewegung = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function programm(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [typ, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(typ);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Programm: ' + gl.getProgramInfoLog(p));
  const orte = {};
  return { p, u: (n) => (n in orte ? orte[n] : (orte[n] = gl.getUniformLocation(p, n))) };
}

/**
 * Zeichenschleife mit Rücksicht: läuft nur, wenn die Fläche sichtbar ist, senkt die Auflösung auf langsamen Geräten
 * und steht am Ende still, wenn das Gerät gar nicht hinterherkommt. Bei „weniger Bewegung“ gibt es nur Standbilder.
 */
export function schleife(canvas, zeichne, { maxDpr = 2 } = {}) {
  let raf = 0;
  let sichtbar = true;
  let skala = 1;
  let letzte = 0;
  let langsam = 0;
  let still = wenigBewegung();
  const groesse = () => {
    const d = Math.min(maxDpr, window.devicePixelRatio || 1) * skala;
    const w = Math.max(1, Math.round(canvas.clientWidth * d));
    const h = Math.max(1, Math.round(canvas.clientHeight * d));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
  const bild = (t) => {
    raf = 0;
    if (!canvas.isConnected || !sichtbar || document.hidden) return (letzte = 0);
    groesse();
    const dt = letzte ? t - letzte : 16;
    letzte = t;
    langsam = dt > 30 ? langsam + 1 : Math.max(0, langsam - 0.5);
    if (langsam > 8) {
      langsam = 0;
      if (skala > 0.5) skala = Math.max(0.5, skala * 0.75);
      else if (dt > 70) still = true;
    }
    zeichne(t / 1000, Math.min(0.05, dt / 1000));
    if (!still) raf = requestAnimationFrame(bild);
  };
  const an = () => {
    if (!raf) raf = requestAnimationFrame(bild);
  };
  const blick = new IntersectionObserver((e) => {
    sichtbar = e[e.length - 1].isIntersecting;
    if (sichtbar) an();
  });
  blick.observe(canvas);
  const wach = () => !document.hidden && an();
  document.addEventListener('visibilitychange', wach);
  window.addEventListener('resize', an);
  an();
  const stopp = () => {
    cancelAnimationFrame(raf);
    blick.disconnect();
    document.removeEventListener('visibilitychange', wach);
    window.removeEventListener('resize', an);
  };
  return { an, stopp };
}

/** Drehen mit Finger oder Maus samt Nachlauf. Senkrechtes Wischen scrollt weiter die Seite. */
export function drehbar(canvas, z, { tipp, neu } = {}) {
  let start = null;
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY, weg: 0 };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = { x: e.clientX, y: e.clientY, weg: start.weg + Math.abs(dx) + Math.abs(dy) };
    z.gier += dx * 0.008;
    z.nick += dy * 0.006;
    z.schwung = dx * 0.008;
    neu?.();
  });
  const ende = (e) => {
    if (start && start.weg < 8 && e.type === 'pointerup') tipp?.(e);
    start = null;
    neu?.();
  };
  canvas.addEventListener('pointerup', ende);
  canvas.addEventListener('pointercancel', ende);
  return { haelt: () => !!start };
}
