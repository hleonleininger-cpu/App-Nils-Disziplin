import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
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
