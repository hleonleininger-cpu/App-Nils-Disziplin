// Akzentfarbe wie im JARVIS-HUD (gleiche Namen). Gilt nur für dieses Gerät.
const KEY = 'disziplin.farbe';
export const FARBEN = [
  ['orange', 'Orange', '#ff7a1a'], ['gold', 'Gold', '#ffc23c'], ['gelb', 'Gelb', '#ffe838'], ['limette', 'Limette', '#a6ff2e'],
  ['gruen', 'Grün', '#2ee66b'], ['tuerkis', 'Türkis', '#1fe0c0'], ['cyan', 'Cyan', '#2fb8ff'], ['eisblau', 'Eisblau', '#9fd8ff'],
  ['blau', 'Blau', '#3b6bff'], ['indigo', 'Indigo', '#6a5cff'], ['violett', 'Violett', '#a855f7'], ['magenta', 'Magenta', '#e83cff'],
  ['pink', 'Pink', '#ff4fb8'], ['rot', 'Rot', '#ff3b6b'], ['koralle', 'Koralle', '#ff7a66'], ['weiss', 'Weiß', '#dfe8f5'],
];
const teile = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const zuHex = (t) => '#' + t.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export const mischen = (a, b, anteil) => zuHex(teile(a).map((v, i) => v + (teile(b)[i] - v) * anteil));
const lum = (h) => teile(h).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
export const kontrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** CSS-Variablen für eine Farbe. Der Akzent wird so weit auf- oder abgedunkelt, bis er lesbar ist. */
export function farbVars(name, dunkel) {
  const roh = (FARBEN.find(([id]) => id === name) || FARBEN[0])[2];
  const grund = dunkel ? '#12151b' : '#ffffff';
  let accent = roh;
  for (let i = 1; i <= 20 && kontrast(accent, grund) < 4.5; i++) accent = mischen(roh, dunkel ? '#ffffff' : '#000000', i / 20);
  return {
    '--accent': accent,
    '--accent-ink': kontrast('#14100c', accent) >= 4.5 ? '#14100c' : '#ffffff',
    '--orange': roh,
    '--hi': mischen(roh, '#ffffff', 0.25),
    '--lo': mischen(roh, '#000000', 0.08),
  };
}

export function getFarbe() {
  try {
    const v = localStorage.getItem(KEY);
    return FARBEN.some(([id]) => id === v) ? v : 'orange';
  } catch {
    return 'orange';
  }
}

export function setFarbe(name) {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    /* ohne Speicher gilt die Wahl nur bis zum Neuladen */
  }
}

/** Orange ist der Standard aus styles.css: dafür werden die Variablen nur entfernt. */
export function applyFarbe(dunkel, name = getFarbe()) {
  const stil = document.documentElement.style;
  for (const [k, v] of Object.entries(farbVars(name, dunkel))) {
    if (name === 'orange') stil.removeProperty(k);
    else stil.setProperty(k, v);
  }
}

/** Die gewählte Farbe als [r, g, b] von 0 bis 1, für die 3D-Ansichten. */
export const farbeGl = () => teile(FARBEN.find(([id]) => id === getFarbe())[2]).map((v) => v / 255);
