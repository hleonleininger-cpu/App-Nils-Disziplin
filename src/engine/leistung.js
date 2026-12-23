// Disziplin-Index und Prognosen. Rein rechnerisch, ohne DOM und Speicher.

/** Neuere Tage zählen mehr: gestern voll, vor zwei Wochen noch gut ein Fünftel. */
const ABFALL = 0.9;

/**
 * Index von 0 bis 100 aus den letzten Tagen (alt nach neu).
 * Ein Tag bringt 60 % fürs Lernen (Kette hält) und 40 % für den Anteil der Tagesziele.
 * rows: [{ frac: 0..1, gelernt: bool, zaehlt: bool }]
 */
export function disziplinIndex(rows) {
  let summe = 0;
  let gewicht = 0;
  [...rows].reverse().forEach((r, alter) => {
    if (!r.zaehlt) return;
    const w = ABFALL ** alter;
    summe += w * ((r.gelernt ? 0.6 : 0) + 0.4 * Math.max(0, Math.min(1, r.frac || 0)));
    gewicht += w;
  });
  return gewicht ? Math.round((summe / gewicht) * 100) : null;
}

/** Veränderung des Index gegenüber dem Stand vor `tage` Tagen. null, wenn es damals noch keine Daten gab. */
export function indexTrend(rows, tage = 7) {
  const jetzt = disziplinIndex(rows);
  const damals = disziplinIndex(rows.slice(0, -tage));
  return jetzt == null || damals == null ? null : jetzt - damals;
}

/** Tage bis zum nächsten Level beim Punkteschnitt der letzten Tage. null ohne Punkte. */
export function tageBisLevel(fehlen, punkteProTag) {
  if (!(punkteProTag > 0)) return null;
  return Math.max(1, Math.ceil(fehlen / punkteProTag));
}

/** Tage, bis die aktuelle Kette den Rekord bricht. 0 heißt: Sie ist gerade der Rekord. */
export function tageBisRekord(streak, rekord) {
  return streak >= rekord ? 0 : rekord - streak + 1;
}

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
/** Treffer für die Kommandozentrale: Wortanfang vor Wortmitte vor verstreuten Buchstaben. */
export function sucheBefehle(liste, text) {
  const q = norm(text.trim());
  if (!q) return liste;
  const wert = (b) => {
    const t = norm(`${b.titel} ${b.worte || ''}`);
    if (t.startsWith(q)) return 3;
    if (t.includes(' ' + q)) return 2;
    if (t.includes(q)) return 1;
    let i = 0;
    for (const c of norm(b.titel)) if (c === q[i]) i++;
    return q.length > 2 && i === q.length ? 0.5 : 0;
  };
  return liste.map((b, i) => ({ b, w: wert(b), i })).filter((x) => x.w > 0).sort((a, b) => b.w - a.w || a.i - b.i).map((x) => x.b);
}
