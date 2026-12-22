import { describe, it, expect, vi, beforeEach } from 'vitest';

// Simulierte Supabase-Datenbank, geteilt von zwei "Geräten" (jedes lädt die Module neu).
// Sie verhält sich wie die Migration 0003: server_at wird beim Schreiben gesetzt, Zeitstempel aus der Zukunft
// werden gekappt, ein älterer Stand überschreibt nie einen neueren.
const DB = {};
const COLS = { settings: ['key'], day_log: ['day'], streak: [], books: [], topics: ['key'], packs: ['id'], excuses: ['day'], homework: ['id'], tasks: ['id'] };
let FAIL = false;
let MIGRATED = true; // false: Datenbank ohne server_at (Zustand vor Migration 0003)
let PAGE_LIMIT = 5000; // Serverseitige Obergrenze je Abfrage (PostgREST: max-rows)
const realNow = Date.now.bind(Date);
let serverTick = 0;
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
    rpc: async (fn) => (fn === 'server_now' && MIGRATED ? { data: new Date(realNow()).toISOString(), error: null } : { data: null, error: { message: 'function not found' } }),
    from(name) {
      return {
        select(cols = '') {
          if (!MIGRATED && /server_at/.test(cols)) return { gte: () => ({ order: () => ({ limit: async () => ({ data: null, error: { code: '42703', message: 'column server_at does not exist' } }) }) }) };
          let col = 'updated_at';
          let lo = 0;
          let strict = false;
          let asc = true;
          const q = {
            gte(c, v) { col = c; lo = new Date(v).getTime(); return q; },
            gt(c, v) { col = c; lo = new Date(v).getTime(); strict = true; return q; },
            order(c, o) { col = c; asc = o?.ascending !== false; return q; },
            async limit(n) {
              const rows = table(name)
                .filter((r) => r.user_id === 'u1' && (strict ? new Date(r[col]).getTime() > lo : new Date(r[col]).getTime() >= lo))
                .sort((x, y) => (new Date(x[col]) - new Date(y[col])) * (asc ? 1 : -1) || 0)
                .slice(0, Math.min(n, PAGE_LIMIT));
              return { data: rows.map((r) => ({ ...r })), error: null };
            },
          };
          return q;
        },
        upsert(rows) {
          const run = () => {
            if (FAIL) return { data: null, error: { message: 'Netzwerkfehler' } };
            const written = [];
            for (const row0 of rows) {
              const keyCols = COLS[name];
              if (!keyCols) throw new Error('Tabelle ' + name);
              const row = { ...row0 };
              const i = table(name).findIndex((r) => r.user_id === row.user_id && keyCols.every((c) => r[c] === row[c]));
              if (MIGRATED) {
                if (new Date(row.updated_at).getTime() > realNow() + 5 * 60000) row.updated_at = new Date(realNow()).toISOString();
                if (i >= 0 && new Date(row.updated_at) < new Date(table(name)[i].updated_at)) continue; // älterer Stand: unverändert
                row.server_at = new Date(realNow() + ++serverTick).toISOString();
              }
              if (i >= 0) table(name)[i] = row;
              else table(name).push(row);
              written.push(row);
            }
            return { data: written, error: null };
          };
          const res = run();
          const p = Promise.resolve({ error: res.error });
          p.select = async () => res;
          return p;
        },
      };
    },
  };
}
vi.mock('@supabase/supabase-js', () => ({ createClient: () => makeClient() }));

async function device(clockOffsetMs = 0) {
  vi.resetModules();
  vi.spyOn(Date, 'now').mockImplementation(() => realNow() + clockOffsetMs);
  vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
  const store = await import('../src/core/store.js');
  const sync = await import('../src/core/sync.js');
  await sync.initAuth();
  return { store, sync };
}

