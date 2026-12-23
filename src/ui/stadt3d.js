// Lernstadt: jeder Lerntag ist ein Turm, die Höhe sind die Minuten. Ziehen dreht, Tippen zeigt den Tag.
import { farbeGl } from '../lib/farbe.js';
import { programm, schleife, drehbar } from './gl.js';

const VS = `attribute vec3 p;attribute vec3 n;attribute vec4 f;attribute vec2 o;
uniform mat4 M;uniform float uT,uS,uWahl;varying vec3 vN,vF;varying float vY,vH,vW;
void main(){float g=clamp(uT*1.5-o.x*1.1,0.,1.);g=1.-pow(1.-g,3.);
 vec3 q=p;float hoch=q.y*g;vH=f.w;vY=hoch;q.y=hoch*uS;vN=n;vF=f.rgb;vW=abs(o.y-uWahl)<.5?1.:0.;gl_Position=M*vec4(q,1.);}`;
const FS = `precision highp float;varying vec3 vN,vF;varying float vY,vH,vW;uniform float uS;
void main(){float l=.42+.5*max(dot(vN,normalize(vec3(.5,.9,.35))),0.);
 float k=vH>.01?clamp(vY/2.6,0.,1.):0.;
 vec3 c=vF*l*(.55+.75*k);
 if(vH>.2){if(abs(vN.y)<.5){float s=step(.45,fract(vY*7.));c+=vF*s*.22;}else c+=vF*.45;}
 c+=vec3(1.,.9,.7)*vW*.55;
 float a=uS<0.?.2*(1.-clamp(vY*.55,0.,1.)):1.;
 gl_FragColor=vec4(c*a,a);}`;
const FARBE = { none: [0.13, 0.14, 0.18], open: [0.3, 0.24, 0.2], missed: [0.85, 0.16, 0.22], excused: [0.36, 0.42, 0.95] };
const lernFarbe = (m) => { const k = Math.min(1, m / 60); return farbeGl().map((v) => v + (1 - v) * 0.4 * k); };

const mul = (a, b) => { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[i * 4 + j] += b[i * 4 + k] * a[k * 4 + j]; return r; };
const persp = (f, s, n, w) => { const t = 1 / Math.tan(f / 2); return [t / s, 0, 0, 0, 0, t, 0, 0, 0, 0, (w + n) / (n - w), -1, 0, 0, (2 * w * n) / (n - w), 0]; };
const drehX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; };
const drehY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; };
const schieb = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const SEITEN = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];

function netz(tage, wochen) {
  const v = [];
  const orte = [];
  tage.forEach((t, i) => {
    const x = (t.w - (wochen - 1) / 2) * 1.02;
    const z = (t.i - 3) * 1.02;
    const h = t.status === 'done' ? 0.25 + Math.min(t.min, 120) / 34 : t.status === 'missed' ? 0.16 : 0.07;
    const c = t.status === 'done' ? lernFarbe(t.min) : FARBE[t.status] || FARBE.none;
    const b = 0.4;
    orte.push([x, h, z]);
    for (const n of SEITEN) {
      const e = n[1] ? [[-b, h, -b], [-b, h, b], [b, h, b], [b, h, -b]]
        : n[0] ? [[n[0] * b, 0, -b], [n[0] * b, h, -b], [n[0] * b, h, b], [n[0] * b, 0, b]]
          : [[-b, 0, n[2] * b], [-b, h, n[2] * b], [b, h, n[2] * b], [b, 0, n[2] * b]];
      for (const j of [0, 1, 2, 0, 2, 3]) v.push(x + e[j][0], e[j][1], z + e[j][2], ...n, ...c, t.status === 'done' ? h : 0, t.w / wochen, i);
    }
  });
  return { v: new Float32Array(v), orte };
}

/** tage: [{ w, i, date, min, status }]. waehle(tag) wird beim Antippen gerufen. */
export function zeigeStadt(host, tage, wochen, waehle) {
  const canvas = document.createElement('canvas');
  canvas.className = 'stadt-canvas';
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return false;
  const pr = programm(gl, VS, FS);
  const { v, orte } = netz(tage, wochen);
  gl.useProgram(pr.p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
  [['p', 3, 0], ['n', 3, 3], ['f', 4, 6], ['o', 2, 10]].forEach(([name, g, ab]) => {
    const a = gl.getAttribLocation(pr.p, name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, g, gl.FLOAT, false, 48, ab * 4);
  });
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const z = { gier: -0.6, nick: 0.62, schwung: 0, zeit: matchMedia('(prefers-reduced-motion: reduce)').matches ? 9 : 0, wahl: -1 };
  let M = null;
  let lauf = null;
  const griff = drehbar(canvas, z, {
    neu: () => lauf?.an(),
    tipp: (e) => {
      if (!M) return;
      const r = canvas.getBoundingClientRect();
      const mx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const my = 1 - ((e.clientY - r.top) / r.height) * 2;
      let best = [-1, 0.03];
      orte.forEach(([x, h, y], i) => [h, h / 2].forEach((yy) => {
        const w = M[3] * x + M[7] * yy + M[11] * y + M[15];
        const px = (M[0] * x + M[4] * yy + M[8] * y + M[12]) / w;
        const py = (M[1] * x + M[5] * yy + M[9] * y + M[13]) / w;
        const d = ((px - mx) * r.width / r.height) ** 2 + (py - my) ** 2;
        if (d < best[1]) best = [i, d];
      }));
      z.wahl = best[0];
      if (best[0] >= 0) waehle(tage[best[0]]);
      lauf?.an();
    },
  });
  lauf = schleife(canvas, (t, dt) => {
    z.zeit += dt;
    if (!griff.haelt()) {
      z.gier += z.schwung + dt * 0.05;
      z.schwung *= 0.93;
    }
    z.nick = Math.max(0.18, Math.min(1.35, z.nick));
    const s = canvas.width / canvas.height;
    const weit = Math.max(s > 1.6 ? 11 : 14, Math.hypot(wochen, 7) * (s > 1.6 ? 0.95 : 1.75 / Math.max(0.6, s)));
    M = mul(persp(0.75, s, 0.1, 200), mul(schieb(0, -0.5, -weit), mul(drehX(z.nick), drehY(z.gier))));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(pr.u('M'), false, M);
    gl.uniform1f(pr.u('uT'), z.zeit);
    gl.uniform1f(pr.u('uWahl'), z.wahl);
    gl.uniform1f(pr.u('uS'), -1); // Spiegelung im Boden
    gl.drawArrays(gl.TRIANGLES, 0, v.length / 12);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(pr.u('uS'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, v.length / 12);
  });
  host.appendChild(canvas);
  lauf.an();
  return () => {
    lauf.stopp();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}
