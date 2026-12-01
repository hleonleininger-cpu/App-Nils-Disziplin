import { describe, it, expect } from 'vitest';
import * as store from '../src/core/store.js';
import * as A from '../src/core/actions.js';
import { setSimulated, resetClock } from '../src/lib/clock.js';
import { addDays, fmt } from '../src/lib/dates.js';
import { rng } from '../src/lib/util.js';

// Zufallslauf: viele Tage, zufällige Uhrzeiten und Aktionen. Prüft auf Abstürze und unsinnige Pläne.
function runFuzz(seed, days) {
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  store.resetAll();
  let date = '2026-11-23';
  setSimulated(date, '06:00');
  A.startFresh();
  const problems = [];
  const check = (plan, ctx) => {
    for (const b of plan.blocks) {
      for (const k of ['start', 'dur', 'end']) if (!Number.isFinite(b[k])) problems.push(`${ctx}: ${b.id}.${k}=${b[k]}`);
      if (b.dur < 0) problems.push(`${ctx}: ${b.id} negative Dauer`);
    }
    const pend = plan.blocks.filter((b) => b.status === 'pending' && !b.fixed && !b.window && b.dur > 0 && b.kind !== 'evening' && b.kind !== 'bock');
    const fixed = plan.blocks.filter((b) => b.fixed && b.dur > 0 && b.status !== 'skipped' && b.kind !== 'morning');
    for (let i = 0; i < pend.length; i++) {
      for (let j = i + 1; j < pend.length; j++) if (pend[i].start < pend[j].end && pend[j].start < pend[i].end) problems.push(`${ctx}: Überlappung ${pend[i].id} / ${pend[j].id}`);
      for (const f of fixed) if (pend[i].start < f.end && f.start < pend[i].end) problems.push(`${ctx}: ${pend[i].id} überlappt fest ${f.id}`);
    }
    const gym = plan.blocks.find((b) => b.id === 'sport' && b.title === 'Gym' && b.status === 'pending');
    if (gym && gym.dur !== 75) problems.push(`${ctx}: Gym-Dauer ${gym.dur}`);
    if (gym && gym.start < 19 * 60 && !(store.getDay(plan.date).choice?.id === 'sport')) problems.push(`${ctx}: Gym vor 19:00 (${fmt(gym.start)})`);
    const sd = plan.blocks.find((b) => b.kind === 'sd');
    if (sd && sd.status === 'pending' && sd.dur !== 15) problems.push(`${ctx}: SD ${sd.dur}`);
  };
  for (let d = 0; d < days; d++) {
    const active = r() > 0.15; // 15 % der Tage passiert nichts
    const times = ['06:50', '07:05', '09:30', '12:00', '13:20', '15:40', '16:30', '18:00', '19:30', '20:40', '21:35', '22:30'];
    for (const t of times) {
      setSimulated(date, t);
      try {
        A.rollover();
        const plan = A.planFor(date);
        check(plan, `${date} ${t}`);
        A.statsFor(date);
        A.streakNow();
        if (!active) continue;
        const cur = plan.current;
        const act = r();
        if (cur?.id === 'morning' && act < 0.7) A.confirmWake(date);
        else if (cur?.id === 'lunch' && act < 0.7) A.completeLunch(date);
        else if (cur?.id === 'bock') A.chooseBock(date, pick(['learn', 'read']));
        else if (cur && ['sport', 'sd', 'read', 'hw', 'comp', 'project'].includes(cur.kind) && !cur.fixed) {
          if (act < 0.4) A.finishBlock(date, cur, { pages: 5 });
          else if (act < 0.5) A.skipBlock(date, cur.id);
        } else if (cur?.kind === 'learn' && act < 0.5) {
          A.startBlock(date, cur.id);
          A.addLearnSeconds(date, 600);
          A.finishLearnSession(date, { topicId: cur.topicId || A.topicFor(date).id, packId: null, steps: [{ kind: 'quiz', score: r(), wrong: [], right: [] }], sec: 600, blockId: cur.id, mini: false });
        } else if (cur?.id === 'evening' && act < 0.6) A.saveEvening(date, { rating: 3, words: 'x' });
        if (r() < 0.2) A.addWater(date, pick([250, 500]));
        if (r() < 0.15) A.requestFree(date);
        if (r() < 0.06 && plan.periods.length) A.setCancelled(date, [pick([1, 2, 3, 4, 5, 6, 7, 8])]);
        if (r() < 0.05) A.addHomework({ subject: 'Mathe', title: 'Blatt', effort: pick([30, 60, 120]) });
        if (r() < 0.04) A.submitExcuse(date, { cat: 'krank', text: 'Ich hatte Fieber und lag den ganzen Tag im Bett.' });
        if (r() < 0.05) A.setWake(date, 11 * 60);
      } catch (e) {
        problems.push(`${date} ${t}: AUSNAHME ${e.stack.split('\n').slice(0, 3).join(' | ')}`);
      }
    }
    date = addDays(date, 1);
  }
  resetClock();
  return problems;
}

describe('Zufallslauf', () => {
  for (const seed of ['a', 'b', 'c', 'd']) {
    it(`Seed ${seed}: 120 Tage ohne Absturz und ohne unsinnige Pläne`, () => {
      const p = runFuzz(seed, 120);
      expect(p.slice(0, 8)).toEqual([]);
    }, 120000);
  }
});
