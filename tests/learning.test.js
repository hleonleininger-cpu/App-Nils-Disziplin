import { describe, it, expect } from 'vitest';
import { parseImport, validatePack } from '../src/engine/importer.js';
import { pickTopic, newProgress, buildSession, statusOf, applyScore, matchKeyPoints, packsFor, itemsFromPacks } from '../src/engine/learning.js';
import { BUILTIN_PACKS } from '../src/data/packs/index.js';
import { DEFAULT_TOPICS } from '../src/data/topics.js';

describe('Import JSON', () => {
  it('gültiges Paket', () => {
    const r = parseImport(JSON.stringify({ topic: 'finanzen', title: 'Test', sources: [{ title: 'BGB § 488' }], quiz: [{ q: 'A?', options: ['a', 'b'], answer: 1 }] }));
    expect(r.results[0].ok).toBe(true);
    expect(r.results[0].pack.id).toBe('finanzen-test');
  });
  it('lehnt kaputtes JSON ab', () => {
    expect(parseImport('{ kaputt').fatal).toMatch(/JSON/);
  });
  it('meldet fehlende Felder und falschen Antwortindex', () => {
    const r = validatePack({ title: 'x', quiz: [{ q: 'A?', options: ['a', 'b'], answer: 5 }] }, { strict: true });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/zu welchem Thema/);
    expect(r.errors.join(' ')).toMatch(/Quizfrage 1/);
  });
  it('alle eingebauten Pakete sind gültig', () => {
    for (const p of BUILTIN_PACKS) {
      const r = validatePack(p);
      expect(r.errors, p.id).toEqual([]);
    }
  });
});

describe('Import Markdown', () => {
  const md = `# Zinsen
topic: finanzen
level: 2

## Zusammenfassung
Kurz und knapp.

## Erklärung
### Grundlage
Text eins.

## Fachbegriffe
- Zins: Preis für Geld

## Karteikarten
- Was ist Zins? => Preis für geliehenes Geld

## Quiz
### Was ist 10% von 100?
- [ ] 1
- [x] 10
- [ ] 100
Erklärung: Zehn Prozent.

## Fragen
- Erkläre Zins? || Preis; Geld

## Erkläre es einem Freund
Aufgabe: Erkläre Zins.
Begriffe: Zins; Kredit
Nachfragen: Warum gibt es Zins?

## Quellen
- Bundesbank | https://www.bundesbank.de

## Praxisaufgabe
Aufgabe: Rechne ein eigenes Beispiel.
So geht's: Nimm 1000 Euro und 5 Prozent.
Check: Du kommst auf 1629 nach 10 Jahren.

## Unsicher
- Die genaue Inflationsrate hängt vom Jahr ab.`;
  it('parst alle Abschnitte', () => {
    const r = parseImport(md).results[0];
    expect(r.errors).toEqual([]);
    const p = r.pack;
    expect(p.topic).toBe('finanzen');
    expect(p.level).toBe(2);
    expect(p.explain[0].heading).toBe('Grundlage');
    expect(p.terms[0].term).toBe('Zins');
    expect(p.flashcards[0].a).toMatch(/Preis/);
    expect(p.quiz[0].answer).toBe(1);
    expect(p.quiz[0].explain).toBe('Zehn Prozent.');
    expect(p.questions[0].keyPoints).toEqual(['Preis', 'Geld']);
    expect(p.teachBack.mustInclude).toEqual(['Zins', 'Kredit']);
    expect(p.sources[0].url).toMatch(/bundesbank/);
  });
});

