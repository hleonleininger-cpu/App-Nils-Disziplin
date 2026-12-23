// Der Energiekern auf Heute: glühende Kugel, ein Ring je Tagesziel. Alles echte Daten, gezeichnet im Fragment-Shader.
import { programm, schleife, drehbar } from './gl.js';

import { farbeGl } from '../lib/farbe.js';
const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS = `precision highp float;
uniform vec2 uR;uniform float uT,uE,uP,uGier,uNick;uniform vec4 uZ;uniform vec3 uF[4];uniform vec3 uC;
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1,0,0,0,c,s,0,-s,c);}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0,-s,0,1,0,s,0,c);}
mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0,-s,c,0,0,0,1);}
void main(){
 vec2 q=(gl_FragCoord.xy*2.-uR)/min(uR.x,uR.y);
 vec3 o=vec3(0,0,6.2),d=normalize(vec3(q,-2.55));
 mat3 W=ry(uGier)*rx(uNick);
 vec3 c=vec3(0);
 float b=dot(o,d),k=dot(o,o)-1.,D=b*b-k,tK=1e5;
 float nah=length(o-d*b);
 float puls=1.+.05*sin(uT*1.7);
 c+=uC*(.05+.2*uE)*puls/(.08+pow(max(nah-.9,0.),1.6)*2.6)*.32;
 if(D>0.){
  tK=-b-sqrt(D);
  vec3 N=o+d*tK,L=N*W;
  float w=uT*.1;
  float a=fbm(L*2.1+vec3(w,-w,w*.6));
  float r=1.-abs(2.*fbm(L*2.6+a*1.7+vec3(0,uT*.07,0))-1.);
  float riss=pow(clamp(r,0.,1.),mix(15.,5.5,uE));
  float fein=pow(1.-abs(2.*n(L*9.+a*3.)-1.),9.)*.35;
  float F=pow(1.-max(dot(N,-d),0.),2.6);
  vec3 stein=vec3(.028,.024,.03)+vec3(.05,.035,.03)*a;
  vec3 li=normalize(vec3(-.55,.75,.6));
  float di=max(dot(N,li),0.);
  float sp=pow(max(dot(reflect(d,N),li),0.),48.);
  vec3 glut=mix(uC*.8,mix(uC,vec3(1),.55),riss);
  c=stein*(.35+1.5*di)+glut*(riss+fein*uE)*(.55+1.9*uE)*puls;
  c+=uC*F*(.45+.9*uE)+vec3(1.,.93,.85)*sp*.75;
 }
 for(int i=0;i<4;i++){
  float f=float(i),R=1.36+f*.215;
  mat3 K=W*rz(f*.9+.3)*rx(.92+f*.23+.05*sin(uT*.4+f));
  vec3 ol=o*K,dl=d*K;
  float t=-ol.z/dl.z;
  if(t<0.)continue;
  vec3 P=ol+dl*t;
  float rr=length(P.xy),A=atan(P.y,P.x);
  float an=fract(A/6.2831853+uT*(.018+.007*f)*(mod(f,2.)<.5?1.:-1.));
  float z=i==0?uZ.x:i==1?uZ.y:i==2?uZ.z:uZ.w;
  vec3 fb=i==0?uF[0]:i==1?uF[1]:i==2?uF[2]:uF[3];
  float vo=t<tK?1.:0.;
  float e=abs(rr-R),px=fwidth_(uR);
  float band=1.-smoothstep(.028,.028+px*1.5,e);
  float gl=exp(-e*26.);
  float voll=(1.-smoothstep(z-.003,z+.003,an))*step(.001,z);
  float kopf=exp(-abs(an-z)*70.)*step(.001,z)*step(z,.999);
  float strich=.6+.4*step(.35,fract(an*72.));
  c+=vo*(fb*band*(voll*1.15+.13*strich)+fb*gl*voll*.42+vec3(1.,.95,.85)*(kopf*(band+gl*.9)));
 }
 float st=length(q);
 c+=mix(uC,vec3(1),.15)*exp(-pow((st-uP*2.6)*9.,2.))*step(.001,uP)*(1.-uP)*1.5;
 for(int i=0;i<16;i++){
  float f=float(i);
  float hz=fract(sin(f*12.9)*437.5),ph=fract(uT*(.03+.05*hz)+hz*7.);
  float an=f*2.4+uT*.1*(hz-.5);
  vec2 pp=vec2(cos(an),sin(an))*(.42+ph*1.15);
  c+=mix(uC,vec3(1),.2)*(.00016+.0003*uE)/(dot(q-pp,q-pp)+.00012)*(1.-ph)*smoothstep(0.,.2,ph)*(D>0.?0.:1.);
 }
 c=1.-exp(-c*1.55);
 c=pow(c,vec3(.92));
 float al=clamp(max(c.r,max(c.g,c.b))*1.25,0.,1.);
 if(D>0.)al=1.;
 gl_FragColor=vec4(c,al);
}`.replace('fwidth_(uR)', '4.6/min(uR.x,uR.y)');

