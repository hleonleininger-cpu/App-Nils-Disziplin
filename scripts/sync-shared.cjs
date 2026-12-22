// Kopiert die Module, die jarvis-api aus der App teilt, nach supabase/functions/_shared/src (gleiche Ordnerstruktur,
// Dateien byte-gleich). Grund: `supabase functions deploy` nimmt nur Dateien unterhalb von supabase/functions mit.
// Aufruf: node scripts/sync-shared.cjs        (schreibt)   |   node scripts/sync-shared.cjs --check   (prüft nur)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ENTRIES = ['src/engine/werkstatt.js', 'src/engine/plan.js', 'src/core/defaults.js', 'src/data/timetable.js'];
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

function run(check) {
  const files = closure();
  const bad = [];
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
  return { files, bad };
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const { files, bad } = run(check);
  console.log(`${files.length} Dateien, ${bad.length} ${check ? 'abweichend' : 'geschrieben'}`);
  if (check && bad.length) { console.error('Veraltet: ' + bad.join(', ')); process.exit(1); }
}
module.exports = { closure, run, OUT, ROOT };
