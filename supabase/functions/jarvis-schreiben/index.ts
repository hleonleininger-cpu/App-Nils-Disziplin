// Schreibender Zugang für JARVIS (lokaler Assistent), bewusst klein: vier Aktionen.
// POST mit Header x-jarvis-secret (Wert aus public.push_config, Schlüssel 'jarvis_secret') und JSON:
//   { "aktion": "hausaufgabe", "fach": "Mathe", "titel": "Blatt 3", "faellig": "2026-12-15", "minuten": 45 }
//   { "aktion": "wasser", "ml": 500 }   (zum heutigen Tag, 1 bis 2000 ml)
//   { "aktion": "hausaufgabe_erledigt", "id": "..." }   (setzt done=true, remaining=0)
//   { "aktion": "hausaufgabe_loeschen", "id": "..." }   (wie der Löschen-Knopf der App: Zeile bleibt als Grabstein { v: null })
// Die Zeilen entsprechen dem Format der App (src/core/actions.js: addHomework, addWater, removeHomework); der Sync-Trigger
// setzt server_at, die Geräte holen die Änderung beim nächsten Abgleich. Punkte und Ziele rechnet die App selbst.
// Die App speichert jede Zeile als data = { v: Wert } (src/core/sync.js), nur dann sieht sie den Eintrag.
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

const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const { data: cfg } = await db.from('push_config').select('value').eq('key', 'jarvis_secret').maybeSingle();
  if (!cfg?.value || !same(req.headers.get('x-jarvis-secret') ?? '', cfg.value)) return json({ error: 'forbidden' }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'kein JSON' }, 400);
  }
  const { data: owner } = await db.from('settings').select('user_id').order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (!owner) return json({ error: 'kein Konto' }, 404);
  const uid = owner.user_id;
  const now = new Date();
  const today = appHeute(now, await leseDayEnd(uid));
  // Uhrzeit des Wassereintrags wie die App (nowMin): nach Mitternacht im Zeitfenster über 1440
  const realMin = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hour12: false }).format(now)) % 24 * 60
    + Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', minute: '2-digit' }).format(now));
  const berlinDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(now);
  const berlinMinutes = realMin + (today !== berlinDay ? 1440 : 0);

  if (body.aktion === 'hausaufgabe') {
    const fach = text(body.fach, 60);
    const titel = text(body.titel, 120) || 'Hausaufgabe';
    const faellig = text(body.faellig, 10);
    const minuten = Math.min(600, Math.max(5, Number(body.minuten) || 60));
    if (!fach) return json({ error: 'fach fehlt' }, 400);
    if (faellig && !/^\d{4}-\d{2}-\d{2}$/.test(faellig)) return json({ error: 'faellig als JJJJ-MM-TT' }, 400);
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
    const value = { id, subject: fach, title: titel, due: faellig, effort: minuten, remaining: minuten, done: false, created: today };
    const { error } = await db.from('homework').insert({ user_id: uid, id, data: { v: value }, updated_at: now.toISOString() });
    if (error) return json({ error: 'speichern fehlgeschlagen' }, 500);
    return json({ ok: true, id });
  }

  if (body.aktion === 'hausaufgabe_erledigt' || body.aktion === 'hausaufgabe_loeschen') {
    const id = text(body.id, 64);
    if (!/^[A-Za-z0-9_-]+$/.test(id)) return json({ error: 'id fehlt oder ungültig' }, 400);
    const { data: row } = await db.from('homework').select('data').eq('user_id', uid).eq('id', id).maybeSingle();
    const old = (row?.data as { v?: Record<string, unknown> | null } | null)?.v;
    if (!row || !old) return json({ error: 'nicht gefunden' }, 404);
    const data = body.aktion === 'hausaufgabe_loeschen' ? { v: null } : { v: { ...old, done: true, remaining: 0 } };
    const { error } = await db.from('homework').update({ data, updated_at: now.toISOString() }).eq('user_id', uid).eq('id', id);
    if (error) return json({ error: 'speichern fehlgeschlagen' }, 500);
    return json({ ok: true, id, titel: String(old.title ?? '') });
  }

  if (body.aktion === 'wasser') {
    const ml = Math.round(Number(body.ml));
    if (!Number.isFinite(ml) || ml < 1 || ml > 2000) return json({ error: 'ml von 1 bis 2000' }, 400);
    const { data: row } = await db.from('day_log').select('data').eq('user_id', uid).eq('day', today).maybeSingle();
    const day = ((row?.data as { v?: Record<string, unknown> } | null)?.v ?? {}) as Record<string, unknown>;
    day.water = (Number(day.water) || 0) + ml;
    day.waterLog = [...(Array.isArray(day.waterLog) ? day.waterLog : []), { t: berlinMinutes, ml }];
    const { error } = await db.from('day_log').upsert({ user_id: uid, day: today, data: { v: day }, updated_at: now.toISOString() }, { onConflict: 'user_id,day' });
    if (error) return json({ error: 'speichern fehlgeschlagen' }, 500);
    return json({ ok: true, wasser_ml: day.water });
  }
  return json({ error: 'unbekannte aktion' }, 400);
});
