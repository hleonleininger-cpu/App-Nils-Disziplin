import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Schreibt die Dateien des Builds in den Service Worker, damit die App schon nach dem ersten Besuch offline startet
// (sonst landen die Dateien erst beim zweiten Besuch im Zwischenspeicher). Der Name des Zwischenspeichers enthält einen Hash der Liste,
// so räumt der Service Worker alte Stände beim nächsten Update selbst auf.
function precacheServiceWorker() {
  let outDir = 'dist';
  let root = process.cwd();
  return {
    name: 'precache-service-worker',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; root = c.root; },
    closeBundle() {
      const dir = path.resolve(root, outDir);
      const swFile = path.join(dir, 'sw.js');
      if (!fs.existsSync(swFile)) return;
      const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
      const dateien = walk(dir)
        .map((f) => './' + path.relative(dir, f).split(path.sep).join('/'))
        .filter((f) => f !== './sw.js' && f !== './index.html' && !f.endsWith('.map'))
        .sort();
      const liste = ['./', ...dateien];
      const hash = crypto.createHash('sha256').update(liste.join('\n') + fs.readFileSync(path.join(dir, 'index.html'), 'utf8')).digest('hex').slice(0, 10);
      let sw = fs.readFileSync(swFile, 'utf8');
      if (!sw.includes("const PRECACHE = [];") || !sw.includes("const CACHE = 'disziplin-v1';")) throw new Error('sw.js: Platzhalter für den Vorab-Zwischenspeicher fehlen');
      sw = sw.replace("const PRECACHE = [];", `const PRECACHE = ${JSON.stringify(liste)};`).replace("const CACHE = 'disziplin-v1';", `const CACHE = 'disziplin-${hash}';`);
      fs.writeFileSync(swFile, sw);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [precacheServiceWorker()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 500,
    // Fremdbibliothek und Lernpakete in eigene Dateien: der Browser lädt sie nur bei Änderung neu
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@supabase')) return 'supabase';
          if (id.includes('/src/data/packs/real/')) return 'lernpakete';
        },
      },
    },
  },
  test: { environment: 'node', include: ['tests/**/*.test.js'], globalSetup: ['tests/zeitzone.setup.js'] },
});