describe('Themenwahl', () => {
  const topics = DEFAULT_TOPICS;
  const packs = BUILTIN_PACKS;
  const settings = { topicDays: { min: 3, max: 10 } };
  it('wählt am Anfang ein Thema mit Inhalt', () => {
    const id = pickTopic({ date: '2026-11-24', learn: { topics: {}, plan: {} }, topics, packs, settings });
    expect(packsFor(id, packs).length).toBeGreaterThan(0);
  });
  it('bleibt bei Lücken am Thema', () => {
    const p = { ...newProgress(), sessions: 2, runDays: 4, k: 40 };
    const id = pickTopic({ date: '2026-11-25', learn: { current: 'finanzen', topics: { finanzen: p }, plan: {} }, topics, packs, settings });
    expect(id).toBe('finanzen');
  });
  it('wechselt, wenn die Grundlage sitzt', () => {
    const p = { ...newProgress(), sessions: 4, runDays: 4, k: 80, teachPassed: 1 };
    expect(statusOf(p)).toBe('grundlage');
    const id = pickTopic({ date: '2026-11-25', learn: { current: 'finanzen', topics: { finanzen: p }, plan: {} }, topics, packs, settings });
    expect(id).not.toBe('finanzen');
  });
  it('wechselt spätestens nach 10 Tagen', () => {
    const p = { ...newProgress(), sessions: 10, runDays: 10, k: 30 };
    const id = pickTopic({ date: '2026-11-25', learn: { current: 'finanzen', topics: { finanzen: p }, plan: {} }, topics, packs, settings });
    expect(id).not.toBe('finanzen');
  });
});

describe('Sitzung und Wissen', () => {
  it('baut eine Sitzung mit Schritten', () => {
    const packs = packsFor('finanzen', BUILTIN_PACKS);
    const s = buildSession({ topic: { id: 'finanzen' }, packs, progress: newProgress(), date: '2026-11-24' });
    expect(s.steps.length).toBeGreaterThanOrEqual(3);
    expect(s.steps[0].kind).toBe('read');
  });
  it('Wiederkehr beginnt mit Wissenscheck', () => {
    const packs = packsFor('finanzen', BUILTIN_PACKS);
    const p = { ...newProgress(), sessions: 1, seen: [packs[0].id], k: 50 };
    const s = buildSession({ topic: { id: 'finanzen' }, packs, progress: p, date: '2026-11-30' });
    expect(s.steps[0].kind).toBe('check');
  });
  it('Wissensstand steigt und fällt', () => {
    const p = newProgress();
    applyScore(p, 1);
    expect(p.k).toBe(70);
    p.sessions = 1;
    applyScore(p, 0);
    expect(p.k).toBeLessThan(70);
  });
  it('Stichwort-Erkennung', () => {
    const m = matchKeyPoints('Der Zinseszins wächst exponentiell mit der Zeit', ['Zinseszins', 'Zeit', 'exponentiell', 'Banane']);
    expect(m).toEqual([true, true, true, false]);
  });
});

import { routeKey, TABLES } from '../src/core/sync.js';
describe('Sync-Zuordnung', () => {
  it('ordnet Schlüssel den Tabellen zu und zurück', () => {
    const cases = { 'day:2026-11-24': ['day_log', { day: '2026-11-24' }], settings: ['settings', { key: 'settings' }], timetable: ['settings', { key: 'timetable' }], meta: ['streak', {}], books: ['books', {}], learn: ['topics', { key: 'learn' }], 'pack:x-y': ['packs', { id: 'x-y' }], 'excuse:2026-11-24': ['excuses', { day: '2026-11-24' }], 'hw:abc': ['homework', { id: 'abc' }] };
    for (const [k, [t, cols]] of Object.entries(cases)) {
      const r = routeKey(k);
      expect(r.t, k).toBe(t);
      expect(r.to(k)).toEqual(cols);
      expect(r.from(cols), k).toBe(k);
    }
    expect(routeKey('irgendwas').t).toBe('settings');
    expect(TABLES.length).toBe(9);
  });
});

describe('Import: Fehlermeldungen', () => {
  const good = { topic: 'finanzen', title: 'T', sources: [{ title: 'Bundesbank, Monatsbericht' }], quiz: [{ q: 'A?', options: ['a', 'b'], answer: 0 }] };
  it('unvollständiges JSON meldet fehlende Klammer statt Feldfehler', () => {
    const txt = JSON.stringify(good, null, 2).slice(0, -2); // letzte } weg
    const r = parseImport(txt);
    expect(r.fatal).toMatch(/JSON unvollständig oder fehlerhaft/);
    expect(r.fatal).toMatch(/fehlen 1 schließende geschweifte Klammer/);
    expect(r.results).toEqual([]);
  });
  it('Code-Zaun und Einleitung stören nicht', () => {
    const r = parseImport('Hier ist dein Paket:\n```json\n' + JSON.stringify(good) + '\n```\nViel Erfolg');
    expect(r.fatal).toBeNull();
    expect(r.results[0].ok).toBe(true);
  });
  it('JSON mit Text davor ohne Zaun wird nicht als Markdown behandelt', () => {
    const r = parseImport('Paket:\n' + JSON.stringify(good));
    expect(r.results[0].ok).toBe(true);
  });
  it('ausgepackt aus {"pack": {...}}', () => {
    const r = parseImport(JSON.stringify({ pack: good }));
    expect(r.results[0].ok).toBe(true);
  });
  it('nennt Zeile bei Syntaxfehler', () => {
    const r = parseImport('{\n "topic": "x",\n "title": "y"\n "quiz": []\n}');
    expect(r.fatal).toMatch(/Zeile \d/);
  });
});

