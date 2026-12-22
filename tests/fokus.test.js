import { describe, it, expect } from 'vitest';
import { tabZiel, istBedienbar } from '../src/lib/fokus.js';

const liste = ['a', 'b', 'c'];
describe('Tab-Falle im Dialog', () => {
  it('mitten in der Liste: normales Tab', () => {
    expect(tabZiel(liste, 'b', false)).toBeNull();
    expect(tabZiel(liste, 'b', true)).toBeNull();
    expect(tabZiel(liste, 'a', false)).toBeNull();
    expect(tabZiel(liste, 'c', true)).toBeNull();
  });
  it('am Ende springt Tab zum Anfang, am Anfang Umschalt+Tab zum Ende', () => {
    expect(tabZiel(liste, 'c', false)).toBe('a');
    expect(tabZiel(liste, 'a', true)).toBe('c');
  });
  it('Fokus auf dem Rahmen oder außerhalb: zurück in den Dialog', () => {
    expect(tabZiel(liste, 'rahmen', false, 'rahmen')).toBe('a');
    expect(tabZiel(liste, 'rahmen', true, 'rahmen')).toBe('c');
    expect(tabZiel(liste, null, false)).toBe('a');
    expect(tabZiel(liste, 'draussen', true)).toBe('c');
  });
  it('ein einziges Element: bleibt dort', () => {
    expect(tabZiel(['x'], 'x', false)).toBe('x');
    expect(tabZiel(['x'], 'x', true)).toBe('x');
  });
  it('nichts bedienbar: Fokus bleibt auf dem Rahmen', () => {
    expect(tabZiel([], 'rahmen', false, 'rahmen')).toBe('rahmen');
    expect(tabZiel([], null, true)).toBeNull();
  });
  it('bedienbar: nicht deaktiviert, nicht versteckt, kein tabindex -1', () => {
    const el = (o) => ({ tagName: 'BUTTON', getAttribute: () => null, ...o });
    expect(istBedienbar(el({}), true)).toBe(true);
    expect(istBedienbar(el({ disabled: true }), true)).toBe(false);
    expect(istBedienbar(el({ hidden: true }), true)).toBe(false);
    expect(istBedienbar(el({ getAttribute: () => '-1' }), true)).toBe(false);
    expect(istBedienbar(el({ tagName: 'INPUT', type: 'hidden' }), true)).toBe(false);
    expect(istBedienbar(el({}), false)).toBe(false);
    expect(istBedienbar(null, true)).toBe(false);
  });
});
