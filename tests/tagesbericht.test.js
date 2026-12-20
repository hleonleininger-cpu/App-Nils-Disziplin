import { describe, it, expect } from 'vitest';
import { baueBericht, streakAt, erfolge } from '../supabase/functions/jarvis-tagesbericht/bericht.js';
import { computeStreak } from '../src/engine/discipline.js';

const lern = (min, extra = {}) => ({ learnSec: min * 60, ...extra });

describe('Tagesbericht für JARVIS', () => {
  it('gibt es erst nach dem Abendcheck', () => {
    expect(baueBericht({ date: '2026-12-18', day: lern(30) })).toBeNull();
    expect(baueBericht({ date: '2026-12-18', day: lern(30, { evening: { done: false } }) })).toBeNull();
    expect(baueBericht({ date: '2026-12-18', day: undefined })).toBeNull();
  });

  it('fasst den Tag zusammen und lässt Freitext und Begründungstext draußen', () => {
    const day = lern(47, {
      futureSec: 20 * 60, water: 2750, pages: 12, deeds: [{}, {}],
      done: { lunch: { min: 5 }, sport: { min: 75 }, read: { min: 20 } },
      evening: { done: true, at: 1290, rating: 4, words: 'Privater Text', prayer: true },
    });
    const b = baueBericht({ date: '2026-12-18', day, homework: [{ done: false }, { done: true }, null] });
    expect(b.lernen).toEqual({ minuten: 47, zukunftswissen_minuten: 20, streak_zaehlt: true });
    expect(b.erledigte_bloecke).toEqual([{ id: 'sport', minuten: 75 }, { id: 'read', minuten: 20 }]);
    expect(b.abendcheck).toEqual({ um_minute: 1290, bewertung: 4, gebet: true, eigene_worte: true });
    expect(b.hausaufgaben).toEqual({ offen: 1 });
    expect(b.gute_taten).toBe(2);
    expect(JSON.stringify(b)).not.toContain('Privater Text');
  });

  it('nennt bei einer Begründung nur Kategorie und Ergebnis', () => {
    const day = { evening: { done: true }, excuse: { cat: 'krank', text: 'Fieber, lag im Bett.', accepted: true } };
    expect(baueBericht({ date: '2026-12-18', day }).begruendung).toEqual({ kategorie: 'krank', akzeptiert: true });
    expect(JSON.stringify(baueBericht({ date: '2026-12-18', day }))).not.toContain('Fieber');
  });

  it('zählt die Serie wie die App (verpasster Tag, Begründung, Wiedereinstieg)', () => {
    const meta = { startDate: '2026-12-01', restores: { '2026-12-10': 3 } };
    const days = {};
    for (let d = 1; d <= 18; d++) {
      const date = `2026-12-${String(d).padStart(2, '0')}`;
      if (d === 10) days[date] = {}; // verpasst, Wiedereinstieg bringt 3 zurück
      else if (d === 14) days[date] = { excuse: { accepted: true } }; // entschuldigt: hält die Kette
      else if (d === 18) days[date] = lern(1); // heute noch offen
      else days[date] = lern(20);
    }
    const heute = '2026-12-18';
    expect(streakAt(days, heute, meta)).toBe(computeStreak(days, heute, meta));
    expect(streakAt(days, heute, meta)).toBe(9); // 15.-17. (3) + 11.-13. (3) + Wiedereinstieg (3); der 14. hält nur die Kette
  });

  it('listet Erfolge des Tages und Serien-Meilensteine', () => {
    const day = lern(47, { pages: 12, water: 3100, deeds: [{}], done: { sport: { min: 60 } }, evening: { done: true } });
    expect(erfolge(day, 7)).toEqual(['Gelernt: 47 Minuten', 'Sport erledigt', '12 Seiten gelesen', 'Wasserziel erreicht', '1 gute Tat', 'Serie von 7 Tagen erreicht']);
    expect(erfolge({ evening: { done: true } }, 8)).toEqual([]);
    const b = baueBericht({ date: '2026-12-18', day });
    expect(b.erfolge).toContain('Sport erledigt');
    expect(JSON.stringify(b)).not.toContain('Privater');
  });
});
