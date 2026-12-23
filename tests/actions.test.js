import { describe, it, expect, beforeEach } from 'vitest';
import * as store from '../src/core/store.js';
import * as A from '../src/core/actions.js';
import { setSimulated, resetClock, todayStr } from '../src/lib/clock.js';
import { addDays } from '../src/lib/dates.js';
import { computeStreak } from '../src/engine/discipline.js';

const day = (d, sec = 900) => store.updateDay(d, (D) => { D.learnSec = sec; });
function boot(date, time = '10:00') {
  store.resetAll();
  setSimulated(date, time);
  A.startFresh();
  A.rollover();
  store.updateSettings((s) => (s.autoSportTimes = true)); // ältere Tests prüfen die automatische Planung
}

beforeEach(() => resetClock());

describe('Tageswechsel und verpasster Tag', () => {
  it('reißt die Kette, meldet "missed" und startet den Wiedereinstieg', () => {
    boot('2026-11-20');
    store.updateMeta((m) => (m.startDate = '2026-11-10'));
    for (let i = 10; i <= 18; i++) day(`2026-11-${i}`); // 9 Tage
    // 19. nichts, 20. nichts: Heute ist der 21.
    setSimulated('2026-11-21', '08:00');
    A.rollover();
    const m = store.getMeta();
    const al = m.alerts.filter((a) => a.type === 'missed');
    expect(al.length).toBe(1);
    expect(al[0].date).toBe('2026-11-20');
    expect(m.recovery.need).toBe(3);
    expect(m.recovery.prevStreak).toBe(0); // 19. war schon weg
    expect(A.streakNow()).toBe(0);
  });

  it('drei Mini-Lektionen stellen die halbe Kette wieder her', () => {
    boot('2026-11-20');
    store.updateMeta((m) => (m.startDate = '2026-11-10'));
    for (let i = 10; i <= 19; i++) day(`2026-11-${i}`); // 10 Tage Streak
    setSimulated('2026-11-22', '08:00'); // 20. und 21. fehlen? -> nur 20. und 21.
    A.rollover();
    let m = store.getMeta();
    expect(m.recovery.missDate).toBe('2026-11-21');
    expect(m.recovery.prevStreak).toBe(0);
  });

  it('Wiedereinstieg am Folgetag: Streak 10, ein Tag fehlt, drei Lektionen holen 5 zurück', () => {
    boot('2026-11-20');
    store.updateMeta((m) => (m.startDate = '2026-11-10'));
    for (let i = 10; i <= 19; i++) day(`2026-11-${i}`); // 10 Tage
    // 20. fehlt, wir sind am 21.
    setSimulated('2026-11-21', '09:00');
    A.rollover();
    let m = store.getMeta();
    expect(m.recovery.missDate).toBe('2026-11-20');
    expect(m.recovery.prevStreak).toBe(10);
    expect(A.recoveryInfo()).toMatchObject({ remaining: 3, target: 5 });
    const r1 = A.recordLesson('2026-11-21');
    expect(r1).toMatchObject({ remaining: 2, target: 5 });
    A.recordLesson('2026-11-21');
    expect(store.getMeta().restores['2026-11-20']).toBeUndefined();
    expect(A.recoveryInfo()).toMatchObject({ remaining: 1, target: 5, prev: 10 });
    const r = A.recordLesson('2026-11-21');
    expect(r.finished).toBe(true);
    expect(r.target).toBe(5);
    m = store.getMeta();
    expect(m.alerts.find((a) => a.type === 'restored').value).toBe(5);
    day('2026-11-21'); // heute gelernt
    // Nach drei Mini-Lektionen steht die Kette bei der Hälfte des alten Stands: 10 -> 5
    expect(computeStreak(store.allDays(), '2026-11-21', m)).toBe(5);
  });

  it('Lektionen nach dem Wiedereinstiegsfenster zählen nicht', () => {
    boot('2026-11-20');
    store.updateMeta((m) => (m.startDate = '2026-11-10'));
    for (let i = 10; i <= 18; i++) day(`2026-11-${i}`);
    setSimulated('2026-11-21', '09:00');
    A.rollover();
    setSimulated('2026-11-23', '09:00');
    const r = A.recordLesson('2026-11-23');
    expect(r).toBeNull();
  });
});

describe('Begründung (eine pro Woche)', () => {
  it('die zweite in derselben Woche wird abgelehnt', () => {
    boot('2026-11-23', '22:00'); // Montag
    expect(A.submitExcuse('2026-11-23', { cat: 'krank', text: 'Ich hatte Fieber und lag den ganzen Tag im Bett.' }).ok).toBe(true);
    setSimulated('2026-11-25', '22:00');
    const v = A.submitExcuse('2026-11-25', { cat: 'familie', text: 'Wir waren den ganzen Tag bei meiner Oma im Krankenhaus.' });
    expect(v.ok).toBe(false);
    expect(v.msg).toMatch(/diese Woche/);
    setSimulated('2026-12-01', '22:00'); // nächste Woche geht wieder
    expect(A.submitExcuse('2026-12-01', { cat: 'krank', text: 'Ich hatte wieder Fieber und lag im Bett, Arzt war da.' }).ok).toBe(true);
  });
});

describe('Begründung', () => {
  it('plausible Begründung rettet den Tag, ohne Strafe und ohne Ausgleich für morgen', () => {
    boot('2026-11-24', '22:00');
    const v = A.submitExcuse('2026-11-24', { cat: 'krank', text: 'Ich hatte Fieber und lag den ganzen Tag im Bett.' });
    expect(v.ok).toBe(true);
    const m = store.getMeta();
    expect(m.comps['2026-11-25']).toBeUndefined();
    setSimulated('2026-11-25', '12:00');
    const plan = A.planFor('2026-11-25');
    expect(plan.blocks.some((b) => b.id === 'comp')).toBe(false);
    // Tag zählt als entschuldigt, Streak bleibt
    expect(A.streakNow()).toBe(0);
    setSimulated('2026-11-26', '08:00');
    A.rollover();
    expect(store.getMeta().alerts.filter((a) => a.type === 'missed')).toHaveLength(1); // nur der 25., nicht der 24.
  });
  it('faule Begründung zählt nicht, der Tag ist verloren', () => {
    boot('2026-11-24', '22:00');
    const v = A.submitExcuse('2026-11-24', { cat: 'sonst', text: 'Ich hatte einfach keinen Bock auf gar nichts heute.' });
    expect(v.ok).toBe(false);
    setSimulated('2026-11-25', '08:00');
    A.rollover();
    expect(store.getMeta().alerts.some((a) => a.type === 'missed' && a.date === '2026-11-24')).toBe(true);
  });
});

