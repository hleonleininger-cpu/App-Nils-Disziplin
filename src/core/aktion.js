// Kurzbefehl-Adressen: #/aktion/wasser250 trägt 250 ml Wasser ein, danach geht es zu Heute.
// Gedacht für iOS-Kurzbefehle, Lesezeichen und Widgets. Reine Lesefunktion für die Adresse, die Aktion selbst
// läuft über dieselben Funktionen wie die Knöpfe der App (core/actions.js).

/** Liest eine Adresse wie "#/aktion/wasser250" oder "#/aktion/wasser?ml=300". Gibt null zurück, wenn es keine gültige Aktion ist. */
export function parseAktion(hash) {
  const m = /^#\/?aktion\/([a-z0-9-]+)(?:\?(.*))?$/i.exec(String(hash || '').trim());
  if (!m) return null;
  const name = m[1].toLowerCase();
  const params = new URLSearchParams(m[2] || '');
  const w = /^wasser-?(\d+)?$/.exec(name);
  if (w) {
    const ml = Number(w[1] || params.get('ml'));
    if (!Number.isInteger(ml) || ml < 1 || ml > 1000) return { type: 'ungueltig', grund: 'Wasser: 1 bis 1000 ml, zum Beispiel #/aktion/wasser250' };
    return { type: 'wasser', ml };
  }
  if (name === 'mini') return { type: 'mini' };
  return { type: 'ungueltig', grund: `Unbekannte Aktion „${name}“. Möglich: wasser250, wasser500, wasser?ml=300, mini` };
}
