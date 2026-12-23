import { describe, it, expect } from 'vitest';
import { FARBEN, farbVars, kontrast } from '../src/lib/farbe.js';

describe.each(FARBEN.map(([id]) => id))('Farbe %s', (name) => {
  it.each([['dunkel', true, '#12151b'], ['hell', false, '#ffffff']])('ist %s lesbar', (_n, dunkel, grund) => {
    const v = farbVars(name, dunkel);
    expect(kontrast(v['--accent'], grund)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(v['--accent-ink'], v['--accent'])).toBeGreaterThanOrEqual(4.5);
  });
});

it('unbekannter Name fällt auf Orange zurück', () => {
  expect(farbVars('gibtsnicht', true)).toEqual(farbVars('orange', true));
});