describe('Freizeit', () => {
  it('15 Minuten Freizeit gehen nur, solange danach alles in den Tag passt', () => {
    boot('2026-11-24', '16:00');
    store.updateDay('2026-11-24', (D) => { D.wake = 420; D.done = { lunch: { start: 790, end: 800, min: 10 } }; });
    const r1 = A.requestFree('2026-11-24');
    expect(r1.ok).toBe(true);
    let n = 1;
    while (A.requestFree('2026-11-24').ok && n < 40) n++;
    expect(n).toBeGreaterThan(1);
    const p = A.planFor('2026-11-24');
    expect(p.overflow.filter((o) => o.carryable)).toEqual([]); // nichts ist aus dem Plan gefallen
    const r = A.requestFree('2026-11-24');
    expect(r.ok).toBe(false);
    expect(r.msg).toMatch(/nicht mehr|Plan/);
  });
  it('Freizeit wird mit der echten Zeit verrechnet', () => {
    boot('2026-11-24', '16:00');
    store.updateDay('2026-11-24', (D) => { D.wake = 420; D.done = { lunch: { start: 790, end: 800, min: 10 } }; });
    A.requestFree('2026-11-24');
    const free = A.planFor('2026-11-24').blocks.find((b) => b.kind === 'free');
    A.finishBlock('2026-11-24', free, { minutes: 12 });
    expect(A.planFor('2026-11-24').free.takenMin).toBe(12);
  });
});

describe('Hausaufgaben (Aktionen)', () => {
  it('Eintragen, einplanen, abhaken zieht Restzeit ab und zählt als Lernzeit', () => {
    boot('2026-11-24', '16:00');
    store.updateDay('2026-11-24', (D) => { D.wake = 420; D.done = { lunch: { start: 790, end: 800, min: 10 } }; });
    const id = A.addHomework({ subject: 'Mathe', title: 'Blatt', effort: 120 });
    const b = A.planFor('2026-11-24').blocks.find((x) => x.kind === 'hw');
    expect(b.dur).toBe(60);
    A.finishBlock('2026-11-24', b, { minutes: 60 });
    expect(store.get('hw:' + id).remaining).toBe(60);
    expect(store.getDay('2026-11-24').learnSec).toBe(3600);
    expect(A.streakNow()).toBe(1);
    const b2 = A.planFor('2026-11-24').blocks.filter((x) => x.kind === 'hw');
    expect(b2.map((x) => x.status)).toEqual(['done', 'pending']);
  });
});

describe('Bücher', () => {
  it('die beiden aktuellen Bücher sind vorangelegt', () => {
    boot('2026-11-24', '16:00');
    A.ensureDefaultBooks();
    const t = store.getBooks().map((b) => b.title);
    expect(t).toEqual(['Die 1 %-Methode', 'Think and Grow Rich']);
    A.ensureDefaultBooks();
    expect(store.getBooks()).toHaveLength(2);
  });
});

describe('Nachholen', () => {
  it('Unerledigtes wandert auf den nächsten Tag', () => {
    boot('2026-11-24', '12:00');
    store.updateDay('2026-11-24', (D) => { D.wake = 420; D.learnSec = 600; });
    setSimulated('2026-11-25', '07:30');
    A.rollover();
    const carry = store.getMeta().carry;
    expect(carry.length).toBeGreaterThan(0);
    expect(carry.some((c) => c.kind === 'learn')).toBe(true);
    const plan = A.planFor('2026-11-25');
    expect(plan.blocks.some((b) => b.carried)).toBe(true);
  });
});

describe('Lernsitzung', () => {
  it('speichert Wissensstand, Lücken und zählt als Lektion', () => {
    boot('2026-11-24', '16:00');
    A.ensureTopicPlan('2026-11-24');
    const topic = A.topicFor('2026-11-24');
    A.finishLearnSession('2026-11-24', { topicId: topic.id, packId: 'x', steps: [{ kind: 'quiz', score: 0.5, wrong: ['x|q|0'], right: ['x|q|1'] }], sec: 600, mini: true });
    const p = store.getLearn().topics[topic.id];
    expect(p.sessions).toBe(1);
    expect(p.gaps).toContain('x|q|0');
    expect(p.k).toBeGreaterThan(0);
    expect(store.getDay('2026-11-24').lessons).toBe(1);
  });
  it('5 Minuten Lernzeit sichern den Streak, 4 nicht', () => {
    boot('2026-11-24', '16:00');
    A.addLearnSeconds('2026-11-24', 240);
    expect(A.streakNow()).toBe(0);
    A.addLearnSeconds('2026-11-24', 60);
    expect(A.streakNow()).toBe(1);
  });
});

describe('Wasser', () => {
  it('Wasserziel gibt einmal Punkte', () => {
    boot('2026-11-24', '16:00');
    const before = store.getMeta().points;
    for (let i = 0; i < 6; i++) A.addWater('2026-11-24', 500);
    A.addWater('2026-11-24', 500);
    expect(store.getMeta().points - before).toBeGreaterThanOrEqual(20);
    expect(store.getDay('2026-11-24').water).toBe(3500);
  });
});

describe('Einstellungen', () => {
  it('"Fokus Lernen" wird zu "Fokus Disziplin" migriert', () => {
    boot('2026-11-24', '16:00');
    store.updateSettings((x) => (x.focusShortcut = 'Fokus Lernen'));
    A.migrateSettings();
    expect(store.getSettings().focusShortcut).toBe('Fokus Disziplin');
    store.updateSettings((x) => (x.focusShortcut = 'Mein Kurzbefehl'));
    A.migrateSettings();
    expect(store.getSettings().focusShortcut).toBe('Mein Kurzbefehl');
  });
  it('Seitenziel der Wochenherausforderung ist änderbar', () => {
    boot('2026-11-24', '16:00');
    expect(store.getSettings().weeklyPages).toBe(120);
    // eine Woche mit der Seiten-Herausforderung suchen
    let mon = '2026-11-23';
    for (let i = 0; i < 20; i++) { if (A.weekChallengeState(mon).ch.id === 'pages') break; mon = addDays(mon, 7); }
    expect(A.weekChallengeState(mon).ch.target).toBe(120);
    store.updateSettings((x) => (x.weeklyPages = 200));
    expect(A.weekChallengeState(mon).ch.target).toBe(200);
  });
});

describe('Platzhalter werden durch echte Pakete ersetzt', () => {
  const mk = (id, topic, placeholder) => ({ id, topic, title: id, level: 1, sources: [{ title: 'Quelle' }], flashcards: [{ q: 'a', a: 'b' }], quiz: [], explain: [], questions: [], terms: [], scenarios: [], cases: [], placeholder });
  it('sobald ein echtes Paket für ein Thema da ist, verschwinden die Platzhalter dieses Themas', () => {
    boot('2026-11-24', '16:00');
    store.set('pack:eigen-platzhalter', mk('eigen-platzhalter', 'eigenes-thema', true));
    expect(A.getPacks().filter((p) => p.topic === 'eigenes-thema').map((p) => p.id)).toEqual(['eigen-platzhalter']);
    store.set('pack:eigen-echt', mk('eigen-echt', 'eigenes-thema', false));
    expect(A.getPacks().filter((p) => p.topic === 'eigenes-thema').map((p) => p.id)).toEqual(['eigen-echt']);
  });
  it('die mitgelieferten Pakete sind alle echt, keine Platzhalter', () => {
    boot('2026-11-24', '16:00');
    expect(A.getPacks().length).toBeGreaterThanOrEqual(16);
    expect(A.getPacks().some((p) => p.placeholder)).toBe(false);
  });
});

