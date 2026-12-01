import { describe, it, expect, beforeEach, vi } from 'vitest';

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m, key: () => null, get length() { return m.size; } };
}
async function boot(ls) {
  vi.resetModules();
  globalThis.localStorage = ls;
  const store = await import('../src/core/store.js');
  const clock = await import('../src/lib/clock.js');
  return { store, clock };
}
beforeEach(() => { delete globalThis.localStorage; });

describe('Zwei Tabs führen zusammen', () => {
  it('flush überschreibt neuere Einträge eines anderen Tabs nicht', async () => {
    const ls = fakeStorage();
    const { store } = await boot(ls);
    store.set('day:2026-12-01', { water: 250 }, { u: 1000 });
    store.flush();
    // Ein anderer Tab hat inzwischen einen anderen Schlüssel und einen neueren Wert geschrieben
    const other = JSON.parse(ls.getItem('disziplin.v1'));
    other.data['day:2026-12-02'] = { v: { water: 500 }, u: 2000 };
    other.data['day:2026-12-01'] = { v: { water: 750 }, u: 3000 };
    ls.setItem('disziplin.v1', JSON.stringify(other));
    store.set('settings', { name: 'Nils' }, { u: 4000 });
    store.flush();
    const merged = JSON.parse(ls.getItem('disziplin.v1')).data;
    expect(merged['day:2026-12-02'].v.water).toBe(500);
    expect(merged['day:2026-12-01'].v.water).toBe(750);
    expect(merged.settings.v.name).toBe('Nils');
    expect(store.get('day:2026-12-02').water).toBe(500);
  });
  it('der eigene neuere Wert gewinnt gegen den älteren des anderen Tabs', async () => {
    const ls = fakeStorage();
    const { store } = await boot(ls);
    store.set('settings', { name: 'Neu' }, { u: 5000 });
    store.flush();
    const other = JSON.parse(ls.getItem('disziplin.v1'));
    other.data.settings = { v: { name: 'Alt' }, u: 100 };
    ls.setItem('disziplin.v1', JSON.stringify(other));
    store.flush();
    expect(JSON.parse(ls.getItem('disziplin.v1')).data.settings.v.name).toBe('Neu');
  });
  it('ungesyncte Markierungen anderer Tabs gehen nicht verloren', async () => {
    const ls = fakeStorage();
    const { store } = await boot(ls);
    store.flush();
    const other = JSON.parse(ls.getItem('disziplin.v1'));
    other.data['day:2026-12-03'] = { v: { learnSec: 60 }, u: 9000 };
    other.dirty = ['day:2026-12-03'];
    ls.setItem('disziplin.v1', JSON.stringify(other));
    store.flush();
    expect(store.dirtyKeys()).toContain('day:2026-12-03');
  });
});

describe('Speichern schlägt fehl', () => {
  it('löst eine sichtbare Meldung aus und landet im Protokoll', async () => {
    const ls = fakeStorage();
    const { store } = await boot(ls);
    const events = [];
    globalThis.document = { dispatchEvent: (e) => events.push(e.detail?.msg) };
    globalThis.CustomEvent = class { constructor(t, o) { this.type = t; this.detail = o?.detail; } };
    ls.setItem = () => { throw new Error('QuotaExceededError'); };
    store.set('settings', { name: 'x' });
    store.flush();
    expect(events).toContain('Speichern fehlgeschlagen');
    expect(store.lastSaveFailed()).toBe(true);
    delete globalThis.document;
    delete globalThis.CustomEvent;
  });
});

describe('Test-Uhr arbeitet in einer Sandbox', () => {
  it('simulierte Tage landen nicht in den echten Daten und werden bei "Echte Zeit" verworfen', async () => {
    const ls = fakeStorage();
    // echte Daten mit Serie
    ls.setItem('disziplin.v1', JSON.stringify({ data: { 'day:2026-11-30': { v: { learnSec: 900 }, u: 1 }, meta: { v: { points: 40 }, u: 1 } }, dirty: [], lastPull: 0 }));
    const real0 = ls.getItem('disziplin.v1');
    // Simulation setzen, App neu laden
    let { clock } = await boot(ls);
    clock.setSimulated('2026-12-10', '08:00');
    const { store } = await boot(ls);
    expect(store.inSandbox()).toBe(true);
    expect(store.get('meta').points).toBe(40); // Kopie der echten Daten
    store.set('day:2026-12-10', { learnSec: 1 });
    store.updateMeta((m) => (m.points = 999));
    store.flush();
    expect(ls.getItem('disziplin.v1')).toBe(real0); // echte Daten unverändert
    expect(store.dirtyKeys().length).toBeGreaterThan(0);
    ({ clock } = await boot(ls));
    clock.resetClock();
    expect(ls.getItem('disziplin.sandbox.v1')).toBeNull();
    const again = await boot(ls);
    expect(again.store.inSandbox()).toBe(false);
    expect(again.store.get('meta').points).toBe(40);
    expect(again.store.get('day:2026-12-10')).toBeNull();
  });
  it('der Beschleuniger wirkt nur im Testmodus', async () => {
    const ls = fakeStorage();
    ls.setItem('disziplin.learnSpeed', '60');
    const { clock } = await boot(ls);
    expect(clock.getLearnSpeed()).toBe(1);
    clock.setSimulated('2026-12-10', '08:00');
    expect(clock.getLearnSpeed()).toBe(60);
  });
});

describe('Änderungsnotizen', () => {
  it('CHANGELOG.md und die Liste in der App stimmen überein', async () => {
    const fs = await import('node:fs');
    const { CHANGES } = await import('../src/data/changelog.js');
    const md = fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
    for (const c of CHANGES) {
      expect(md).toContain(`## ${c.version} (${c.date})`);
      for (const i of c.items) expect(md).toContain(`- ${i}`);
    }
  });
});