export const ZIEL_FARBEN = ['#ff7a1a', '#ff3d6e', '#ffd166', '#38bdf8'];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

let K = null;
function bauen() {
  const canvas = document.createElement('canvas');
  canvas.className = 'kern-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const pr = programm(gl, VS, FS);
  gl.useProgram(pr.p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr.p, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  gl.uniform3fv(pr.u('uF'), ZIEL_FARBEN.flatMap(rgb));
  const z = { gier: 0.5, nick: 0.25, schwung: 0, ziel: [0, 0, 0, 0], ist: [0, 0, 0, 0], e: 0, eIst: 0, puls: 0 };
  let lauf = null;
  const griff = drehbar(canvas, z, { tipp: () => { z.puls = 0.001; lauf?.an(); }, neu: () => lauf?.an() });
  let tot = false;
  canvas.addEventListener('webglcontextlost', () => { tot = true; canvas.parentElement?.classList.remove('hat3d'); canvas.remove(); K = null; });
  let erstes = true;
  lauf = schleife(canvas, (t, dt) => {
    if (tot) return;
    if (!griff.haelt()) {
      z.gier += z.schwung + dt * 0.12;
      z.schwung *= 0.94;
      z.nick += (0.25 - z.nick) * dt * 0.8;
    }
    z.nick = Math.max(-1.2, Math.min(1.2, z.nick));
    const weich = erstes && matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-dt * 2.2);
    erstes = false;
    z.ist = z.ist.map((v, i) => v + (z.ziel[i] - v) * weich);
    z.eIst += (z.e - z.eIst) * weich;
    if (z.puls) z.puls = z.puls >= 1 ? 0 : z.puls + dt * 0.9;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(pr.u('uR'), canvas.width, canvas.height);
    gl.uniform1f(pr.u('uT'), t % 4000);
    gl.uniform1f(pr.u('uE'), z.eIst);
    gl.uniform3fv(pr.u('uC'), farbeGl());
    gl.uniform1f(pr.u('uP'), z.puls);
    gl.uniform1f(pr.u('uGier'), z.gier);
    gl.uniform1f(pr.u('uNick'), z.nick);
    gl.uniform4f(pr.u('uZ'), ...z.ist);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }, { maxDpr: 1.6 });
  return { canvas, z, lauf };
}

/** Hängt den Kern in die Bühne. Die Fläche bleibt über Neuzeichnungen der Seite hinweg dieselbe, damit nichts springt. */
export function zeigeKern(host, { ziele, energie }) {
  K = K || bauen();
  if (!K) return;
  const summe = ziele.reduce((a, b) => a + b, 0);
  if (K.summe != null && summe > K.summe + 0.001) K.z.puls = 0.001;
  K.summe = summe;
  K.z.ziel = [0, 1, 2, 3].map((i) => ziele[i] || 0);
  K.z.e = energie;
  if (K.canvas.parentElement !== host) host.appendChild(K.canvas);
  host.classList.add('hat3d');
  K.lauf.an();
}