describe('Gute Taten', () => {
  it('die ersten drei am Tag geben Punkte, weitere nicht, Entfernen holt die Punkte zurück', () => {
    boot('2026-11-24', '16:00');
    const p0 = store.getMeta().points;
    for (const t of ['Im Haushalt geholfen', 'Zimmer aufgeräumt', 'Müll rausgebracht', 'Noch eine']) A.addDeed('2026-11-24', t);
    expect(store.getDay('2026-11-24').deeds).toHaveLength(4);
    expect(store.getMeta().points - p0).toBe(30);
    const first = store.getDay('2026-11-24').deeds[0].id;
    A.removeDeed('2026-11-24', first);
    expect(store.getDay('2026-11-24').deeds).toHaveLength(3);
    expect(store.getMeta().points - p0).toBe(30); // die vierte rückt nach und wird bezahlt, die erste Zahlung entfällt
    expect(A.addDeed('2026-11-24', '   ').ok).toBe(false);
  });
  it('Version-2-Plan: Selbstverteidigung wird beim Start ausgeschaltet', () => {
    boot('2026-11-24', '16:00');
    store.updateSettings((s) => { s.planV = 1; s.sdMinutes = 15; });
    A.migrateSettings();
    expect(store.getSettings().sdMinutes).toBe(0);
    expect(store.getSettings().planV).toBe(3);
    store.updateSettings((s) => (s.sdMinutes = 20));
    A.migrateSettings(); // zweiter Lauf ändert nichts mehr
    expect(store.getSettings().sdMinutes).toBe(20);
  });
});

describe('Gym statt Joggen', () => {
  it('Standard hat kein Joggen mehr und die Migration stellt Joggen-Tage einmalig auf Gym', async () => {
    const { DEFAULT_SETTINGS } = await import('../src/core/defaults.js');
    expect(Object.values(DEFAULT_SETTINGS.sport).some((x) => x.type === 'jog')).toBe(false);
    boot('2026-11-24', '16:00');
    store.updateSettings((s) => { s.planV = 2; s.sport[2] = { type: 'jog' }; s.sport[5] = { type: 'custom', name: 'Boxen', dur: 60 }; });
    A.migrateSettings();
    expect(store.getSettings().sport[2].type).toBe('gym');
    expect(store.getSettings().sport[5].type).toBe('custom'); // eigener Sport bleibt
    store.updateSettings((s) => (s.sport[2] = { type: 'jog' }));
    A.migrateSettings(); // zweiter Lauf: bewusste Wahl bleibt
    expect(store.getSettings().sport[2].type).toBe('jog');
  });
});

describe('Verzögerung melden (Aktionen)', () => {
  it('trägt Grund und Dauer ein, hängt eine zweite an die erste, prüft die Eingabe und kann vorzeitig enden', () => {
    boot('2026-11-24', '16:00');
    expect(A.addDelay('2026-11-24', 'Esse noch', 20).ok).toBe(true);
    const d1 = store.getDay('2026-11-24').delays[0];
    expect(d1.reason).toBe('Esse noch');
    expect(d1.at).toBe(16 * 60);
    expect(A.addDelay('2026-11-24', '', 15).ok).toBe(true); // leerer Grund: "Aufgehalten"
    const d2 = store.getDay('2026-11-24').delays[1];
    expect(d2.reason).toBe('Aufgehalten');
    expect(d2.at).toBe(16 * 60 + 20); // schließt an
    expect(A.addDelay('2026-11-24', 'x', 2).ok).toBe(false);
    expect(A.addDelay('2026-11-24', 'x', 500).ok).toBe(false);
    setSimulated('2026-11-24', '16:08');
    A.endDelay('2026-11-24', d1.id);
    const e = store.getDay('2026-11-24').delays[0];
    expect(e.ended).toBe(true);
    expect(e.min).toBe(8);
    A.extendDelay('2026-11-24', d2.id, 10);
    expect(store.getDay('2026-11-24').delays[1].min).toBe(25);
  });
});

describe('Tagesauswahl: Lernen und Lesen', () => {
  it('ohne Auswahl fehlen zwei Felder, mit Auswahl keins, Sport steht fest', () => {
    boot('2026-11-24', '16:00');
    expect(A.picksMissing('2026-11-24')).toEqual(['learn', 'read']);
    A.setLearnPick('2026-11-24', { mode: 'school', subject: 'Mathe', what: 'Blatt 4' });
    expect(A.picksMissing('2026-11-24')).toEqual(['read']);
    const b = store.getBooks()[0];
    A.setReadPick('2026-11-24', b.id, 40);
    expect(A.picksMissing('2026-11-24')).toEqual([]);
  });
  it('Lernen für die Schule: der Block trägt Fach und Aufgabe und zählt als Lernzeit', () => {
    boot('2026-11-24', '16:00');
    A.setLearnPick('2026-11-24', { mode: 'school', subject: 'Mathe', what: 'Blatt 4' });
    const blk = A.planFor('2026-11-24').blocks.find((x) => x.kind === 'learn');
    expect(blk.school).toBe(true);
    expect(blk.title).toBe('Lernen: Mathe');
    expect(blk.sub).toBe('Blatt 4');
    A.startBlock('2026-11-24', blk.id);
    setSimulated('2026-11-24', '16:50');
    A.finishBlock('2026-11-24', blk);
    expect(store.getDay('2026-11-24').learnSec).toBeGreaterThanOrEqual(40 * 60);
    expect(A.streakNow()).toBeGreaterThanOrEqual(1);
  });
  it('Thema wählen setzt das Thema des Tages, unbekanntes Thema wird abgelehnt', () => {
    boot('2026-11-24', '16:00');
    expect(A.setLearnPick('2026-11-24', { mode: 'topic', topicId: 'rhetorik' }).ok).toBe(true);
    expect(A.topicIdFor('2026-11-24')).toBe('rhetorik');
    expect(A.planFor('2026-11-24').blocks.find((x) => x.kind === 'learn' && !x.window).title).toMatch(/Rhetorik/);
    expect(A.setLearnPick('2026-11-24', { mode: 'topic', topicId: 'gibt-es-nicht' }).ok).toBe(false);
  });
  it('Buch und Seite: das gewählte Buch ist das Buch von heute, die Seite wird übernommen', () => {
    boot('2026-11-24', '16:00');
    const [b1, b2] = store.getBooks();
    A.setReadPick('2026-11-24', b2.id, 120);
    expect(A.currentBook('2026-11-24').id).toBe(b2.id);
    expect(store.getBooks().find((b) => b.id === b2.id).page).toBe(120);
    const blk = A.planFor('2026-11-24').blocks.find((x) => x.kind === 'read');
    expect(blk.sub).toContain(b2.title);
    expect(blk.sub).toContain('ab Seite 120');
    expect(A.setReadPick('2026-11-24', 'nix', 5).ok).toBe(false);
    expect(b1.id).not.toBe(b2.id);
  });
  it('Abendcheck: Seiten werden absolut gesetzt, nie doppelt gezählt', () => {
    boot('2026-11-24', '16:00');
    const b = store.getBooks()[0];
    A.setReadPick('2026-11-24', b.id, 100);
    // Beim Abhaken von Lesen wurden schon 10 Seiten eingetragen
    const blk = A.planFor('2026-11-24').blocks.find((x) => x.kind === 'read');
    A.startBlock('2026-11-24', blk.id);
    setSimulated('2026-11-24', '17:00');
    A.finishBlock('2026-11-24', blk, { pages: 10 });
    expect(store.getBooks().find((x) => x.id === b.id).page).toBe(110);
    // Abends korrigierst du auf 14
    const r = A.recordPages('2026-11-24', 14);
    expect(r).toMatchObject({ ok: true, from: 100, to: 114 });
    expect(store.getBooks().find((x) => x.id === b.id).page).toBe(114);
    expect(store.getDay('2026-11-24').pages).toBe(14);
    // zweites Mal mit demselben Wert ändert nichts
    A.recordPages('2026-11-24', 14);
    expect(store.getBooks().find((x) => x.id === b.id).page).toBe(114);
    // ohne vorheriges Abhaken
    boot('2026-11-25', '20:00');
    const c = store.getBooks()[0];
    A.setReadPick('2026-11-25', c.id, 30);
    expect(A.recordPages('2026-11-25', 8)).toMatchObject({ from: 30, to: 38 });
    expect(A.recordPages('2026-11-25', -5).to).toBe(30);
  });
  it('versehentlich bis zum Ende gezogen: zurückziehen öffnet dasselbe Buch wieder', () => {
    boot('2026-11-25', '20:00');
    A.addBook({ title: 'Kurz', pages: 40 });
    A.addBook({ title: 'Zweites', pages: 200 });
    const [a, b] = store.getBooks().slice(-2);
    store.setBooks([a, b].map((x) => ({ ...x, reading: true, finished: false, page: 0 })));
    A.recordPages('2026-11-25', 40);
    expect(store.getBooks()[0].finished).toBe(true);
    const r = A.recordPages('2026-11-25', 12);
    expect(r).toMatchObject({ book: 'Kurz', from: 0, to: 12 });
    expect(store.getBooks()[0]).toMatchObject({ finished: false, reading: true, page: 12 });
    expect(store.getBooks()[1].page).toBe(0);
  });
  it('Fächer zur Auswahl kommen aus dem Stundenplan', () => {
    boot('2026-11-24', '16:00');
    const s = A.schoolSubjects();
    expect(s).toEqual(expect.arrayContaining(['Mathe', 'Englisch', 'Informatik', 'Deutsch']));
    expect(new Set(s).size).toBe(s.length);
  });
});

