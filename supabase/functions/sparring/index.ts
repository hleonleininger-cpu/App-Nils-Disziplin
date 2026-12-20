// Sparringspartner: Gesprächsübung mit einer KI-Gegenseite (Verhandeln, Argumentieren, Vorstellungsgespräch).
// Braucht eine angemeldete App-Nutzung (JWT) und das Supabase-Geheimnis ANTHROPIC_API_KEY.
// Der Schlüssel steht nie im Code oder in der App, nur als Secret der Funktion.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MODEL = 'claude-sonnet-5-5';
const MAX_MSGS = 24;
const MAX_CHARS = 1500;

const SZENEN: Record<string, string> = {
  taschengeld: 'Du spielst die Eltern. Der Nutzer will mehr Taschengeld aushandeln. Sei freundlich, aber gib nicht sofort nach. Verlange gute Argumente.',
  nebenjob: 'Du spielst eine Chefin im Vorstellungsgespräch für einen Schülerjob. Stelle Fragen, bleib höflich, aber prüfe, ob der Nutzer zuverlässig wirkt.',
  referat: 'Du spielst einen kritischen Lehrer, der nach einem Referat Nachfragen stellt. Frag nach Belegen und Zusammenhängen.',
  streit: 'Du spielst einen Mitschüler, der anderer Meinung ist. Bleib sachlich. Der Nutzer übt, ruhig zu argumentieren und zuzuhören.',
};

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ fehler: 'nur POST' }, 405);

  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ fehler: 'nicht_eingerichtet' }, 503);

  const auth = req.headers.get('Authorization') || '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return json({ fehler: 'nicht_angemeldet' }, 401);

  let body: { szene?: string; nachrichten?: { rolle: string; text: string }[] };
  try {
    body = await req.json();
  } catch {
    return json({ fehler: 'ungueltig' }, 400);
  }
  const szene = SZENEN[body.szene || ''];
  const msgs = Array.isArray(body.nachrichten) ? body.nachrichten.slice(-MAX_MSGS) : [];
  if (!szene || !msgs.length || msgs[msgs.length - 1].rolle !== 'nutzer') return json({ fehler: 'ungueltig' }, 400);

  const messages = msgs.map((m) => ({ role: m.rolle === 'nutzer' ? 'user' : 'assistant', content: String(m.text || '').slice(0, MAX_CHARS) }));
  const system = `${szene}
Du sprichst Deutsch, kurz (höchstens vier Sätze) und natürlich wie ein Mensch. Der Nutzer ist ein Schüler und übt. Bleib in der Rolle.
Wenn der Nutzer "Auswertung" schreibt, verlasse die Rolle und gib in höchstens sechs Sätzen Rückmeldung: was gut war, was besser geht, ein konkreter Tipp.`;

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: 400, system, messages }),
  });
  if (!r.ok) return json({ fehler: 'ki_fehler', status: r.status }, 502);
  const j = await r.json();
  const text = (j.content || []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('\n').trim();
  return json({ text });
});