describe('Import: Quellen, unsicher, Praxisaufgabe', () => {
  const base = { topic: 'finanzen', title: 'T', quiz: [{ q: 'A?', options: ['a', 'b'], answer: 0 }] };
  it('Paket ohne Quellen wird abgelehnt, nicht nur gewarnt', () => {
    const r = parseImport(JSON.stringify(base)).results[0];
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/nennt keine Quellen/);
  });
  it('leere oder Platzhalter-Quellen werden abgelehnt', () => {
    expect(parseImport(JSON.stringify({ ...base, sources: [] })).results[0].ok).toBe(false);
    const r = parseImport(JSON.stringify({ ...base, sources: [{ title: 'Platzhalter-Inhalt, nicht quellengeprüft' }] })).results[0];
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/nur ein Platzhalter/);
  });
  it('mit echter Quelle wird es angenommen und "placeholder" nicht übernommen', () => {
    const r = parseImport(JSON.stringify({ ...base, placeholder: true, sources: [{ title: 'EZB, Geldpolitik', url: 'https://www.ecb.europa.eu' }] })).results[0];
    expect(r.ok).toBe(true);
    expect(r.pack.placeholder).toBe(false);
  });
  it('unsichere Aussagen und Praxisaufgabe bleiben erhalten', () => {
    const j = { ...base, sources: [{ title: 'S' }], uncertain: ['Das ist nicht sicher belegt.'], explain: [{ heading: 'H', text: 'T', refs: ['S'], uncertain: true }], flashcards: [{ q: 'q', a: 'a', uncertain: true }], practice: { task: 'Tu es', how: 'So', check: 'Fertig' } };
    const p = parseImport(JSON.stringify(j)).results[0].pack;
    expect(p.uncertain).toEqual(['Das ist nicht sicher belegt.']);
    expect(p.explain[0].uncertain).toBe(true);
    expect(p.flashcards[0].uncertain).toBe(true);
    expect(p.practice).toEqual({ task: 'Tu es', how: 'So', check: 'Fertig' });
  });
  it('Text wird unverändert übernommen, nicht gekürzt', () => {
    const long = 'x'.repeat(5000);
    const p = parseImport(JSON.stringify({ ...base, sources: [{ title: 'S' }], explain: [{ heading: 'H', text: long }] })).results[0].pack;
    expect(p.explain[0].text).toBe(long);
  });
  it('unvollständige Quiz-Frage lässt das Paket scheitern statt sie stillschweigend wegzulassen', () => {
    const r = parseImport(JSON.stringify({ ...base, sources: [{ title: 'S' }], quiz: [{ q: 'A?', options: ['a'], answer: 0 }] })).results[0];
    expect(r.ok).toBe(false);
  });
  it('JSON ohne öffnende geschweifte Klammer wird klar benannt', () => {
    const txt = '"topic": "finanzen",\n"title": "T",\n"sources": [{"title":"S"}]\n}';
    const r = parseImport(txt);
    expect(r.fatal).toMatch(/öffnende geschweifte Klammer/);
    expect(r.fatal).toMatch(/nicht gelesen/);
    expect(r.results).toEqual([]);
  });
  it('Markdown mit Praxisaufgabe und unsicher', () => {
    const md = '# T\ntopic: finanzen\n\n## Karteikarten\n- a? => b\n\n## Praxisaufgabe\nAufgabe: Mach es\nSo geht\'s: So\nCheck: Gut\n\n## Unsicher\n- Vielleicht\n\n## Quellen\n- Bundesbank | https://www.bundesbank.de';
    const p = parseImport(md).results[0];
    expect(p.ok).toBe(true);
    expect(p.pack.practice.task).toBe('Mach es');
    expect(p.pack.uncertain).toEqual(['Vielleicht']);
  });
});

