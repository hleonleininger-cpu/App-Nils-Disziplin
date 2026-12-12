// Nachrichten des Tages (Tagesschau-Schlagzeilen) für den Abendcheck. Holt sie von der Edge Function
// tagesschau-heute und merkt sich das Ergebnis pro Tag im Browser (nicht im Sync, kein Datenbestand).
import { cloudConfigured } from './sync.js';

const FN = `${import.meta.env.VITE_SUPABASE_URL || ''}/functions/v1/tagesschau-heute`;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const CACHE = 'disziplin.news';
const MAX_AGE = 30 * 60 * 1000;

const readCache = () => {
  try {
    return JSON.parse(localStorage.getItem(CACHE) || 'null');
  } catch {
    return null;
  }
};

/** Liefert { items, day, at } oder wirft einen Fehler mit verständlicher Meldung. */
export async function loadNews({ force = false } = {}) {
  const c = readCache();
  if (!force && c && Date.now() - c.at < MAX_AGE && c.items?.length) return c;
  if (!cloudConfigured) throw new Error('Die Nachrichten brauchen die Verbindung zur Cloud.');
  const r = await fetch(FN, { headers: { apikey: KEY }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) {
    if (c?.items?.length) return { ...c, old: true };
    throw new Error('Die Nachrichten sind gerade nicht erreichbar.');
  }
  const j = await r.json();
  const out = { day: j.day, items: j.items || [], at: Date.now() };
  try {
    localStorage.setItem(CACHE, JSON.stringify(out));
  } catch {
    /* Zwischenspeicher ist nur Komfort */
  }
  return out;
}
