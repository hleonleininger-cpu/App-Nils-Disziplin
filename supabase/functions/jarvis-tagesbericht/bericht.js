// Tagesbericht für JARVIS: reine Funktionen ohne Datenbankzugriff, damit sie sich testen lassen.
// Der Bericht entsteht nur für einen Tag, an dem der Abendcheck erledigt ist (bestätigtes Tagesergebnis, TB-020).
// Die Serie wird hier nach derselben Regel gezählt wie in src/engine/discipline.js (computeStreak/dayStatus);
// tests/tagesbericht.test.js prüft, dass beide Zählungen übereinstimmen.

const STREAK_MIN = 5; // Minuten Lernen, damit der Tag zählt

const addDays = (date, n) => {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const learnMin = (D) => (D?.learnSec || 0) / 60;

export function dayStatus(D, date, today, meta) {
  if (learnMin(D) >= STREAK_MIN) return 'done';
  if (D?.excuse?.accepted || D?.frei === 'urlaub') return 'excused';
  if (meta?.startDate && date < meta.startDate) return 'none';
  if (date < today) return 'missed';
  if (date === today) return 'open';
  return 'none';
}

export function streakAt(days, today, meta) {
  let n = 0;
  let d = today;
  for (let i = 0; i < 900; i++) {
    const st = dayStatus(days[d], d, today, meta);
    if (st === 'done') n++;
    else if (st === 'excused' || st === 'open') {
      /* hält die Kette, zählt aber nicht */
    } else if (st === 'missed') {
      n += meta?.restores?.[d] || 0;
      break;
    } else break;
    d = addDays(d, -1);
  }
  return n;
}

const MEILENSTEINE = [7, 14, 21, 30, 50, 75, 100, 150, 200, 365];
const WASSER_ZIEL_ML = 3000; // App-Standard; wer ein anderes Ziel eingestellt hat, kann hier abweichen

/** Dinge, die an diesem Tag gut gelaufen sind, als kurze Aussagen. Grundlage für den Echo-Eintrag (TB-016). */
export function erfolge(day, serieAktuell) {
  const out = [];
  if (learnMin(day) >= STREAK_MIN) out.push(`Gelernt: ${round(learnMin(day))} Minuten`);
  if (day.done?.sport || day.done?.handball) out.push('Sport erledigt');
  if ((day.pages || 0) > 0) out.push(`${day.pages} Seiten gelesen`);
  if ((day.water || 0) >= WASSER_ZIEL_ML) out.push('Wasserziel erreicht');
  if ((day.deeds || []).length) out.push(`${day.deeds.length} gute Tat${day.deeds.length > 1 ? 'en' : ''}`);
  if (MEILENSTEINE.includes(serieAktuell)) out.push(`Serie von ${serieAktuell} Tagen erreicht`);
  return out;
}

const round = (x) => Math.round(x * 10) / 10;

/**
 * day: Tageslog (Wert von data.v), days: Datum -> Tageslog (für die Serie), meta: Wert von streak.data.v,
 * homework: Liste der Hausaufgaben (ohne Grabsteine). Gibt null zurück, solange der Abendcheck nicht erledigt ist.
 */
export function baueBericht({ date, day, days = {}, meta = null, homework = [] }) {
  if (!day?.evening?.done) return null;
  const erledigt = Object.entries(day.done || {})
    .filter(([id]) => id !== 'lunch')
    .map(([id, v]) => ({ id, minuten: Number((v && v.min) ?? 0) || 0 }));
  const hw = homework.filter(Boolean);
  const serie = streakAt({ ...days, [date]: day }, date, meta);
  return {
    datum: date,
    abendcheck: { um_minute: day.evening.at ?? null, bewertung: day.evening.rating ?? null, gebet: Boolean(day.evening.prayer), eigene_worte: Boolean(day.evening.words) },
    lernen: { minuten: round(learnMin(day)), zukunftswissen_minuten: round((day.futureSec || 0) / 60), streak_zaehlt: learnMin(day) >= STREAK_MIN },
    serie: { aktuell: serie, punkte: meta?.points ?? null },
    erfolge: erfolge(day, serie),
    wasser_ml: day.water || 0,
    seiten_gelesen: day.pages || 0,
    gute_taten: (day.deeds || []).length,
    erledigte_bloecke: erledigt,
    begruendung: day.excuse ? { kategorie: day.excuse.cat ?? null, akzeptiert: Boolean(day.excuse.accepted) } : null,
    hausaufgaben: { offen: hw.filter((h) => !h.done).length },
  };
}
