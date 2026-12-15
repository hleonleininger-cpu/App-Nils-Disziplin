// Liest den Tagesschau-RSS-Feed und gibt die Meldungen eines Tages zurück.
// Reines JavaScript ohne Abhängigkeiten, damit es die Edge Function (Deno) und die Tests gleich nutzen.

const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&#39;': "'", '&nbsp;': ' ' };

function clean(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g, (m) => entities[m])
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? clean(m[1]) : '';
};

const cut = (s, max) => {
  if (s.length <= max) return s;
  const part = s.slice(0, max);
  const end = part.lastIndexOf(' ');
  return (end > max * 0.6 ? part.slice(0, end) : part).replace(/[,;:\s]+$/, '') + ' …';
};

/** Datum (JJJJ-MM-TT) in Berlin für einen Zeitpunkt. */
export const berlinDay = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(d);
const berlinTime = (d) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(d);

export function parseFeed(xml, { day, max = 5, textMax = 220 } = {}) {
  const items = [];
  for (const m of String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1];
    const title = tag(b, 'title');
    const when = new Date(tag(b, 'pubDate'));
    if (!title || Number.isNaN(when.getTime())) continue;
    // Sendungs-Videos („tagesschau“, „tagesthemen“ ...) haben keinen eigenen Meldungstext, der Teaser wiederholt nur den Titel
    const desc = tag(b, 'description');
    if (!desc || desc.toLowerCase() === title.toLowerCase()) continue;
    const link = tag(b, 'link');
    items.push({
      title,
      text: cut(desc, textMax),
      link: /^https:\/\/(www\.)?tagesschau\.de\//.test(link) ? link : '',
      day: berlinDay(when),
      time: berlinTime(when),
      ts: when.getTime(),
    });
  }
  items.sort((a, b) => b.ts - a.ts);
  const pick = day ? items.filter((i) => i.day === day) : items;
  return pick.slice(0, max).map(({ ts, ...rest }) => rest);
}
