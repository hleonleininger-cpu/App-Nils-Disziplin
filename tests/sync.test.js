import { describe, it, expect, vi, beforeEach } from 'vitest';

// Simulierte Supabase-Datenbank, geteilt von zwei "Geräten" (jedes lädt die Module neu).
const DB = {};
const COLS = { settings: ['key'], day_log: ['day'], streak: [], books: [], topics: ['key'], packs: ['id'], excuses: ['day'], homework: ['id'], tasks: ['id'] };
let FAIL = false;
function table(name) {
  return (DB[name] ||= []);
}
function makeClient() {
  return {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'nils@example.com' } } } }),
      onAuthStateChange: () => {},
      getUser: async () => ({ data: { user: { id: 'u1' } } }),
    },
    rpc: async () => ({}),
    from(name) {
      return {
        select() {
          let since = 0;
          const q = {
            gte(_c, v) { since = new Date(v).getTime(); return q; },
            gt(_c, v) { since = new Date(v).getTime() + 1; return q; },
            limit: async () => ({ data: table(name).filter((r) => r.user_id === 'u1' && new Date(r.updated_at).getTime() >= since), error: null }),
          };
          return q;
        },
        upsert: async (rows) => {
          if (FAIL) return { error: { message: 'Netzwerkfehler' } };
          for (const row of rows) {
            const keyCols = COLS[name];
            if (!keyCols) throw new Error('Tabelle ' + name);
            const i = table(name).findIndex((r) => r.user_id === row.user_id && keyCols.every((c) => r[c] === row[c]));
            if (i >= 0) table(name)[i] = row;
            else table(name).push(row);
          }
          return { error: null };
        },
      };
    },
  };
}
vi.mock('@supabase/supabase-js', () => ({ createClient: () => makeClient() }));

async function device() {
  vi.resetModules();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
  const store = await import('../src/core/store.js');
  const sync = await import('../src/core/sync.js');
  await sync.initAuth();
  return { store, sync };
}

beforeEach(() => {
  FAIL = false;
  for (const k of Object.keys(DB)) delete DB[k];
});

describe('Sync zwischen zwei Geräten', () => {
  it('schreibt in die richtigen Tabellen und das zweite Gerät sieht alles', async () => {
    const A = await device();
    A.store.updateDay('2026-11-24', (d) => (d.water = 1500));
    A.store.updateSettings((s) => (s.name = 'Nils'));
    A.store.setBooks([{ id: 'b1', title: 'Die 1 %-Methode' }]);
    A.store.set('hw:h1', { id: 'h1', subject: 'Mathe', remaining: 60 });
    await A.sync.syncNow();
    expect(table('day_log')).toHaveLength(1);
    expect(table('day_log')[0].day).toBe('2026-11-24');
    expect(table('settings').map((r) => r.key)).toEqual(['settings']);
    expect(table('books')).toHaveLength(1);
    expect(table('homework')[0].id).toBe('h1');
    expect(A.sync.syncStatus().state).toBe('idle');

    const B = await device();
    await B.sync.syncNow();
    expect(B.store.getDay('2026-11-24').water).toBe(1500);
    expect(B.store.getBooks()[0].title).toBe('Die 1 %-Methode');
    expect(B.store.get('hw:h1').subject).toBe('Mathe');
  });

  it('eine Änderung auf Gerät B kommt bei Gerät A an, die jüngere Änderung gewinnt', async () => {
    const A = await device();
    A.store.updateDay('2026-11-24', (d) => (d.water = 500));
    await A.sync.syncNow();
    const B = await device();
    await B.sync.syncNow();
    await new Promise((r) => setTimeout(r, 5));
    B.store.updateDay('2026-11-24', (d) => (d.water = 1250));
    await B.sync.syncNow();
    await A.sync.syncNow();
    expect(A.store.getDay('2026-11-24').water).toBe(1250);
  });

  it('löschen (Pakete) wird synchronisiert', async () => {
    const A = await device();
    A.store.set('pack:x', { id: 'x', title: 'X' });
    await A.sync.syncNow();
    const B = await device();
    await B.sync.syncNow();
    expect(B.store.get('pack:x')).not.toBeNull();
    await new Promise((r) => setTimeout(r, 5));
    B.store.remove('pack:x');
    await B.sync.syncNow();
    await A.sync.syncNow();
    expect(A.store.get('pack:x')).toBeNull();
  });

  it('ohne Verbindung bleibt alles lokal und wird später nachgeholt', async () => {
    const A = await device();
    A.store.updateDay('2026-11-25', (d) => (d.water = 750));
    FAIL = true; // Verbindung weg
    await A.sync.syncNow();
    expect(A.sync.syncStatus().state).toBe('error');
    expect(A.store.getDay('2026-11-25').water).toBe(750); // lokal erhalten
    FAIL = false;
    await A.sync.syncNow();
    expect(table('day_log').find((r) => r.day === '2026-11-25')).toBeTruthy();
  });

  it('Lernzeit-Beschleuniger wird nicht in die Cloud synchronisiert (nur dieses Gerät)', async () => {
    const A = await device();
    A.store.updateSettings((s) => (s.name = 'Nils'));
    const clock = await import('../src/lib/clock.js');
    clock.setLearnSpeed(60);
    await A.sync.syncNow();
    clock.setLearnSpeed(1);
    const stored = JSON.stringify(table('settings'));
    expect(stored).not.toMatch(/learnSpeed/);
  });
});