import { PROMPT_TEMPLATE } from '../src/data/texts.js';
import { PACK_SPEC } from '../src/engine/importer.js';
describe('Neue Themen und Auftrag', () => {
  it('vier neue Themen mit echten Paketen und Praxisaufgabe', () => {
    for (const id of ['gentleman', 'rhetorik', 'selbstorganisation', 'kleidung']) {
      expect(DEFAULT_TOPICS.find((t) => t.id === id), id).toBeDefined();
      const ps = packsFor(id, BUILTIN_PACKS);
      expect(ps.length, id).toBeGreaterThan(0);
      for (const p of ps) {
        expect(p.placeholder).toBe(false);
        expect(p.practice?.task, p.id).toBeTruthy();
        expect(p.flashcards.length).toBeGreaterThanOrEqual(3);
        expect(p.quiz.length).toBeGreaterThanOrEqual(2);
      }
    }
    expect(packsFor('gentleman', BUILTIN_PACKS).length).toBe(2);
  });
  it('Zukunftswissen umfasst weiter Schule und Finanzen, nicht die neuen Themen', () => {
    const future = DEFAULT_TOPICS.filter((t) => t.future).map((t) => t.id);
    expect(future).toEqual(expect.arrayContaining(['schule', 'finanzen']));
    expect(future).not.toContain('gentleman');
  });
  it('alle eingebauten Pakete haben eine Praxisaufgabe', () => {
    for (const p of BUILTIN_PACKS) expect(p.practice?.task, p.id).toBeTruthy();
  });
  it('der Auftrag schreibt Quellen, "unsicher" und das Feld sources vor', () => {
    const t = PROMPT_TEMPLATE('Test', PACK_SPEC);
    expect(t).toMatch(/Jede Aussage hat eine Quelle/);
    expect(t).toMatch(/Gesetze mit Paragraph/);
    expect(t).toMatch(/Fachbücher mit Autor und Ausgabe/);
    expect(t).toMatch(/Bundesbank, EZB, Bundesregierung/);
    expect(t).toMatch(/Keine Blogs ohne Autor/);
    expect(t).toMatch(/"uncertain": true/);
    expect(t).toMatch(/"sources" ist Pflicht/);
    expect(t).toMatch(/lehnt ein Paket ohne echte Quellen ab/);
  });
});

describe('Keine doppelten Fragen in einer Lektion', () => {
  it('über viele Tage, Themen und Wissensstände kommt keine Frage zweimal vor', () => {
    for (const t of DEFAULT_TOPICS) {
      const packs = packsFor(t.id, BUILTIN_PACKS);
      for (let d = 1; d <= 28; d++) {
        for (const prog of [
          { sessions: 0, seen: [], gaps: [], k: 0 },
          { sessions: 3, seen: packs.map((p) => p.id), gaps: [], k: 50 },
          { sessions: 5, seen: [packs[0].id], gaps: itemsFromPacks(packs).slice(0, 4).map((i) => i.id), k: 30 },
        ]) {
          for (const mini of [false, true]) {
            const { steps } = buildSession({ topic: t, packs, progress: prog, date: `2026-12-${String(d).padStart(2, '0')}`, mini });
            const ids = steps.flatMap((s) => (s.items || []).map((i) => i.id));
            expect(new Set(ids).size, `${t.id} ${d} ${prog.sessions} ${mini}`).toBe(ids.length);
          }
        }
      }
    }
  });
});

describe('Import-Meldungen ohne interne Feldnamen', () => {
  it('nennt keine Feldnamen wie topic, title, answer, teachBack, sources', () => {
    const bad = [
      {},
      { topic: 'x' },
      { topic: 'x', title: 'y', quiz: [{ q: 'a', options: ['b'], answer: 5 }], scenarios: [{ options: [] }], cases: [{}], sources: [] },
      { topic: 'x', title: 'y', explain: [{ text: 'z'.repeat(20001) }], teachBack: { prompt: 'p' }, sources: [{ title: 'Platzhalter' }] },
    ];
    for (const raw of bad) {
      const r = validatePack(raw, { strict: true });
      const all = [...r.errors, ...r.warnings].join(' ');
      expect(all).not.toMatch(/\b(topic|title|answer|teachBack|sources|situation|story|solution|refs|explain|flashcards|best)\b/);
    }
  });
});
