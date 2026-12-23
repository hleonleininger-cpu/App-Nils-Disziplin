// Was sich in der Wochenansicht ziehen lässt: eigene Punkte und die Nachhol-Liste. date '' = ohne Tag.
const ART = { learn: 'Lernen', read: 'Lesen', sport: 'Sport', sd: 'Selbstverteidigung', custom: 'Sonstiges' };

export function boardItems(D, carry, date, today) {
  const own = date
    ? (D.custom || []).filter((c) => !D.done?.[`custom-${c.id}`] && !D.skipped?.[`custom-${c.id}`]).map((c) => ({ type: 'custom', id: c.id, date, title: c.title, min: c.dur }))
    : [];
  const spaeter = carry.filter((c) => (date ? c.when === date : !c.when || c.when < today)).map((c) => ({ type: 'carry', id: c.id, date, title: c.title || ART[c.kind] || 'Nachholen', min: c.min }));
  return [...own, ...spaeter];
}
