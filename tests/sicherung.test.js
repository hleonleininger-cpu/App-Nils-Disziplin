import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m, key: () => null, get length() { return m.size; } };
}
function memAdapter() {
  const m = new Map();
  return { all: async () => [...m.values()].map((r) => structuredClone(r)), get: async (id) => (m.has(id) ? structuredClone(m.get(id)) : undefined), put: async (r) => void m.set(r.id, structuredClone(r)), del: async (id) => void m.delete(id), _m: m };
}
async function boot(ls) {
  vi.resetModules();
  globalThis.localStorage = ls;
  const clock = await import('../src/lib/clock.js');
  const store = await import('../src/core/store.js');
  const snaps = await import('../src/core/snapshots.js');
  const ad = memAdapter();
  snaps.useAdapter(ad);
  return { clock, store, snaps, ad };
}
const day = (d, h = 9) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`);
beforeEach(() => { delete globalThis.localStorage; });
afterEach(() => { vi.useRealTimers(); });

describe('Tägliche Sicherung und Wiederherstellen', () => {
  it('Stand von vor 3 Tagen lässt sich zurückholen, der jetzige bleibt als Rückweg erhalten', async () => {
    vi.useFakeTimers();
    const { store, snaps } = await boot(fakeStorage());
    const stand = {};
    // Fünf Tage: jeden Tag kommt etwas dazu und etwas ändert sich, jeden Tag wird gesichert
    for (let i = 1; i <= 5; i++) {
      vi.setSystemTime(day(`2026-12-0${i}`));
      store.set(`day:2026-12-0${i}`, { water: i * 250 });
      store.set('meta', { points: i * 10 });
      stand[i] = JSON.stringify({ n: Object.keys(store.exportAll().data).length, p: store.get('meta').points });
      await snaps.snapshotNow();
    }
    vi.setSystemTime(day('2026-12-05', 20));
    expect((await snaps.listSnapshots()).map((r) => r.id)).toEqual(['2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01']);
    // Heute (5.) zurück auf den Stand des 2. (vor 3 Tagen)
    await snaps.restoreSnapshot('2026-12-02');
    expect(store.get('meta').points).toBe(20);
    expect(store.has('day:2026-12-02')).toBe(true);
    expect(store.has('day:2026-12-03')).toBe(false); // kam erst danach dazu
    expect(store.has('day:2026-12-05')).toBe(false);
    // Rückweg: der Stand vor der Wiederherstellung (Punkte 50, alle fünf Tage) liegt bereit
    const before = (await snaps.listSnapshots()).find((r) => r.id === snaps.BEFORE_ID);
    expect(before.days).toBe(5);
    await snaps.restoreSnapshot(snaps.BEFORE_ID);
    expect(store.get('meta').points).toBe(50);
    expect(store.has('day:2026-12-05')).toBe(true);
    expect(JSON.stringify({ n: Object.keys(store.exportAll().data).length, p: store.get('meta').points })).toBe(stand[5]);
  });

  it('behält nur die letzten 7 Tage und höchstens eine Sicherung pro Tag', async () => {
    vi.useFakeTimers();
    const { store, snaps } = await boot(fakeStorage());
    for (let i = 1; i <= 10; i++) {
      vi.setSystemTime(day(`2026-12-${String(i).padStart(2, '0')}`));
      store.set('meta', { points: i });
      await snaps.snapshotNow();
      await snaps.snapshotNow(); // zweiter Aufruf am selben Tag ändert nichts
    }
    const ids = (await snaps.listSnapshots()).map((r) => r.id);
    expect(ids).toHaveLength(7);
    expect(ids[0]).toBe('2026-12-10');
    expect(ids[6]).toBe('2026-12-04');
  });

  it('legt nie einen leeren Stand als Sicherung ab und überschreibt keinen guten', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(day('2026-12-01'));
    const { store, snaps, ad } = await boot(fakeStorage());
    expect(await snaps.snapshotNow()).toBe(null);
    expect(ad._m.size).toBe(0);
    store.set('meta', { points: 5 });
    await snaps.snapshotNow();
    store.resetAll();
    vi.setSystemTime(day('2026-12-02'));
    expect(await snaps.snapshotNow()).toBe(null); // leerer Stand: nicht gesichert
    expect((await snaps.listSnapshots()).map((r) => r.id)).toEqual(['2026-12-01']);
  });

  it('Haltepunkt vor einer Aktion hält den Stand von vor der Aktion fest', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(day('2026-12-01'));
    const { store, snaps } = await boot(fakeStorage());
    store.set('meta', { points: 5 });
    store.set('day:2026-12-01', { water: 500 });
    await snaps.snapshotBeforeAction('Test');
    store.resetAll(); // „Sauber neu starten“
    expect(store.keys('day:')).toHaveLength(0);
    await snaps.restoreSnapshot(snaps.BEFORE_ID);
    expect(store.get('meta').points).toBe(5);
    expect(store.get('day:2026-12-01').water).toBe(500);
  });
});

describe('Test-Uhr und Sandbox lassen die echten Daten in Ruhe', () => {
  const real = (ls) => ls.getItem('disziplin.v1');
  it('Simulation an und aus: die echten Daten bleiben Zeichen für Zeichen gleich', async () => {
    const ls = fakeStorage();
    let { store, clock } = await boot(ls);
    store.set('meta', { points: 40 }, { u: 1000 });
    store.set('day:2026-12-01', { water: 750 }, { u: 1000 });
    store.flush();
    const vorher = real(ls);
    // Simulation an (wie „Test-Uhr stellen“ und Neuladen)
    clock.setSimulated('2027-03-28', '02:30');
    ({ store, clock } = await boot(ls));
    expect(store.inSandbox()).toBe(true);
    store.set('day:2027-03-28', { water: 1000 });
    store.set('meta', { points: 9999 });
    store.flush();
    expect(real(ls)).toBe(vorher); // nichts gelangte in die echten Daten
    expect(store.get('meta').points).toBe(9999); // in der Kopie schon
    // Simulation aus
    clock.resetClock();
    ({ store, clock } = await boot(ls));
    expect(store.inSandbox()).toBe(false);
    expect(real(ls)).toBe(vorher);
    expect(store.get('meta').points).toBe(40);
    expect(store.has('day:2027-03-28')).toBe(false);
    expect(ls.getItem('disziplin.sandbox.v1')).toBe(null);
  });

  it('Sicherungen entstehen nie aus der Kopie', async () => {
    const ls = fakeStorage();
    let { store, clock } = await boot(ls);
    store.set('meta', { points: 1 });
    store.flush();
    clock.setSimulated('2027-01-05', '10:00');
    const b = await boot(ls);
    expect(b.store.inSandbox()).toBe(true);
    expect(await b.snaps.snapshotNow()).toBe(null);
    expect(b.ad._m.size).toBe(0);
  });

  it('eine vergessene Test-Uhr (älter als 12 Stunden) wird beim Start ausgeschaltet, die echten Daten bleiben', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(day('2026-12-10', 8));
    const ls = fakeStorage();
    let { store, clock } = await boot(ls);
    store.set('meta', { points: 40 }, { u: 1000 });
    store.flush();
    const vorher = real(ls);
    clock.setSimulated('2027-02-01', '12:00');
    ({ store, clock } = await boot(ls));
    store.set('meta', { points: 1 });
    store.flush();
    expect(store.inSandbox()).toBe(true);
    vi.setSystemTime(day('2026-12-11', 8)); // am nächsten Morgen wieder geöffnet
    ({ store, clock } = await boot(ls));
    expect(store.inSandbox()).toBe(false);
    expect(clock.isSimulated()).toBe(false);
    expect(ls.getItem('disziplin.sandbox.v1')).toBe(null);
    expect(real(ls)).toBe(vorher);
    expect(clock.takeSimExpiredNotice()).toBe(true);
    expect(clock.takeSimExpiredNotice()).toBe(false);
  });

  it('frisch gestellte Test-Uhr bleibt an, ein winziger Versatz wird als Rest entfernt', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(day('2026-12-10', 8));
    const ls = fakeStorage();
    let { clock } = await boot(ls);
    clock.setSimulated('2027-02-01', '12:00');
    ({ clock } = await boot(ls));
    expect(clock.isSimulated()).toBe(true);
    ls.setItem('disziplin.clockOffset', '30000'); // 30 Sekunden Rest
    ({ clock } = await boot(ls));
    expect(clock.getOffset()).toBe(0);
    expect(ls.getItem('disziplin.clockOffset')).toBe(null);
  });
});
