import { describe, it, expect } from 'vitest';
import { parseFeed } from '../supabase/functions/tagesschau-heute/parse.js';
import { DEFAULT_SETTINGS } from '../src/core/defaults.js';

const item = (title, desc, pub, link = 'https://www.tagesschau.de/inland/a-100.html') =>
  `<item><title>${title}</title><link>${link}</link><description>${desc}</description><pubDate>${pub}</pubDate><content:encoded><![CDATA[<p>egal</p>]]></content:encoded></item>`;
const feed = (...items) => `<?xml version="1.0"?><rss><channel><title>tagesschau.de</title>${items.join('')}</channel></rss>`;

describe('Tagesschau-Feed lesen', () => {
  it('nimmt nur Meldungen des Tages, neueste zuerst, höchstens max', () => {
    const xml = feed(
      item('Alt', 'gestern', 'Thu, 10 Dec 2026 20:00:00 +0100'),
      item('Eins', 'a', 'Fri, 11 Dec 2026 08:00:00 +0100'),
      item('Drei', 'c', 'Fri, 11 Dec 2026 15:00:00 +0100'),
      item('Zwei', 'b', 'Fri, 11 Dec 2026 12:00:00 +0100'),
    );
    const r = parseFeed(xml, { day: '2026-12-11', max: 2 });
    expect(r.map((x) => x.title)).toEqual(['Drei', 'Zwei']);
    expect(r[0].time).toBe('15:00');
  });
  it('rechnet in Berliner Zeit: 23:30 Uhr UTC gehört schon zum nächsten Tag', () => {
    const r = parseFeed(feed(item('Spät', 'x', 'Thu, 10 Dec 2026 23:30:00 +0000')), { day: '2026-12-11' });
    expect(r).toHaveLength(1);
    expect(r[0].time).toBe('00:30');
  });
  it('entfernt Markup und Entitäten und kürzt lange Texte sauber', () => {
    const long = 'Das ist ein Satz. '.repeat(30);
    const r = parseFeed(feed(item('A &amp; B &quot;C&quot;', `<b>Fett</b> &lt;x&gt; ${long}`, 'Fri, 11 Dec 2026 10:00:00 +0100')), { day: '2026-12-11', textMax: 80 });
    expect(r[0].title).toBe('A & B "C"');
    expect(r[0].text).toMatch(/^Fett <x> Das ist/);
    expect(r[0].text.length).toBeLessThanOrEqual(84);
    expect(r[0].text.endsWith(' …')).toBe(true);
  });
  it('lässt Links weg, die nicht auf tagesschau.de zeigen', () => {
    const r = parseFeed(feed(item('X', 'y', 'Fri, 11 Dec 2026 10:00:00 +0100', 'https://evil.example/x')), { day: '2026-12-11' });
    expect(r[0].link).toBe('');
  });
  it('überspringt Sendungs-Videos, deren Teaser nur den Titel wiederholt', () => {
    const r = parseFeed(feed(item('tagesschau', 'tagesschau', 'Fri, 11 Dec 2026 16:25:00 +0100'), item('Echte Meldung', 'Mit Text.', 'Fri, 11 Dec 2026 16:00:00 +0100')), { day: '2026-12-11' });
    expect(r.map((x) => x.title)).toEqual(['Echte Meldung']);
  });
  it('übergeht kaputte Einträge und liefert bei leerem Feed eine leere Liste', () => {
    expect(parseFeed(feed(item('', 'y', 'Fri, 11 Dec 2026 10:00:00 +0100'), item('Z', 'y', 'kein Datum')), { day: '2026-12-11' })).toEqual([]);
    expect(parseFeed('', { day: '2026-12-11' })).toEqual([]);
  });
});

describe('Schalter', () => {
  it('die Nachrichtenkarte ist standardmäßig aus', () => {
    expect(DEFAULT_SETTINGS.newsCard).toBe(false);
  });
});
