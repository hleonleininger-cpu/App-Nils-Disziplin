// Ferien und Urlaub: Was für ein freier Tag ist das? Reine Funktionen.
// Selbst Eingetragenes steht am Tag (D.frei = 'urlaub' | 'frei'), NRW-Ferien und Feiertage stehen in data/ferien.js.
import { FERIEN, FEIERTAGE } from '../data/ferien.js';
import { addDays } from '../lib/dates.js';

/** null (normaler Tag) oder { art: 'frei' | 'urlaub', name }. */
export function freiAm(date, D) {
  if (D?.frei === 'urlaub') return { art: 'urlaub', name: 'Urlaub' };
  if (D?.frei === 'frei') return { art: 'frei', name: 'Schulfrei' };
  const f = FERIEN.find(([von, bis]) => date >= von && date <= bis);
  if (f) return { art: 'frei', name: f[2] };
  return FEIERTAGE.includes(date) ? { art: 'frei', name: 'Feiertag' } : null;
}

/** Die laufenden oder nächsten Ferien. */
export function naechsteFerien(date) {
  const f = FERIEN.find(([, bis]) => bis >= date);
  return f ? { von: f[0], bis: f[1], name: f[2] } : null;
}

/** Selbst eingetragene Zeiträume ab heute: zusammenhängende Tage gleicher Art. */
export function freiBloecke(days, today) {
  const out = [];
  for (const d of Object.keys(days).filter((k) => k >= today && days[k]?.frei).sort()) {
    const art = days[d].frei;
    const last = out[out.length - 1];
    if (last && last.art === art && addDays(last.bis, 1) === d) last.bis = d;
    else out.push({ art, von: d, bis: d });
  }
  return out;
}