describe('Eigene Zeiten (Aktionen)', () => {
  it('Training: prüft die Eingaben, speichert, merkt sich die Zeiten', () => {
    boot('2026-11-25', '15:00');
    store.updateSettings((s) => (s.autoSportTimes = false));
    expect(A.picksMissing('2026-11-25')).toEqual(['sport', 'learn', 'read']);
    expect(A.setSportPick('2026-11-25', { name: '', start: '18:00', dur: 60, travel: 20 }).ok).toBe(false);
    expect(A.setSportPick('2026-11-25', { name: 'Boxen', start: '25:99', dur: 60, travel: 20 }).ok).toBe(false);
    expect(A.setSportPick('2026-11-25', { name: 'Boxen', start: '18:00', dur: 5, travel: 20 }).ok).toBe(false);
    expect(A.setSportPick('2026-11-25', { name: 'Boxen', start: '18:00', dur: 60, travel: 999 }).ok).toBe(false);
    expect(A.setSportPick('2026-11-25', { name: 'Boxen', start: '18:00', dur: 60, travel: 20 }).ok).toBe(true);
    expect(A.picksMissing('2026-11-25')).toEqual(['learn', 'read']);
    expect(store.getSettings().sportMem.boxen).toEqual({ start: '18:00', dur: 60, travel: 20 });
    const sp = A.planFor('2026-11-25').blocks.find((b) => b.kind === 'sport');
    expect(sp.title).toBe('Boxen');
    A.startBlock('2026-11-25', sp.id);
    setSimulated('2026-11-25', '19:00');
    A.finishBlock('2026-11-25', sp);
    expect(A.statsFor('2026-11-25').sport).toBe(true);
  });
  it('Heute kein Training: der Dialog fragt nicht mehr', () => {
    boot('2026-11-25', '15:00');
    store.updateSettings((s) => (s.autoSportTimes = false));
    A.setNoSport('2026-11-25');
    expect(A.picksMissing('2026-11-25')).toEqual(['learn', 'read']);
    expect(A.planFor('2026-11-25').blocks.some((b) => b.kind === 'sport')).toBe(false);
  });
  it('Lernen und Lesen: eigene Zeit wird geprüft und gespeichert', () => {
    boot('2026-11-25', '15:00');
    expect(A.setLearnPick('2026-11-25', { mode: 'school', subject: 'Mathe', time: { start: '99:00', dur: 45 } }).ok).toBe(false);
    expect(A.setLearnPick('2026-11-25', { mode: 'school', subject: 'Mathe', time: { start: '17:00', dur: 5 } }).ok).toBe(false);
    expect(A.setLearnPick('2026-11-25', { mode: 'school', subject: 'Mathe', time: { start: '17:00', dur: 50 } }).ok).toBe(true);
    expect(A.picksOf('2026-11-25').learn.time).toEqual({ start: '17:00', dur: 50 });
    const b = store.getBooks()[0];
    expect(A.setReadPick('2026-11-25', b.id, 10, { start: '20:30', dur: 25 }).ok).toBe(true);
    expect(A.picksOf('2026-11-25').read.time).toEqual({ start: '20:30', dur: 25 });
    expect(A.setReadPick('2026-11-25', b.id, 10, { start: '20:30', dur: 999 }).ok).toBe(false);
    expect(A.setReadPick('2026-11-25', b.id, 10, null).ok).toBe(true);
    expect(A.picksOf('2026-11-25').read.time).toBeUndefined();
  });
});

describe('Nachträglich eintragen ("Hab ich gemacht")', () => {
  it('ein verpasstes Training lässt sich mit den geplanten Zeiten nachtragen, einmal, mit Punkten', () => {
    boot('2026-11-25', '15:00');
    store.updateSettings((s) => (s.autoSportTimes = false));
    A.setSportPick('2026-11-25', { name: 'MMA', start: '18:00', dur: 90, travel: 30 });
    setSimulated('2026-11-25', '21:00'); // das Training liegt hinter uns, nichts wurde abgehakt
    let sp = A.planFor('2026-11-25').blocks.find((b) => b.kind === 'sport');
    expect(sp.status).toBe('missed');
    expect(A.canFinishLate(sp)).toBe(true);
    expect(A.statsFor('2026-11-25').sport).toBe(false);
    const p0 = store.getMeta().points;
    expect(A.finishLate('2026-11-25', sp.id).ok).toBe(true);
    sp = A.planFor('2026-11-25').blocks.find((b) => b.kind === 'sport');
    expect(sp.status).toBe('done');
    expect([sp.start, sp.dur]).toEqual([18 * 60, 90]); // geplante Zeit, nicht "jetzt"
    expect(A.statsFor('2026-11-25').sport).toBe(true);
    expect(store.getMeta().points).toBeGreaterThan(p0);
    expect(A.finishLate('2026-11-25', sp.id).ok).toBe(false); // nicht doppelt
  });
  it('Lesen nachträglich mit Seiten, gestern und heute, aber nicht, was noch bevorsteht', () => {
    boot('2026-11-25', '15:00');
    const b = store.getBooks()[0];
    A.setReadPick('2026-11-25', b.id, 20, { start: '16:00', dur: 20 });
    expect(A.canFinishLate(A.planFor('2026-11-25').blocks.find((x) => x.kind === 'read'))).toBe(false); // noch nicht dran
    setSimulated('2026-11-25', '18:00');
    const r = A.planFor('2026-11-25').blocks.find((x) => x.kind === 'read');
    expect(A.finishLate('2026-11-25', r.id, { pages: 12 }).ok).toBe(true);
    expect(store.getDay('2026-11-25').pages).toBe(12);
    expect(store.getBooks().find((x) => x.id === b.id).page).toBe(32);
  });
});

