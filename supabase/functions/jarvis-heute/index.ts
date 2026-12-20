// Nur lesend, für JARVIS (lokaler Assistent). GET mit Header x-jarvis-secret (Wert aus public.push_config,
// Schlüssel 'jarvis_secret'). Liefert Tageslog von heute, Serie/Punkte und offene Hausaufgaben.
// Der Tagesplan selbst wird im Browser berechnet (src/engine/plan.js) und ist hier nicht enthalten.
// Es gibt nur einen Nutzer: die Funktion nimmt das Konto mit den zuletzt geänderten Einstellungen.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

// Der App-Tag endet nach Mitternacht erst zum Tagesende aus den Einstellungen (settings.dayEnd in Minuten, 0 = Mitternacht,
// siehe src/lib/clock.js). Wer um 00:30 noch wach ist, steht noch im alten Tag. Berliner Zeit.
function appHeute(now: Date, dayEnd: number) {
  const tz = { timeZone: 'Europe/Berlin' };
  const day = new Intl.DateTimeFormat('sv-SE', tz).format(now);
  const mins = Number(new Intl.DateTimeFormat('en-GB', { ...tz, hour: '2-digit', hour12: false }).format(now)) % 24 * 60
    + Number(new Intl.DateTimeFormat('en-GB', { ...tz, minute: '2-digit' }).format(now));
  if (!(dayEnd > 0 && dayEnd <= 360) || mins >= dayEnd) return day;
  return new Date(new Date(day + 'T12:00:00Z').getTime() - 86400000).toISOString().slice(0, 10);
}
async function leseDayEnd(uid: string) {
  const { data } = await db.from('settings').select('data').eq('user_id', uid).eq('key', 'settings').maybeSingle();
  return Number((data?.data as { v?: { dayEnd?: number } } | null)?.v?.dayEnd) || 0;
}

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'GET') return json({ error: 'method' }, 405);
  const { data: cfg } = await db.from('push_config').select('value').eq('key', 'jarvis_secret').maybeSingle();
  const given = req.headers.get('x-jarvis-secret') ?? '';
  if (!cfg?.value || !same(given, cfg.value)) return json({ error: 'forbidden' }, 403);

  const { data: owner } = await db.from('settings').select('user_id').order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (!owner) return json({ error: 'kein Konto' }, 404);
  const uid = owner.user_id;
  const today = appHeute(new Date(), await leseDayEnd(uid));

  const [log, streak, homework] = await Promise.all([
    db.from('day_log').select('data').eq('user_id', uid).eq('day', today).maybeSingle(),
    db.from('streak').select('data').eq('user_id', uid).maybeSingle(),
    db.from('homework').select('id,data').eq('user_id', uid),
  ]);
  return json({ heute: today, tageslog: log.data?.data ?? null, serie: streak.data?.data ?? null, hausaufgaben: (homework.data ?? []).map((h) => ({ id: h.id, ...h.data })) });
});
