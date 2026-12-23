// Was ist heute offen? Reine Funktionen, damit nichts vergessen wird: Status der drei Kernpunkte, Verpasstes, fällige Alarme.
const CORE = [
  { id: 'sport', label: 'Training', short: 'Sport' },
  { id: 'learn', label: 'Lernen', short: 'Lernen' },
  { id: 'read', label: 'Lesen', short: 'Lesen' },
];
const TASK_KINDS = ['sport', 'learn', 'read', 'hw', 'sd', 'project', 'comp', 'custom'];
const MISSABLE = ['sport', 'learn', 'read', 'hw', 'sd', 'project', 'custom'];

/**
 * Die drei Kernpunkte des Tages mit Zustand: done, running, missed, open (mit Uhrzeit) oder unplanned (noch keine Zeit).
 * goals: stats.goals aus dayStats (frac >= 1 = erledigt).
 */
export function dayChecklist(plan, goals, nowMin) {
  const urlaub = plan.frei?.art === 'urlaub'; // im Urlaub ist nur Lesen ein Kernpunkt
  const items = CORE.filter((c) => !urlaub || c.id === 'read').map((c) => {
    const goal = goals.find((g) => g.id === c.id);
    const mine = plan.blocks.filter((b) => b.kind === c.id && b.dur > 0 && b.status !== 'skipped');
    const done = Boolean(goal && goal.frac >= 1);
    const running = mine.find((b) => b.status === 'running');
    const missed = mine.find((b) => b.status === 'missed');
    const pending = mine.filter((b) => b.status === 'pending').sort((a, b) => a.start - b.start)[0];
    let state = 'open';
    if (done) state = 'done';
    else if (running) state = 'running';
    else if (missed && !pending) state = 'missed';
    else if (!pending && c.id === 'sport' && plan.sportNeedsPick) state = 'unplanned';
    else if (!pending && !running) state = 'open';
    const b = running || pending || missed || null;
    const overdue = state === 'open' && pending && pending.scheduled && nowMin != null && nowMin > pending.start + 5;
    return { id: c.id, label: c.label, short: c.short, state: overdue ? 'late' : state, time: b ? b.start : null, blockId: b?.id || null, done };
  });
  const open = items.filter((i) => i.state !== 'done').length;
  const missed = plan.blocks.filter((b) => b.status === 'missed' && MISSABLE.includes(b.kind) && b.dur > 0);
  return { items, open, missed };
}

/**
 * Alarme, die jetzt fällig sind und noch nicht gezeigt wurden. Höchstens einer zurzeit.
 *  soon:    Training: 10 Minuten bevor der Hinweg beginnt
 *  start:   ein eingeplanter Block beginnt (er ist dran und noch nicht gestartet)
 *  evening: Zeit für den Abendcheck
 * shown: Menge der schon gezeigten Schlüssel, snooze: Schlüssel -> Minute, ab der wieder erinnert wird.
 */
export function dueAlarms(plan, nowMin, shown = new Set(), snooze = {}) {
  const out = [];
  const date = plan.date;
  const free = (key) => !shown.has(key) && !(snooze[key] != null && nowMin < snooze[key]);
  for (const b of plan.blocks) {
    if (b.kind === 'sport' && b.status === 'pending') {
      const hin = plan.blocks.find((x) => x.id === 'sport-hin');
      const lead = hin ? hin.start : b.start;
      const key = `${date}|${b.id}|soon`;
      if (nowMin >= lead - 10 && nowMin < lead + 1 && free(key)) out.push({ key, type: 'soon', block: b, at: lead });
    }
    if (TASK_KINDS.includes(b.kind) && b.status === 'pending' && b.dur > 0 && !b.fixed) {
      const key = `${date}|${b.id}|start`;
      if (nowMin >= b.start && nowMin < b.end && free(key)) out.push({ key, type: 'start', block: b, at: b.start });
    }
  }
  const ev = plan.blocks.find((b) => b.id === 'evening');
  if (ev && ev.status === 'pending' && nowMin >= ev.start) {
    const key = `${date}|evening`;
    if (free(key)) out.push({ key, type: 'evening', block: ev, at: ev.start });
  }
  const rank = { soon: 0, start: 1, evening: 2 };
  out.sort((a, b) => rank[a.type] - rank[b.type] || a.at - b.at);
  return out;
}

/** Anzahl der Dinge, die heute noch offen sind (für die Zahl am Symbol der App). */
export function openCount(list) {
  return list.open + list.missed.filter((m) => !['sport', 'learn', 'read'].includes(m.kind)).length;
}