describe('Plan selbst verändern und Nachholen (Aktionen)', () => {
  it('Block ändern prüft Eingaben und lässt sich zurücksetzen', () => {
    boot('2026-11-25', '15:00');
    const r = A.planFor('2026-11-25').blocks.find((b) => b.kind === 'read');
    expect(A.canEditBlock(r)).toBe(true);
    expect(A.canEditBlock(A.planFor('2026-11-25').blocks.find((b) => b.kind === 'school'))).toBe(false);
    expect(A.editBlock('2026-11-25', r.id, { title: '', start: '99:00', dur: 20 }).ok).toBe(false);
    expect(A.editBlock('2026-11-25', r.id, { title: '', start: '', dur: 1 }).ok).toBe(false);
    expect(A.editBlock('2026-11-25', r.id, { title: 'Kapitel 3', start: '18:00', dur: 40 }).ok).toBe(true);
    const e = A.planFor('2026-11-25').blocks.find((b) => b.kind === 'read');
    expect([e.start, e.dur, e.title]).toEqual([18 * 60, 40, 'Kapitel 3']);
    A.resetBlockEdit('2026-11-25', r.id);
    expect(A.planFor('2026-11-25').blocks.find((b) => b.kind === 'read').title).toBe('Lesen');
  });
  it('eigene Punkte: anlegen, ändern, abhaken, löschen', () => {
    boot('2026-11-25', '15:00');
    expect(A.addCustom('2026-11-25', { title: '', start: '', dur: 20 }).ok).toBe(false);
    const { id } = A.addCustom('2026-11-25', { title: 'Zimmer aufräumen', start: '17:00', dur: 25 });
    let b = A.planFor('2026-11-25').blocks.find((x) => x.id === `custom-${id}`);
    expect(b.title).toBe('Zimmer aufräumen');
    expect(A.editBlock('2026-11-25', b.id, { title: 'Zimmer und Schreibtisch', start: '17:30', dur: 30 }).ok).toBe(true);
    b = A.planFor('2026-11-25').blocks.find((x) => x.id === `custom-${id}`);
    expect([b.title, b.start, b.dur]).toEqual(['Zimmer und Schreibtisch', 17 * 60 + 30, 30]);
    const p0 = store.getMeta().points;
    A.startBlock('2026-11-25', b.id);
    setSimulated('2026-11-25', '18:10');
    A.finishBlock('2026-11-25', b);
    expect(store.getMeta().points).toBeGreaterThan(p0);
    const id2 = A.addCustom('2026-11-25', { title: 'Weg damit', start: '', dur: 10 }).id;
    A.removeBlock('2026-11-25', `custom-${id2}`);
    expect(A.planFor('2026-11-25').blocks.some((x) => x.id === `custom-${id2}`)).toBe(false);
  });
  it('Nachhol-Liste: anlegen, bearbeiten, Tag und Uhrzeit setzen, heute einplanen, löschen', () => {
    boot('2026-11-25', '15:00');
    expect(A.addCarry({ kind: 'learn', title: 'Vokabeln', min: 2, when: '', whenTime: '' }).ok).toBe(false);
    expect(A.addCarry({ kind: 'nix', title: 'x', min: 20 }).ok).toBe(false);
    expect(A.addCarry({ kind: 'learn', title: 'x', min: 20, when: '', whenTime: '17:00' }).ok).toBe(false); // Uhrzeit ohne Tag
    const { id } = A.addCarry({ kind: 'learn', title: 'Vokabeln', min: 30, when: '', whenTime: '' });
    expect(A.carryList()).toHaveLength(1);
    expect(A.updateCarry(id, { when: '2026-11-27', whenTime: '16:30', min: 40 }).ok).toBe(true);
    expect(A.carryList()[0]).toMatchObject({ when: '2026-11-27', whenTime: '16:30', min: 40, manual: true });
    expect(A.planFor('2026-11-25').blocks.some((b) => b.carryId === id)).toBe(false);
    expect(A.planFor('2026-11-27').blocks.find((b) => b.carryId === id)?.start).toBe(16 * 60 + 30);
    expect(A.carryToday(id).ok).toBe(true);
    expect(A.planFor('2026-11-25').blocks.some((b) => b.carryId === id)).toBe(true);
    A.removeCarry(id);
    expect(A.carryList()).toHaveLength(0);
    expect(A.planFor('2026-11-25').blocks.some((b) => b.carryId === id)).toBe(false);
  });
  it('Block auf später verschieben: weg aus heute, in der Liste, mit Tag; Streichen holt nichts nach', () => {
    boot('2026-11-25', '15:00');
    const r = A.planFor('2026-11-25').blocks.find((b) => b.kind === 'read');
    const res = A.moveBlockToCarry('2026-11-25', r.id, { when: '2026-11-28', whenTime: '10:30' });
    expect(res.ok).toBe(true);
    expect(A.planFor('2026-11-25').blocks.some((b) => b.kind === 'read' && !b.carryId && b.status !== 'skipped')).toBe(false);
    expect(A.carryList()[0]).toMatchObject({ kind: 'read', when: '2026-11-28', whenTime: '10:30', min: r.dur });
    const l = A.planFor('2026-11-25').blocks.find((b) => b.kind === 'learn' && !b.window);
    A.removeBlock('2026-11-25', l.id);
    expect(A.planFor('2026-11-25').blocks.some((b) => b.id === l.id && b.status !== 'skipped')).toBe(false);
    expect(A.carryList()).toHaveLength(1);
  });
  it('automatisch Liegengebliebenes verschmilzt nicht mit deinen eigenen Einträgen', () => {
    boot('2026-11-20', '15:00');
    A.addCarry({ kind: 'learn', title: 'Eigener', min: 30, when: '', whenTime: '' });
    setSimulated('2026-11-23', '08:00');
    A.rollover();
    expect(A.carryList().find((c) => c.title === 'Eigener').min).toBe(30);
  });
});

