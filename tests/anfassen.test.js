import { describe, it, expect } from 'vitest';
import * as F from '../src/engine/anfassen.js';
import { sleepNight } from '../src/engine/werkstatt.js';

describe('Schlaf-Regler', () => {
  it('links 3 Stunden, oben 7,5, rechts 12, in Viertelstunden', () => {
    expect(F.dialMinutes(-100, 0)).toBe(180);
    expect(F.dialMinutes(0, -100)).toBe(450);
    expect(F.dialMinutes(100, 0)).toBe(720);
    expect(F.dialMinutes(3, -100) % 15).toBe(0);
  });
  it('unterhalb der Mitte bleibt er am näheren Ende', () => {
    expect(F.dialMinutes(-50, 40)).toBe(180);
    expect(F.dialMinutes(50, 40)).toBe(720);
  });
  it('die eingestellte Dauer gilt vor der gerechneten', () => {
    const days = { '2027-01-01': { sleep: { bed: 1320 } }, '2027-01-02': { wake: 420, sleepMin: 390 } };
    expect(sleepNight(days, '2027-01-02')).toBe(390);
    delete days['2027-01-02'].sleepMin;
    expect(sleepNight(days, '2027-01-02')).toBe(540);
  });
});

describe('Fokus-Uhr', () => {
  it('starten, anhalten, weiter, zurücksetzen', () => {
    let t = F.timer(25);
    t = F.start(t, 1000);
    expect(F.rest(t, 61000)).toBe(1440);
    t = F.pause(t, 61000);
    expect(F.rest(t, 999999)).toBe(1440);
    t = F.start(t, 100000);
    expect(F.rest(t, 101000)).toBe(1439);
    expect(F.rest(F.timer(25), 0)).toBe(1500);
  });
  it('läuft nie unter null und startet abgelaufen neu', () => {
    const t = F.start(F.timer(1), 0);
    expect(F.rest(t, 10 * 60000)).toBe(0);
    expect(F.rest(F.start(t, 10 * 60000), 10 * 60000)).toBe(60);
  });
  it('kaputter Speicherstand ergibt 25 Minuten', () => {
    expect(F.readTimer('kaputt')).toEqual(F.timer(25));
    expect(F.readTimer('{"total":-3}')).toEqual(F.timer(25));
    expect(F.readTimer(JSON.stringify(F.timer(5)))).toEqual(F.timer(5));
  });
});

describe('Tipps', () => {
  it('Wasser richtet sich nach der Uhrzeit', () => {
    expect(F.tipWasser(0, 3000, 8 * 60)).toMatch(/Noch 3000 ml/);
    expect(F.tipWasser(250, 3000, 16 * 60)).toMatch(/zurück/);
    expect(F.tipWasser(3000, 3000, 12 * 60)).toMatch(/geschafft/i);
  });
  it('Schlaf, Schritte, Lesen', () => {
    expect(F.tipSchlaf(null, 480)).toMatch(/wie lange/);
    expect(F.tipSchlaf(390, 480)).toMatch(/früher ins Bett/);
    expect(F.tipSchlaf(490, 480)).toMatch(/Ausgeschlafen/);
    expect(F.tipSchritte(5000, 8000)).toMatch(/3\.000/);
    expect(F.tipSchritte(9000, 8000)).toMatch(/Geschafft/);
    expect(F.tipLesen(0)).toMatch(/Zehn Seiten/);
    expect(F.tipLesen(1)).toMatch(/^1 Seite /);
  });
});
