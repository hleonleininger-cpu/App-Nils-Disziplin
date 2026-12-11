// Holt die aktuellen Schlagzeilen aus dem öffentlichen Tagesschau-RSS-Feed für die Karte "Nachrichten des Tages"
// im Abendcheck. Keine Datenbank, keine Geheimnisse, keine Nutzerdaten. Antwort: bis zu 5 Meldungen von heute.
// Der Feed wird kurz zwischengespeichert, damit nicht jeder Aufruf tagesschau.de belastet.
import { berlinDay, parseFeed } from './parse.js';

const FEED = 'https://www.tagesschau.de/index~rss2.xml';
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'apikey, authorization, content-type',
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'public, max-age=600' } });

let cache: { at: number; xml: string } | null = null;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'GET') return json({ error: 'method' }, 405);
  try {
    if (!cache || Date.now() - cache.at > 10 * 60 * 1000) {
      const r = await fetch(FEED, { headers: { 'user-agent': 'disziplin-app-rss/1.0' }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error('Feed ' + r.status);
      cache = { at: Date.now(), xml: await r.text() };
    }
    const day = berlinDay(new Date());
    const items = parseFeed(cache.xml, { day, max: 5 });
    return json({ day, quelle: 'tagesschau.de', items });
  } catch (e) {
    return json({ error: 'Nachrichten gerade nicht erreichbar', detail: String(e) }, 502);
  }
});