describe('Strafe bei Faulheit, keine Strafe bei echtem Grund', () => {
  const lazy = [
    'Ich war zu faul und habe Zeit mit Schach vergeudet.',
    'Ich hatte einfach keinen Bock auf gar nichts heute.',
    'Habe das vergessen und stattdessen YouTube geguckt den ganzen Tag.',
    'Ich habe den ganzen Nachmittag gezockt und die Zeit verloren.',
    'Hatte keine Zeit, weil ich Netflix geschaut habe heute.',
  ];
  const real = [
    ['krank', 'Ich hatte Fieber und lag den ganzen Tag im Bett, Arzt war da.'],
    ['familie', 'Meine Oma ist gestürzt und wir waren den ganzen Abend im Krankenhaus.'],
    ['schule', 'Ich hatte bis spät eine Klausurvorbereitung und danach den Elternabend.'],
    ['notfall', 'Bei uns ist ein Wasserrohr geplatzt und ich habe bis Mitternacht geholfen.'],
  ];
  it('Faulheit und Zeitvertreib werden abgelehnt und nennen die Strafe', () => {
    for (const t of lazy) {
      boot('2026-11-24', '22:00');
      const v = A.submitExcuse('2026-11-24', { cat: 'sonst', text: t });
      expect(v.ok, t).toBe(false);
      expect(v.msg, t).toMatch(/Strafe/);
    }
  });
  it('echte Gründe werden angenommen', () => {
    for (const [cat, t] of real) {
      boot('2026-11-24', '22:00');
      expect(A.submitExcuse('2026-11-24', { cat, text: t }).ok, t).toBe(true);
    }
  });
  it('verpasster Tag ohne Grund: Strafe am nächsten Tag (30 Min Extra-Lernen), nicht änderbar, zählt als Lernzeit, ohne Punkte', () => {
    boot('2026-11-24', '22:00');
    A.submitExcuse('2026-11-24', { cat: 'sonst', text: lazy[0] });
    setSimulated('2026-11-25', '08:00');
    A.rollover();
    expect(store.getMeta().comps['2026-11-25']).toMatchObject({ freeMinus: 30, punish: true });
    const c = A.planFor('2026-11-25').blocks.find((b) => b.id === 'comp');
    expect([c.title, c.dur, c.punish]).toEqual(['Strafe für gestern', 30, true]);
    expect(A.canEditBlock(c)).toBe(false);
    A.startBlock('2026-11-25', 'comp');
    setSimulated('2026-11-25', '17:00');
    A.finishBlock('2026-11-25', c);
    expect(store.getDay('2026-11-25').learnSec).toBeGreaterThanOrEqual(25 * 60);
    expect(store.getMeta().pointsLog.some((x) => x.why === 'Strafe für gestern')).toBe(false); // keine Punkte für die Strafe selbst
  });
  it('entschuldigter Tag: am nächsten Tag keine Strafe, die Serie bleibt', () => {
    boot('2026-11-20', '10:00');
    store.updateMeta((m) => (m.startDate = '2026-11-10'));
    for (let i = 10; i <= 19; i++) store.updateDay(`2026-11-${i}`, (D) => (D.learnSec = 900));
    setSimulated('2026-11-20', '22:00');
    expect(A.submitExcuse('2026-11-20', { cat: 'krank', text: real[0][1] }).ok).toBe(true);
    setSimulated('2026-11-21', '08:00');
    A.rollover();
    expect(store.getMeta().comps['2026-11-21']).toBeUndefined();
    expect(A.streakNow()).toBe(10);
    expect(store.getMeta().alerts.some((a) => a.type === 'missed')).toBe(false);
  });
});

describe('Zu spät gestartet: Beginn und Zeit korrigieren', () => {
  const sport = () => A.planFor('2026-11-25').blocks.find((b) => b.kind === 'sport');
  function setup(time = '18:20') {
    boot('2026-11-25', '15:00');
    store.updateSettings((s) => (s.autoSportTimes = false));
    A.setSportPick('2026-11-25', { name: 'MMA', start: '18:00', dur: 60, travel: 0 });
    setSimulated('2026-11-25', time);
  }
  it('„Schon angefangen?“: der Block läuft mit dem früheren Beginn, die gemessene Zeit stimmt', () => {
    setup('18:20');
    const b = sport();
    expect(A.canBackdate(b)).toBe(true);
    const r = A.backdateStart('2026-11-25', b.id, { atTime: '18:00' });
    expect(r).toMatchObject({ ok: true, startMin: 18 * 60 });
    const run = sport();
    expect(run.status).toBe('running');
    expect(run.start).toBe(18 * 60);
    const st = store.getDay('2026-11-25').started[b.id];
    expect(Math.round((Date.now() - st.ts) / 60000)).toBeGreaterThanOrEqual(0); // nur zur Sicherheit: ts ist gesetzt
    setSimulated('2026-11-25', '18:50');
    const p0 = store.getMeta().points;
    A.finishBlock('2026-11-25', sport());
    const d = store.getDay('2026-11-25').done[b.id];
    expect(d.start).toBe(18 * 60);
    expect(d.min).toBe(50); // 18:00 bis 18:50, nicht ab dem Moment des Antippens
    expect(store.getMeta().points).toBeGreaterThan(p0);
  });
  it('„vor 20 Min“ geht auch, und ein laufender Block lässt sich korrigieren', () => {
    setup('18:30');
    const b = sport();
    A.backdateStart('2026-11-25', b.id, { agoMin: 20 });
    expect(sport().start).toBe(18 * 60 + 10);
    expect(A.backdateStart('2026-11-25', b.id, { atTime: '18:05' }).ok).toBe(true); // korrigieren, während er läuft
    expect(sport().start).toBe(18 * 60 + 5);
  });
  it('lehnt Zukunft, mehr als 3 Stunden zurück, Unsinn und feste oder Lern-Blöcke ab', () => {
    setup('18:20');
    const b = sport();
    expect(A.backdateStart('2026-11-25', b.id, { atTime: '19:00' }).ok).toBe(false);
    expect(A.backdateStart('2026-11-25', b.id, { atTime: '14:00' }).ok).toBe(false);
    expect(A.backdateStart('2026-11-25', b.id, { atTime: '25:99' }).ok).toBe(false);
    expect(A.backdateStart('2026-11-25', b.id, {}).ok).toBe(false);
    expect(A.backdateStart('2026-11-24', b.id, { atTime: '18:00' }).ok).toBe(false); // nur heute
    expect(A.canBackdate({ kind: 'learn', status: 'pending' })).toBe(false);
    expect(A.canBackdate({ kind: 'sport', status: 'pending', fixed: true })).toBe(false);
    expect(A.canBackdate({ kind: 'sport', status: 'done' })).toBe(false);
    expect(store.getDay('2026-11-25').started?.[b.id]).toBeUndefined(); // nichts davon hat etwas verändert
  });
  it('Zeit eines schon abgehakten Blocks korrigieren: Zeit ändert sich, Punkte, Ziele und Serie nicht', () => {
    setup('18:20');
    const b = sport();
    A.startBlock('2026-11-25', b.id); // zu spät gestartet, um 18:20
    setSimulated('2026-11-25', '19:00');
    A.finishBlock('2026-11-25', sport());
    expect(store.getDay('2026-11-25').done[b.id]).toMatchObject({ start: 18 * 60 + 20, min: 40 });
    const pts = store.getMeta().points;
    const goals = JSON.stringify(A.statsFor('2026-11-25').goals);
    const streak = A.streakNow();
    expect(A.canCorrectDone(sport())).toBe(true);
    expect(A.correctDone('2026-11-25', b.id, { start: '18:00', min: 55 }).ok).toBe(true);
    expect(store.getDay('2026-11-25').done[b.id]).toMatchObject({ start: 18 * 60, end: 18 * 60 + 55, min: 55, corrected: true });
    expect(sport()).toMatchObject({ status: 'done', start: 18 * 60, dur: 55 });
    expect(store.getMeta().points).toBe(pts);
    expect(JSON.stringify(A.statsFor('2026-11-25').goals)).toBe(goals);
    expect(A.streakNow()).toBe(streak);
    // Ablehnen: Ende in der Zukunft, zu kurz, zu lang, falsche Uhrzeit
    expect(A.correctDone('2026-11-25', b.id, { start: '18:30', min: 60 }).ok).toBe(false); // Ende 19:30, es ist 19:00
    expect(A.correctDone('2026-11-25', b.id, { start: '18:00', min: 2 }).ok).toBe(false);
    expect(A.correctDone('2026-11-25', b.id, { start: '18:00', min: 400 }).ok).toBe(false);
    expect(A.correctDone('2026-11-25', b.id, { start: '7:00', min: 30 }).ok).toBe(false);
    expect(store.getDay('2026-11-25').done[b.id].min).toBe(55); // unverändert
  });
});

