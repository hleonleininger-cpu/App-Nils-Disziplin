// Rechnen für die Kacheln zum Anfassen: Schlaf-Regler, Fokus-Uhr und die kurzen Tipps (feste Regeln).
export const DIAL = { min: 180, max: 720, step: 15 };
export const clampSleep = (m) => Math.max(DIAL.min, Math.min(DIAL.max, Math.round(m / DIAL.step) * DIAL.step));

/** Zeigerposition relativ zur Mitte des Halbkreises (y nach unten) als Schlafdauer. */
export function dialMinutes(dx, dy) {
  const winkel = dy > 0 ? (dx < 0 ? Math.PI : 0) : Math.atan2(Math.abs(dy), dx);
  return clampSleep(DIAL.min + (1 - winkel / Math.PI) * (DIAL.max - DIAL.min));
}

export const timer = (minutes) => ({ total: minutes * 60, left: minutes * 60, endAt: null });
export const rest = (t, now) => (t.endAt ? Math.max(0, Math.ceil((t.endAt - now) / 1000)) : t.left);
export const start = (t, now) => ({ ...t, endAt: now + (rest(t, now) || t.total) * 1000 });
export const pause = (t, now) => ({ ...t, left: rest(t, now), endAt: null });

export function readTimer(text) {
  try {
    const t = JSON.parse(text);
    if (t.total > 0 && t.left >= 0 && (t.endAt === null || t.endAt > 0)) return { total: t.total, left: t.left, endAt: t.endAt };
  } catch {
    // nichts Brauchbares gespeichert
  }
  return timer(25);
}

const zahl = (n) => n.toLocaleString('de-DE');

/** Zwischen 8 und 20 Uhr sollte das Wasser gleichmäßig wachsen. */
export function tipWasser(ml, ziel, nowMin) {
  if (ml >= ziel) return 'Wasserziel geschafft.';
  const soll = ziel * Math.max(0, Math.min(1, (nowMin - 480) / 720));
  return ml < soll - 500 ? 'Du liegst zurück: jetzt ein großes Glas.' : `Gut dabei. Noch ${ziel - ml} ml.`;
}
export function tipSchlaf(min, ziel) {
  if (min == null) return 'Trag ein, wie lange du geschlafen hast.';
  if (min >= ziel) return 'Ausgeschlafen. Nimm dir zuerst das Schwerste.';
  return min < ziel - 60 ? 'Kurze Nacht. Heute 30 Minuten früher ins Bett.' : 'Knapp am Ziel.';
}
export const tipSchritte = (n, ziel) => (n >= ziel ? 'Geschafft. Alles darüber ist Zugabe.' : `Noch ${zahl(ziel - n)}. Zehn Minuten Gehen sind rund 1.000.`);
export const tipLesen = (seiten) => (seiten ? `${seiten} ${seiten === 1 ? 'Seite' : 'Seiten'} heute. Weiter so.` : 'Zehn Seiten reichen für den Anfang.');