beforeEach(() => {
  vi.restoreAllMocks();
  MIGRATED = true;
  PAGE_LIMIT = 5000;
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

const HOUR = 3600000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe('Sync mit falsch gehender Uhr und vielen Daten', () => {
  it('ein Gerät mit Uhr 3 Stunden VOR der Zeit überschreibt später keine neueren Daten', async () => {
    const A = await device(0); // richtige Uhr
    A.store.updateSettings((s) => (s.name = 'Original'));
    await A.sync.syncNow();
    const fast = await device(3 * HOUR); // Uhr geht vor
    await fast.sync.syncNow();
    expect(fast.store.get('settings').name).toBe('Original');
    fast.store.updateSettings((s) => (s.name = 'Von schneller Uhr'));
    await fast.sync.syncNow();
    expect(fast.store.getSkew()).toBeLessThan(-2 * HOUR); // Abweichung erkannt
    await sleep(15);
    const A2 = await device(0);
    await A2.sync.syncNow();
    A2.store.updateSettings((s) => (s.name = 'Neueste Änderung'));
    await A2.sync.syncNow();
    const fast2 = await device(3 * HOUR);
    await fast2.sync.syncNow();
    expect(fast2.store.get('settings').name).toBe('Neueste Änderung');
  });

  it('ein Gerät mit Uhr 3 Stunden NACH der Zeit verliert seine neuen Änderungen nicht', async () => {
    const A = await device(0);
    A.store.updateSettings((s) => (s.name = 'Alt'));
    await A.sync.syncNow();
    await sleep(10);
    const slow = await device(-3 * HOUR); // Uhr geht nach
    await slow.sync.syncNow(); // misst die Abweichung
    await sleep(10);
    slow.store.updateSettings((s) => (s.name = 'Jetzt geändert'));
    await slow.sync.syncNow();
    const B = await device(0);
    await B.sync.syncNow();
    expect(B.store.get('settings').name).toBe('Jetzt geändert');
  });

  it('der Server lässt einen älteren Stand nie über einen neueren schreiben', async () => {
    const A = await device(0);
    A.store.set('day:2026-12-05', { water: 500 });
    await A.sync.syncNow();
    const stale = await device(0);
    stale.store.set('day:2026-12-05', { water: 100 }, { u: realNow() - 10 * HOUR });
    await stale.sync.syncNow();
    expect(table('day_log')[0].data.v.water).toBe(500);
    await stale.sync.syncNow();
    expect(stale.store.getDay('2026-12-05').water).toBe(500); // und das Gerät übernimmt den neueren Stand
  });

  it('Zeitstempel aus der Zukunft werden vom Server gekappt', async () => {
    const A = await device(0);
    A.store.set('day:2026-12-06', { water: 1 }, { u: realNow() + 48 * HOUR });
    await A.sync.syncNow();
    expect(new Date(table('day_log')[0].updated_at).getTime()).toBeLessThan(realNow() + HOUR);
  });

  it('holt mehr als 5000 Einträge vollständig (seitenweise)', async () => {
    PAGE_LIMIT = 1000;
    const A = await device(0);
    for (let i = 0; i < 2500; i++) A.store.set('hw:h' + i, { id: 'h' + i, remaining: i }, { silent: true });
    await A.sync.syncNow();
    expect(table('homework')).toHaveLength(2500);
    const B = await device(0);
    await B.sync.syncNow();
    expect(B.store.keys('hw:')).toHaveLength(2500);
  }, 30000);

  it('funktioniert auch, solange die Migration noch fehlt (wie bisher)', async () => {
    MIGRATED = false;
    const A = await device(0);
    A.store.updateSettings((s) => (s.name = 'Ohne Migration'));
    await A.sync.syncNow();
    expect(A.sync.syncStatus().state).toBe('idle');
    const B = await device(0);
    await B.sync.syncNow();
    expect(B.store.get('settings').name).toBe('Ohne Migration');
  });
});

describe('Sync-Konflikte', () => {
  it('beide Geräte ändern denselben Tag offline: die jüngere Änderung gewinnt auf beiden', async () => {
    const A = await device();
    A.store.updateDay('2026-12-10', (d) => (d.water = 250));
    await A.sync.syncNow();
    const B = await device();
    await B.sync.syncNow();
    FAIL = true; // beide ohne Verbindung
    A.store.updateDay('2026-12-10', (d) => (d.water = 1000));
    await A.sync.syncNow();
    await sleep(10);
    B.store.updateDay('2026-12-10', (d) => (d.water = 2000)); // später geändert
    await B.sync.syncNow();
    FAIL = false;
    await A.sync.syncNow(); // A kommt zuerst online, schickt den älteren Stand
    await B.sync.syncNow();
    await A.sync.syncNow();
    expect(table('day_log').find((r) => r.day === '2026-12-10').data.v.water).toBe(2000);
    expect(A.store.getDay('2026-12-10').water).toBe(2000);
    expect(B.store.getDay('2026-12-10').water).toBe(2000);
  });

  it('verschiedene Tage auf zwei Geräten gehen beide nicht verloren', async () => {
    const A = await device();
    const B = await device();
    await A.sync.syncNow();
    await B.sync.syncNow();
    A.store.updateDay('2026-12-11', (d) => (d.water = 300));
    B.store.updateDay('2026-12-12', (d) => (d.water = 600));
    await A.sync.syncNow();
    await B.sync.syncNow();
    await A.sync.syncNow();
    for (const X of [A, B]) {
      expect(X.store.getDay('2026-12-11').water).toBe(300);
      expect(X.store.getDay('2026-12-12').water).toBe(600);
    }
  });

  it('Löschen gegen spätere Änderung: die spätere Änderung bleibt, auch gegen den Grabstein', async () => {
    const A = await device();
    A.store.set('pack:y', { id: 'y', title: 'Y' });
    await A.sync.syncNow();
    const B = await device();
    await B.sync.syncNow();
    await sleep(10);
    A.store.remove('pack:y');
    await A.sync.syncNow();
    await sleep(10);
    B.store.set('pack:y', { id: 'y', title: 'Y neu' }); // B hat den Grabstein noch nicht gesehen und ändert später
    await B.sync.syncNow();
    await A.sync.syncNow();
    expect(A.store.get('pack:y').title).toBe('Y neu');
    expect(table('packs').find((r) => r.id === 'y').data.v.title).toBe('Y neu');
  });

  it('Löschen gegen frühere Änderung: der Grabstein gewinnt', async () => {
    const A = await device();
    A.store.set('pack:z', { id: 'z', title: 'Z' });
    await A.sync.syncNow();
    const B = await device();
    await B.sync.syncNow();
    await sleep(10);
    B.store.set('pack:z', { id: 'z', title: 'Z geändert' });
    await sleep(10);
    A.store.remove('pack:z'); // später gelöscht
    await B.sync.syncNow();
    await A.sync.syncNow();
    await B.sync.syncNow();
    expect(A.store.get('pack:z')).toBeNull();
    expect(B.store.get('pack:z')).toBeNull();
  });

  it('ein Absturz mitten im Hochladen verliert nichts: der nächste Lauf holt es nach', async () => {
    const A = await device();
    for (let i = 1; i <= 6; i++) A.store.updateDay(`2026-12-0${i}`, (d) => (d.pages = i));
    FAIL = true;
    await A.sync.syncNow();
    expect(A.sync.syncStatus().state).toBe('error');
    FAIL = false;
    await A.sync.syncNow();
    expect(table('day_log')).toHaveLength(6);
    expect(A.sync.syncStatus().state).toBe('idle');
    const B = await device();
    await B.sync.syncNow();
    expect(B.store.getDay('2026-12-06').pages).toBe(6);
  });

  it('zweimal hintereinander synchronisieren ändert nichts (idempotent)', async () => {
    const A = await device();
    A.store.updateDay('2026-12-13', (d) => (d.water = 111));
    await A.sync.syncNow();
    const vorher = JSON.stringify(table('day_log'));
    await A.sync.syncNow();
    await A.sync.syncNow();
    expect(JSON.stringify(table('day_log'))).toBe(vorher);
  });
});