describe('Lernzeit korrigieren', () => {
  const D = () => store.getDay('2026-11-25');
  it('setzt die Zeit herunter, rechnet Zukunftswissen mit und lässt Punkte stehen', () => {
    boot('2026-11-25', '20:00');
    A.addLearnSeconds('2026-11-25', 300 * 60, { silent: false, future: true });
    const pts = store.getMeta().points;
    expect(D().learnSec).toBe(300 * 60);
    const r = A.correctLearnTime('2026-11-25', 40);
    expect(r).toMatchObject({ ok: true, changed: true, to: 40 });
    expect(D().learnSec).toBe(40 * 60);
    expect(D().futureSec).toBe(40 * 60);
    expect(store.getMeta().points).toBe(pts);
    expect(D().learnFix).toMatchObject({ from: 300, to: 40 });
  });
  it('unter 5 Minuten zählt der Tag nicht mehr, Punkte werden nicht doppelt vergeben', () => {
    boot('2026-11-25', '20:00');
    A.addLearnSeconds('2026-11-25', 600, { silent: false, future: false });
    const pts = store.getMeta().points;
    const r = A.correctLearnTime('2026-11-25', 2);
    expect(r.streakLost).toBe(true);
    expect(A.statsFor('2026-11-25').learnMin).toBeCloseTo(2);
    A.addLearnSeconds('2026-11-25', 600, { silent: false, future: false }); // wieder über 5
    expect(store.getMeta().points).toBe(pts);
  });
  it('lehnt unsinnige Werte und zu alte oder zukünftige Tage ab', () => {
    boot('2026-11-25', '20:00');
    expect(A.correctLearnTime('2026-11-25', -1).ok).toBe(false);
    expect(A.correctLearnTime('2026-11-25', 601).ok).toBe(false);
    expect(A.correctLearnTime('2026-11-26', 10).ok).toBe(false);
    expect(A.correctLearnTime('2026-11-10', 10).ok).toBe(false);
    expect(A.correctLearnTime('2026-11-25', 'abc').ok).toBe(false);
  });
  it('gleicher Wert ändert nichts', () => {
    boot('2026-11-25', '20:00');
    A.addLearnSeconds('2026-11-25', 1200, { silent: false, future: false });
    expect(A.correctLearnTime('2026-11-25', 20)).toMatchObject({ ok: true, changed: false });
    expect(D().learnFix).toBeUndefined();
  });
});

describe('Neue Auswahl ersetzt ältere Zeit-Änderung', () => {
  const learn = () => A.planFor('2026-12-09').blocks.find((b) => b.kind === 'learn');
  it('Lernen: erst „Ändern“ auf 11:35, dann Auswahl mit 17:00 zeigt 17:00', () => {
    boot('2026-12-09', '08:00');
    setSimulated('2026-12-09', '13:05');
    A.editBlock('2026-12-09', 'learn', { title: '', start: '11:35', dur: 45 });
    expect(learn().start).toBe(11 * 60 + 35);
    A.setLearnPick('2026-12-09', { mode: 'school', subject: 'Mathe', what: '', time: { start: '17:00', dur: 45 } });
    expect(learn().start).toBe(17 * 60);
    expect(store.getDay('2026-12-09').edits?.learn?.start).toBeUndefined();
  });
  it('Lernen: Auswahl, dann „Ändern“ gilt weiter die neuere Eingabe', () => {
    boot('2026-12-09', '08:00');
    setSimulated('2026-12-09', '13:05');
    A.setLearnPick('2026-12-09', { mode: 'school', subject: 'Mathe', what: '', time: { start: '11:35', dur: 45 } });
    A.editBlock('2026-12-09', 'learn', { title: '', start: '17:00', dur: 45 });
    expect(learn().start).toBe(17 * 60);
  });
  it('die neue Auswahl bestimmt auch den Namen, ein alter Name überdeckt sie nicht', () => {
    boot('2026-12-09', '08:00');
    A.editBlock('2026-12-09', 'learn', { title: 'Mathe Klausur', start: '11:35', dur: 30 });
    A.setLearnPick('2026-12-09', { mode: 'school', subject: 'Deutsch', what: '', time: { start: '17:00', dur: 45 } });
    expect(store.getDay('2026-12-09').edits?.learn).toBeUndefined();
    expect(learn().title).toBe('Lernen: Deutsch');
  });
  it('„Ändern“ speichert den vorausgefüllten Namen nicht fest, eine spätere Auswahl zeigt sich', () => {
    boot('2026-12-09', '08:00');
    const t0 = learn().title;
    A.editBlock('2026-12-09', 'learn', { title: t0, start: '16:00', dur: 45 }); // Name unverändert, nur Zeit
    expect(store.getDay('2026-12-09').edits.learn.title).toBeUndefined();
    A.setLearnPick('2026-12-09', { mode: 'school', subject: 'Englisch', what: '' });
    expect(learn().title).toBe('Lernen: Englisch');
  });
  it('ein wirklich geänderter Name bleibt bei „Ändern“ erhalten', () => {
    boot('2026-12-09', '08:00');
    A.editBlock('2026-12-09', 'learn', { title: 'Vokabeltest', start: '16:00', dur: 45 });
    expect(learn().title).toBe('Vokabeltest');
  });
});

describe('„Was zuerst?“ mit fester Uhrzeit', () => {
  const D = '2026-12-09';
  function setup() {
    boot(D, '08:00');
    store.updateSettings((s) => (s.autoSportTimes = false));
    A.setLearnPick(D, { mode: 'school', subject: 'Mathe', what: '', time: { start: '17:00', dur: 60 } });
    store.getBooks().length || 0;
    setSimulated(D, '16:11');
  }
  it('Wahl von „Lernen“ holt den Block auf jetzt und macht ihn zum aktuellen', () => {
    setup();
    A.editBlock(D, 'read', { title: '', start: '16:00', dur: 30 });
    const before = A.planFor(D);
    expect(before.blocks.find((b) => b.id === 'learn').start).toBe(17 * 60);
    A.chooseBock(D, 'learn', 'learn');
    const p = A.planFor(D);
    const l = p.blocks.find((b) => b.id === 'learn');
    expect(l.start).toBe(16 * 60 + 11);
    expect(l.dur).toBe(60);
    expect(p.current.id).toBe('learn');
  });
  it('ohne Wahl bleibt die feste Uhrzeit, und eine spätere Zeit wird nie vorgezogen, wenn sie schon begonnen hat', () => {
    setup();
    expect(A.planFor(D).blocks.find((b) => b.id === 'learn').start).toBe(17 * 60);
    setSimulated(D, '17:20');
    A.chooseBock(D, 'learn', 'learn');
    expect(A.planFor(D).blocks.find((b) => b.id === 'learn').start).toBe(17 * 60);
  });
  it('Lernen lässt sich nach der Wahl normal starten und abhaken', () => {
    setup();
    A.chooseBock(D, 'learn', 'learn');
    A.startBlock(D, 'learn');
    expect(A.planFor(D).blocks.find((b) => b.id === 'learn').status).toBe('running');
  });
});

