import { describe, it, expect } from 'vitest';
import { BUILTIN_PACKS } from '../src/data/packs/index.js';
import { validatePack } from '../src/engine/importer.js';
import { DEFAULT_TOPICS } from '../src/data/topics.js';

describe('Mitgelieferte Pakete', () => {
  it('es gibt 16 Pakete und jedes Thema hat mindestens eines', () => {
    expect(BUILTIN_PACKS.length).toBe(16);
    for (const t of DEFAULT_TOPICS) expect(BUILTIN_PACKS.some((p) => p.topic === t.id), t.id).toBe(true);
  });
  it('keine doppelten IDs', () => {
    const ids = BUILTIN_PACKS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  for (const p of BUILTIN_PACKS) {
    describe(p.id, () => {
      it('besteht die strenge Prüfung wie beim Import', () => {
        const r = validatePack(p, { strict: true });
        expect(r.errors, r.errors.join(' | ')).toEqual([]);
        expect(r.ok).toBe(true);
      });
      it('hat echte Quellen, mindestens zwei, jede mit Titel', () => {
        expect(p.sources.length).toBeGreaterThanOrEqual(2);
        for (const s of p.sources) {
          expect(s.title.length).toBeGreaterThan(10);
          expect(s.title).not.toMatch(/platzhalter|nicht quellengeprüft/i);
          if (s.url) expect(s.url).toMatch(/^https:\/\//);
        }
        expect(p.sources.some((s) => s.url), 'mindestens eine Quelle mit Link').toBe(true);
      });
      it('ist vollständig: Erklärung, Begriffe, Karten, Quiz, Fragen, Erkläre-es, Praxis, Szenario', () => {
        expect(p.explain.length).toBeGreaterThanOrEqual(3);
        expect(p.terms.length).toBeGreaterThanOrEqual(4);
        expect(p.flashcards.length).toBeGreaterThanOrEqual(5);
        expect(p.quiz.length).toBeGreaterThanOrEqual(5);
        expect(p.questions.length).toBeGreaterThanOrEqual(2);
        expect(p.teachBack?.prompt).toBeTruthy();
        expect(p.practice?.task && p.practice?.how && p.practice?.check).toBeTruthy();
        expect(p.scenarios.length).toBeGreaterThanOrEqual(1);
      });
      it('Quiz: genau eine gültige richtige Antwort, Optionen verschieden', () => {
        for (const q of p.quiz) {
          expect(q.options.length).toBeGreaterThanOrEqual(3);
          expect(new Set(q.options).size).toBe(q.options.length);
          expect(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length).toBe(true);
          expect(q.explain.length).toBeGreaterThan(5);
        }
      });
      it('Szenarien haben genau eine beste Option', () => {
        for (const s of p.scenarios) expect(s.options.filter((o) => o.best).length).toBe(1);
      });
    });
  }
  it('die richtigen Antworten sind nicht immer an derselben Stelle', () => {
    const counts = [0, 0, 0, 0];
    for (const p of BUILTIN_PACKS) for (const q of p.quiz) counts[q.answer]++;
    const total = counts.reduce((a, b) => a + b, 0);
    for (const c of counts) expect(c / total).toBeLessThan(0.5);
  });
});
