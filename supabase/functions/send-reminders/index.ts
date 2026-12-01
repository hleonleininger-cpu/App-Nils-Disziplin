// Edge Function für Web-Push, komplett ohne manuell gesetzte Geheimnisse:
//  - GET  ?public_key=1  gibt den öffentlichen VAPID-Schlüssel zurück (erzeugt das Schlüsselpaar beim ersten Aufruf).
//  - POST (jede Minute per pg_cron) verschickt fällige Erinnerungen. Geschützt durch das Geheimnis aus public.push_config.
// Schlüssel und Geheimnis liegen nur in der Tabelle public.push_config (für Clients unlesbar).
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase der Funktion automatisch bereit.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type, x-client-info', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json' } });

async function cfg(key: string): Promise<string | null> {
  const { data } = await db.from('push_config').select('value').eq('key', key).maybeSingle();
  return data?.value ?? null;
}

async function vapid(): Promise<{ publicKey: string; privateKey: string }> {
  let pub = await cfg('vapid_public');
  let priv = await cfg('vapid_private');
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    // ignoreDuplicates: bei gleichzeitigem ersten Aufruf gewinnt der erste, danach wird neu gelesen
    await db.from('push_config').upsert([{ key: 'vapid_public', value: k.publicKey }, { key: 'vapid_private', value: k.privateKey }], { onConflict: 'key', ignoreDuplicates: true });
    pub = await cfg('vapid_public');
    priv = await cfg('vapid_private');
  }
  return { publicKey: pub!, privateKey: priv! };
}

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function push(userId: string, payload: Record<string, string>) {
  const { data: subs } = await db.from('push_subscriptions').select('endpoint,subscription').eq('user_id', userId);
  let ok = 0;
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(s.subscription, JSON.stringify(payload));
      ok++;
    } catch (e) {
      // 404/410: das Abo ist abgelaufen, aufräumen
      if ([404, 410].includes((e as { statusCode?: number }).statusCode ?? 0)) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    }
  }
  return ok;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const url = new URL(req.url);

  if (req.method === 'GET') {
    if (url.searchParams.get('public_key')) return json({ publicKey: (await vapid()).publicKey });
    return json({ ok: true });
  }

  const secret = await cfg('cron_secret');
  const given = req.headers.get('x-cron-secret') ?? '';
  if (!secret || !same(given, secret)) return json({ error: 'forbidden' }, 403);

  const keys = await vapid();
  webpush.setVapidDetails('https://app-nils-disziplin.vercel.app', keys.publicKey, keys.privateKey);

  const now = new Date();
  const iso = (ms: number) => new Date(now.getTime() - ms).toISOString();
  // Fällig und höchstens 20 Minuten alt (nach einer Pause kommt nicht alles auf einmal)
  const { data: due } = await db.from('reminders').select('*').eq('sent', false).lte('fire_at', now.toISOString()).gte('fire_at', iso(20 * 60000));
  let sent = 0;
  for (const r of due ?? []) {
    sent += await push(r.user_id, { title: r.title, body: r.body, tag: r.tag ?? r.rid });
    await db.from('reminders').update({ sent: true }).match({ user_id: r.user_id, rid: r.rid });
  }
  // Zweite, härtere Nachricht, wenn nach 10 Minuten keine Reaktion kam
  const { data: hard } = await db.from('reminders').select('*').eq('sent', true).eq('acked', false).eq('hard_sent', false).lte('fire_at', iso(10 * 60000)).gte('fire_at', iso(40 * 60000));
  let hardSent = 0;
  for (const r of hard ?? []) {
    if (r.hard_body) hardSent += await push(r.user_id, { title: 'Nils.', body: r.hard_body, tag: (r.tag ?? r.rid) + '-hart' });
    await db.from('reminders').update({ hard_sent: true }).match({ user_id: r.user_id, rid: r.rid });
  }
  // Alte Zeilen aufräumen
  await db.from('reminders').delete().lt('fire_at', iso(3 * 24 * 3600 * 1000));
  return json({ due: due?.length ?? 0, sent, hard: hard?.length ?? 0, hardSent });
});
