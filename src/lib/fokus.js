// Tab-Falle für Dialoge: reine Logik (ohne DOM), damit sie sich testen lässt.
export const FOKUSBAR = 'a[href], button, input, select, textarea, summary, [tabindex]';

/**
 * Welches Element bekommt den Fokus, wenn Tab (oder Umschalt+Tab) gedrückt wird?
 * `liste`: die bedienbaren Elemente des Dialogs in Reihenfolge, `aktiv`: das Element mit Fokus (oder null),
 * `rahmen`: der Dialog selbst (hat tabindex -1 und nimmt den Fokus zu Beginn). Rückgabe: Element oder null, wenn der Browser normal weitermachen darf.
 */
export function tabZiel(liste, aktiv, shift, rahmen = null) {
  if (!liste.length) return rahmen || null; // nichts bedienbar: Fokus bleibt auf dem Rahmen
  const i = liste.indexOf(aktiv);
  if (i === -1) return shift ? liste[liste.length - 1] : liste[0]; // Fokus außerhalb oder auf dem Rahmen
  if (shift && i === 0) return liste[liste.length - 1];
  if (!shift && i === liste.length - 1) return liste[0];
  return null; // mitten in der Liste: normales Tab
}

/** Bedienbar = nicht deaktiviert, kein tabindex -1, nicht versteckt (Aufrufer prüft Sichtbarkeit). */
export function istBedienbar(el, sichtbar) {
  if (!el || el.disabled || el.hidden) return false;
  if (el.getAttribute?.('tabindex') === '-1') return false;
  if (el.tagName === 'INPUT' && el.type === 'hidden') return false;
  return sichtbar !== false;
}
