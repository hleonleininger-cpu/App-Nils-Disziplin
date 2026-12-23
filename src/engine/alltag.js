// Rechnen für die Alltags-Kacheln: Listen, Supplements, Essen und Stimmung.
export const MOODS = [[1, '😞', 'Schlecht'], [2, '🙁', 'Mäßig'], [3, '😐', 'Okay'], [4, '🙂', 'Gut'], [5, '😄', 'Super']];
export const MEALS = [['frueh', 'Frühstück'], ['mittag', 'Mittagessen'], ['abend', 'Abendessen'], ['snack', 'Snacks']];

/** Ein Punkt je Zeile: gekürzt, ohne Leerzeilen und Doppelte. */
export function lines(src, max = 20) {
  const all = Array.isArray(src) ? src : String(src || '').split('\n');
  return [...new Set(all.map((s) => String(s).trim().slice(0, 60)).filter(Boolean))].slice(0, max);
}

export function cleanAlltag(src) {
  const lists = (src?.lists || [])
    .map((l, i) => ({ id: String(l.id || `l${i}`), name: String(l.name || '').trim().slice(0, 40), items: lines(l.items) }))
    .filter((l) => l.items.length)
    .map((l) => ({ ...l, name: l.name || 'Liste' }))
    .slice(0, 8);
  return { lists, supps: lines(src?.supps) };
}

export const listKey = (id) => (item) => `l:${id}:${item}`;
export const suppKey = (item) => `s:${item}`;
export const progress = (items, keyOf, checks) => ({ done: items.filter((x) => checks?.[keyOf(x)]).length, total: items.length });

/** Stimmung aus dem Tagebuch als Bewertung mitzählen, wo es keinen Abendcheck mit Bewertung gibt. */
export function withMood(days, diary) {
  const out = { ...days };
  for (const [date, e] of Object.entries(diary)) {
    if (!e?.mood || typeof out[date]?.evening?.rating === 'number') continue;
    out[date] = { ...out[date], evening: { ...out[date]?.evening, rating: e.mood } };
  }
  return out;
}

export const tipSupps = (done, total) => (!total ? 'Trag deine einmal ein, dann hakst du sie hier ab.' : done >= total ? 'Alles genommen.' : `Noch ${total - done} offen.`);
export const tipEssen = (n) => (!n ? 'Kurz notieren, was du gegessen hast.' : n >= 3 ? 'Drei Mahlzeiten drin. Gut.' : 'Lass keine Mahlzeit aus.');
export function tipStimmung(mood) {
  if (!mood) return 'Ein Tipp reicht: Wie geht es dir?';
  if (mood <= 2) return 'Schwerer Tag. Rede mit jemandem, dem du vertraust.';
  return mood >= 4 ? 'Schön. Merk dir, was gut war.' : 'Okay ist okay.';
}
