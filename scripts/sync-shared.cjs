// Kopiert die Module, die jarvis-api aus der App teilt, nach supabase/functions/_shared/src (gleiche Ordnerstruktur,
// Dateien byte-gleich). Grund: `supabase functions deploy` nimmt nur Dateien unterhalb von supabase/functions mit.
// Aufruf: node scripts/sync-shared.cjs        (schreibt)   |   node scripts/sync-shared.cjs --check   (prüft nur)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ENTRIES = ['src/engine/werkstatt.js', 'src/engine/plan.js', 'src/engine/learning.js', 'src/core/defaults.js', 'src/data/timetable.js', 'src/data/topics.js'];
const THEMEN_DATEI = 'src/data/pack-themen.js'; // erzeugt, nur unter _shared (die Lernpakete selbst bleiben aus der Function heraus)
const OUT = path.join(ROOT, 'supabase', 'functions', '_shared');

function closure() {
  const seen = new Set();
  const walk = (rel) => {
    if (seen.has(rel)) return;
    seen.add(rel);
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\b[^'"\n]*?from\s*['"](\.[^'"]+)['"]/g)) {
      walk(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
    }
  };
  ENTRIES.forEach(walk);
  return [...seen].sort();
}

/** Themen der eingebauten Lernpakete (alle echt, keine Platzhalter): pickTopic braucht nur, ob ein Thema ein Paket hat. */
function themenText() {
  const dir = path.join(ROOT, 'src', 'data', 'packs', 'real');
  const themen = [...new Set(fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).topic))].sort();
  return `// Erzeugt von scripts/sync-shared.cjs, nicht von Hand ändern. Themen mit eingebautem Lernpaket.\nexport const PACK_THEMEN = ${JSON.stringify(themen)};\n`;
}

function run(check) {
  const files = closure();
  const bad = [];
  {
    const to = path.join(OUT, THEMEN_DATEI);
    const want = Buffer.from(themenText());
    if (!(fs.existsSync(to) && fs.readFileSync(to).equals(want))) {
      bad.push(THEMEN_DATEI);
      if (!check) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, want); }
    }
  }
  for (const rel of files) {
    const from = path.join(ROOT, rel);
    const to = path.join(OUT, rel);
    const want = fs.readFileSync(from);
    const have = fs.existsSync(to) ? fs.readFileSync(to) : null;
    if (have && have.equals(want)) continue;
    bad.push(rel);
    if (!check) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, want);
    }
  }
  return { files: [...files, THEMEN_DATEI], bad };
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const { files, bad } = run(check);
  console.log(`${files.length} Dateien, ${bad.length} ${check ? 'abweichend' : 'geschrieben'}`);
  if (check && bad.length) { console.error('Veraltet: ' + bad.join(', ')); process.exit(1); }
}
module.exports = { closure, run, OUT, ROOT, THEMEN_DATEI };