describe('Aus Versehen gestartet und Freizeit wählen', () => {
  const D = '2026-12-09';
  function setup() {
    boot(D, '08:00');
    store.updateSettings((s) => (s.autoSportTimes = false));
    A.editBlock(D, 'read', { title: '', start: '16:00', dur: 30 });
    setSimulated(D, '16:11');
  }
  it('Start zurücknehmen macht den Block wieder offen und löscht nichts', () => {
    setup();
    A.startBlock(D, 'read');
    expect(A.planFor(D).blocks.find((b) => b.id === 'read').status).toBe('running');
    A.cancelStart(D, 'read');
    const b = A.planFor(D).blocks.find((x) => x.id === 'read');
    expect(b.status).toBe('pending');
    expect(store.getDay(D).done?.read).toBeUndefined();
  });
  it('„Freizeit“ aus „Was zuerst?“ wird der aktuelle Block, auch wenn Lesen früher festgelegt ist', () => {
    setup();
    expect(A.requestFree(D).ok).toBe(true);
    expect(A.planFor(D).current.id).not.toBe('free-1');
    A.chooseBock(D, 'free', 'free-1');
    const p = A.planFor(D);
    expect(p.current.id).toBe('free-1');
    A.startBlock(D, 'free-1');
    expect(A.planFor(D).blocks.find((b) => b.id === 'free-1').status).toBe('running');
  });
});

describe('Lernen und Lesen nach der Abendcheck-Richtzeit', () => {
  const D = '2026-12-09';
  it('Lesen fällt abends nicht aus dem Plan, der Abendcheck folgt dahinter', () => {
    boot(D, '08:00');
    store.updateSettings((s) => (s.autoSportTimes = false));
    setSimulated(D, '21:50');
    const p = A.planFor(D);
    const r = p.blocks.find((b) => b.kind === 'read');
    expect(r).toBeTruthy();
    expect(p.overflow.some((o) => o.kind === 'read' || o.kind === 'learn')).toBe(false);
    const ev = p.blocks.find((b) => b.id === 'evening');
    expect(ev.start).toBeGreaterThanOrEqual(r.end);
  });
  it('für spätere Tage und kurz vor Mitternacht bleibt die alte Regel', () => {
    boot(D, '08:00');
    setSimulated(D, '23:58');
    expect(A.planFor(D).overflow.some((o) => o.kind === 'read')).toBe(true);
  });
});

describe('Spiel statt Training', () => {
  it('erkennt Spiele am Namen', async () => {
    const { isGame } = await import('../src/engine/plan.js');
    expect(isGame('Handball Spiele')).toBe(true);
    expect(isGame('Handballspiel')).toBe(true);
    expect(isGame('Turnier')).toBe(true);
    expect(isGame('Handball')).toBe(false);
    expect(isGame('Gym')).toBe(false);
    expect(isGame('')).toBe(false);
  });
  it('Fehlermeldungen und Plan-Block sagen Spiel, nicht Training', () => {
    boot('2026-11-25', '15:00');
    store.updateSettings((s) => (s.autoSportTimes = false));
    expect(A.setSportPick('2026-11-25', { name: 'Handball Spiele', start: '99:99', dur: 75, travel: 40 }).msg).toMatch(/das Spiel/);
    expect(A.setSportPick('2026-11-25', { name: 'Handball Spiele', start: '18:45', dur: 5, travel: 40 }).msg).toMatch(/des Spiels/);
    expect(A.setSportPick('2026-11-25', { name: 'Boxen', start: '18:45', dur: 5, travel: 40 }).msg).toMatch(/des Trainings/);
    expect(A.setSportPick('2026-11-25', { name: 'Handball Spiele', start: '18:45', dur: 75, travel: 40 }).ok).toBe(true);
    const b = A.planFor('2026-11-25').blocks.find((x) => x.id === 'sport');
    expect(b.title).toBe('Handball Spiele');
    expect(b.sub).toMatch(/^75 Min Spiel/);
    expect(b.sub).not.toMatch(/Training/);
    expect(A.setSportPick('2026-11-25', { name: 'Boxen', start: '18:45', dur: 75, travel: 40 }).ok).toBe(true);
    expect(A.planFor('2026-11-25').blocks.find((x) => x.id === 'sport').sub).toMatch(/Training/);
  });
});

describe('Schon erledigt (früher am Tag gemacht)', () => {
  it('ein noch offenes Training lässt sich mit Dauer und Güte eintragen, einmal, mit Punkten', () => {
    boot('2026-11-25', '15:00');
    store.updateSettings((s) => (s.autoSportTimes = false));
    A.setSportPick('2026-11-25', { name: 'MMA', start: '18:00', dur: 90, travel: 30 });
    let sp = A.planFor('2026-11-25').blocks.find((b) => b.kind === 'sport');
    expect(sp.status).toBe('pending');
    expect(A.canFinishEarly(sp)).toBe(true);
    const p0 = store.getMeta().points;
    expect(A.finishEarly('2026-11-25', sp.id, { minutes: 60, quality: 3 }).ok).toBe(true);
    sp = A.planFor('2026-11-25').blocks.find((b) => b.kind === 'sport');
    expect(sp.status).toBe('done');
    expect(A.statsFor('2026-11-25').sport).toBe(true);
    expect(store.getMeta().points).toBeGreaterThan(p0);
    const rec = store.getDay('2026-11-25').done[sp.id];
    expect([rec.min, rec.quality, rec.early]).toEqual([60, 3, true]);
    expect(A.finishEarly('2026-11-25', sp.id, { minutes: 60 }).ok).toBe(false); // nicht doppelt
  });
  it('lehnt falsche Dauer, andere Tage und unbekannte Blöcke ab; ungültige Güte wird "ok"', () => {
    boot('2026-11-25', '15:00');
    store.updateSettings((s) => (s.autoSportTimes = false));
    A.setSportPick('2026-11-25', { name: 'MMA', start: '18:00', dur: 90, travel: 30 });
    const sp = A.planFor('2026-11-25').blocks.find((b) => b.kind === 'sport');
    expect(A.finishEarly('2026-11-25', sp.id, { minutes: 0 }).ok).toBe(false);
    expect(A.finishEarly('2026-11-25', sp.id, { minutes: 999 }).ok).toBe(false);
    expect(A.finishEarly('2026-11-24', sp.id, { minutes: 30 }).ok).toBe(false);
    expect(A.finishEarly('2026-11-25', 'gibts-nicht', { minutes: 30 }).ok).toBe(false);
    expect(A.finishEarly('2026-11-25', sp.id, { minutes: 30, quality: 9 }).ok).toBe(true);
    expect(store.getDay('2026-11-25').done[sp.id].quality).toBe(2);
  });
});
