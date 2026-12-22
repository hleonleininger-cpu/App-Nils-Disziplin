// Die Function jarvis-api importiert aus supabase/functions/_shared/src, weil `supabase functions deploy` nur Dateien unter
// supabase/functions mitnimmt. Dieser Test hält die Kopien deckungsgleich mit src/ und prüft, dass nichts außerhalb zeigt.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { BUILTIN_PACKS } from '../src/data/packs/index.js';

const require = createRequire(import.meta.url);
const { closure, OUT, ROOT, THEMEN_DATEI } = require('../scripts/sync-shared.cjs');
const FN = path.join(ROOT, 'supabase', 'functions');

describe('geteilte Module der Function', () => {
  it('jede Kopie ist byte-gleich zur App (npm run sync-shared)', () => {
    for (const rel of closure()) {
      const kopie = path.join(OUT, rel);
      expect(fs.existsSync(kopie), `${rel} fehlt unter _shared`).toBe(true);
      expect(fs.readFileSync(kopie).equals(fs.readFileSync(path.join(ROOT, rel))), `${rel} weicht ab`).toBe(true);
    }
  });

  it('keine überflüssigen Dateien unter _shared', () => {
    const soll = new Set([...closure(), THEMEN_DATEI].map((r) => path.join(OUT, r)));
    const liste = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? liste(path.join(d, e.name)) : [path.join(d, e.name)]));
    for (const f of liste(OUT)) expect(soll.has(f), `${f} gehört nicht dazu`).toBe(true);
  });

  it('die erzeugte Themenliste stimmt mit den eingebauten Paketen überein', async () => {
    const { PACK_THEMEN } = await import(path.join(OUT, THEMEN_DATEI));
    expect([...PACK_THEMEN].sort()).toEqual([...new Set(BUILTIN_PACKS.filter((p) => !p.placeholder).map((p) => p.topic))].sort());
  });

  it('alle Importe der Function bleiben unterhalb von supabase/functions', async () => {
    const res = await build({
      entryPoints: [path.join(FN, 'jarvis-api', 'lesen.js'), path.join(FN, 'jarvis-api', 'schreiben.js')],
      bundle: true, write: false, outdir: 'ausgabe', metafile: true, format: 'esm', platform: 'neutral', logLevel: 'silent',
    });
    const dateien = Object.keys(res.metafile.inputs).map((p) => path.resolve(ROOT, p));
    expect(dateien.length).toBeGreaterThan(5);
    for (const f of dateien) expect(f.startsWith(FN + path.sep), `${f} liegt außerhalb von supabase/functions`).toBe(true);
  });
});
