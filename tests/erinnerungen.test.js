import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m, key: () => null, get length() { return m.size; } };
}
// Minimale Cloud-Tabelle "reminders" mit den Aufrufen, die syncReminders nutzt
function fakeCloud() {
  const rows = new Map(); // rid -> Zeile
  const q = (state) => {
    const api = {
      eq: (c, v) => ((state.f.push((r) => r[c] === v)), api),
      in: (c, vs) => ((state.f.push((r) => vs.includes(r[c]))), api),
      gte: (c, v) => ((state.f.push((r) => r[c] >= v)), api),
      then: (res, rej) => Promise.resolve(run(state)).then(res, rej),
    };
    return api;
  };
  const run = (st) => {
    const hit = [...rows.values()].filter((r) => st.f.every((f) => f(r)));
    if (st.op === 'select') return { data: hit.map((r) => ({ ...r })), error: null };
    if (st.op === 'delete') hit.forEach((r) => rows.delete(r.rid));
    if (st.op === 'update') hit.forEach((r) => Object.assign(r, st.patch));
    return { data: null, error: null };
  };
  return {
    rows,
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    from: () => ({
      select: () => q({ op: 'select', f: [] }),
      delete: () => q({ op: 'delete', f: [] }),
      update: (patch) => q({ op: 'update', f: [], patch }),
      upsert: async (list) => {
        for (const r of list) rows.set(r.rid, { sent: false, acked: false, hard_sent: false, ...(rows.get(r.rid) || {}), ...r });
        return { error: null };
      },
    }),
  };
}

let cloud;
async function boot(settings = {}) {
  vi.resetModules();
  globalThis.localStorage = fakeStorage();
  localStorage.setItem('disziplin.push', '1');
  globalThis.window = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }), Notification: { permission: 'granted' } };
  globalThis.Notification = { permission: 'granted' };
  Object.defineProperty(globalThis.navigator, 'serviceWorker', { value: {}, configurable: true });
  cloud = fakeCloud();
  vi.doMock('../src/core/sync.js', () => ({ getClient: () => cloud, isLoggedIn: () => true, cloudConfigured: true }));
  vi.doMock('../src/ui/fx.js', () => ({ toast: () => {} }));
  vi.doMock('../src/lib/sound.js', () => ({ play: () => {} }));
  const store = await import('../src/core/store.js');
  store.updateSettings((s) => Object.assign(s, settings));
  const notify = await import('../src/core/notify.js');
  const actions = await import('../src/core/actions.js');
  return { store, notify, actions };
}
const water = () => [...cloud.rows.values()].filter((r) => r.tag === 'water');

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-04T08:00:00')); });
afterEach(() => { vi.useRealTimers(); });

describe('Wasser-Erinnerungen auf dem Server', () => {
  it('der Server bekommt nie eine zweite, harte Nachricht zum Wasser', async () => {
    const { notify } = await boot({ hardTone: true });
    await notify.syncReminders();
    expect(water().length).toBeGreaterThan(0);
    expect(water().every((r) => r.hard_body == null)).toBe(true);
  });

  it('nach dem Trinken verschwinden nicht gesendete Erinnerungen, die erledigt sind, und der Text stimmt wieder', async () => {
    const { notify, actions } = await boot();
    await notify.syncReminders();
    const vorher = water().filter((r) => r.rid.startsWith('2026-12-04')).length;
    expect(vorher).toBe(5);
    expect(water().find((r) => r.rid === '2026-12-04|water0').body).toContain('0,00');
    // 1,5 Liter getrunken: die Schwellen 20 % bis 40 % (water0 bis water1) sind erreicht, 60 % (water2) noch nicht
    actions.addWater('2026-12-04', 1500);
    await notify.syncReminders();
    const heute = water().filter((r) => r.rid.startsWith('2026-12-04')).map((r) => r.rid).sort();
    expect(heute).toEqual(['2026-12-04|water2', '2026-12-04|water3', '2026-12-04|water4']);
    expect(water().find((r) => r.rid === '2026-12-04|water2').body).toContain('1,50'); // aktueller Stand, nicht 0,00
  });

  it('eine schon gesendete Erinnerung wird bestätigt, sobald sie erledigt ist (keine harte Nachricht mehr)', async () => {
    const { notify, actions } = await boot();
    await notify.syncReminders();
    cloud.rows.get('2026-12-04|water1').sent = true; // der Server hat sie um 12:00 verschickt
    cloud.rows.get('2026-12-04|water1').hard_body = 'x';
    actions.addWater('2026-12-04', 1500);
    await notify.syncReminders();
    expect(cloud.rows.get('2026-12-04|water1').acked).toBe(true);
    expect(cloud.rows.get('2026-12-04|water1').sent).toBe(true); // bleibt unangetastet
  });

  it('andere Erinnerungen behalten den harten Text, wenn der harte Ton an ist, und verlieren ihn, wenn er aus ist', async () => {
    let b = await boot({ hardTone: true });
    await b.notify.syncReminders();
    expect([...cloud.rows.values()].some((r) => r.tag !== 'water' && r.hard_body)).toBe(true);
    b = await boot({ hardTone: false });
    await b.notify.syncReminders();
    expect([...cloud.rows.values()].every((r) => r.hard_body == null)).toBe(true);
  });
});
