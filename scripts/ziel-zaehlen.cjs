// Liest docs/nacht/ZIEL-100.md und zählt die Statusspalte. `node scripts/ziel-zaehlen.cjs` schreibt die Stand-Zeile, `--check` prüft sie nur.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'docs', 'nacht', 'ZIEL-100.md');
const STATUS = ['fertig', 'offen', 'Ja', 'Gerät'];

function zaehle(text) {
  const n = { fertig: 0, offen: 0, Ja: 0, Gerät: 0 };
  for (const zeile of text.split('\n')) {
    const c = zeile.split('|').map((s) => s.trim());
    if (c.length < 6 || !/^[A-Z]+\d+$/.test(c[1])) continue;
    if (!STATUS.includes(c[3])) throw new Error(`Unbekannter Status "${c[3]}" bei ${c[1]}`);
    n[c[3]]++;
  }
  const gesamt = STATUS.reduce((a, k) => a + n[k], 0);
  const prozent = gesamt ? Math.round((n.fertig / gesamt) * 1000) / 10 : 0;
  return { ...n, gesamt, prozent };
}
const standZeile = (r) => `**${r.fertig} von ${r.gesamt} Punkten fertig und getestet = ${String(r.prozent).replace('.', ',')} %.** Offen: ${r.offen}. Braucht Masters Ja: ${r.Ja}. Braucht ein echtes Gerät oder das echte Konto: ${r.Gerät}.`;
const ZEILE = /^\*\*\d+ von \d+ Punkten fertig und getestet = [\d,]+ %\.\*\*.*$/m;

function lies() {
  return fs.readFileSync(FILE, 'utf8');
}
function setze() {
  const t = lies();
  const neu = standZeile(zaehle(t));
  const out = ZEILE.test(t) ? t.replace(ZEILE, neu) : t.replace('STAND-ZEILE', neu);
  fs.writeFileSync(FILE, out);
  return neu;
}
if (require.main === module) {
  const t = lies();
  const r = zaehle(t);
  if (process.argv.includes('--check')) {
    if (!t.includes(standZeile(r))) { console.error('Stand-Zeile in ZIEL-100.md stimmt nicht: npm run ziel'); process.exit(1); }
    console.log('ok', standZeile(r));
  } else console.log(setze());
}
module.exports = { zaehle, standZeile, lies, ZEILE };
