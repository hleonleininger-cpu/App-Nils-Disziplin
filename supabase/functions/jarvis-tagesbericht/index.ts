// Nur lesend, für JARVIS (lokaler Assistent). GET mit Header x-jarvis-secret (Wert aus public.push_config,
// Schlüssel 'jarvis_secret'), optional ?tag=JJJJ-MM-TT (Standard: heute, Berliner Zeit).
// Liefert den Tagesbericht erst, wenn der Abendcheck dieses Tages erledigt ist (sonst 404 mit hinweis).
// Es gibt nur einen Nutzer: die Funktion nimmt das Konto mit den zuletzt geänderten Einstellungen.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { baueBericht } from './bericht.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'GET') return json({ error: 'method' }, 405);
  const { data: cfg } = await db.from('push_config').select('value').eq('key', 'jarvis_secret').maybeSingle();
  if (!cfg?.value || !same(req.headers.get('x-jarvis-secret') ?? '', cfg.value)) return json({ error: 'forbidden' }, 403);

  const { data: owner } = await db.from('settings').select('user_id').order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (!owner) return json({ error: 'kein Konto' }, 404);
  const uid = owner.user_id;

  const berlinToday = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  const tag = new URL(req.url).searchParams.get('tag') ?? berlinToday;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tag) || tag > berlinToday) return json({ error: 'tag als JJJJ-MM-TT, nicht in der Zukunft' }, 400);

  // 400 Tage Verlauf reichen für die Serie; Grabsteine ({ v: null }) fallen weg.
  const von = new Date(new Date(tag + 'T12:00:00Z').getTime() - 400 * 86400000).toISOString().slice(0, 10);
  const [logs, streak, homework] = await Promise.all([
    db.from('day_log').select('day,data').eq('user_id', uid).gte('day', von).lte('day', tag),
    db.from('streak').select('data').eq('user_id', uid).maybeSingle(),
    db.from('homework').select('data').eq('user_id', uid),
  ]);
  if (logs.error) return json({ error: 'lesen fehlgeschlagen' }, 500);

  const days: Record<string, unknown> = {};
  for (const r of logs.data ?? []) if (r.data?.v) days[r.day] = r.data.v;
  const hw = (homework.data ?? []).map((h) => h.data?.v).filter(Boolean);

  const bericht = baueBericht({ date: tag, day: days[tag] as never, days: days as never, meta: streak.data?.data?.v ?? null, homework: hw as never });
  if (!bericht) return json({ error: 'abendcheck noch nicht erledigt', hinweis: 'Bericht gibt es erst nach dem Abendcheck dieses Tages.' }, 404);
  return json(bericht);
});
