// jarvis-api v1 (lesende Aktionen), für JARVIS (lokaler Assistent). GET ?aktion=heute|tagesbericht|woche|ziele|klausuren|training|schlaf|karten.
// Header x-jarvis-secret: Wert aus public.push_config, Schlüssel 'jarvis_secret' (oder 'jarvis_secret_next' für die Umstellung).
// Antwort: { ok: true, v: 1, daten } oder { ok: false, v: 1, fehler: { code, hinweis } }. Nie Freitext des Nutzers, jede Antwort unter 2 KB.
// Es gibt nur einen Nutzer: die Funktion nimmt das Konto mit den zuletzt geänderten Einstellungen.
// Die alten Funktionen jarvis-heute, jarvis-schreiben und jarvis-tagesbericht bleiben unverändert.
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as L from './lesen.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const send = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const fail = (status: number, code: string, hinweis: string) => send(L.fehler(code, hinweis), status);

// App-Tag wie in den anderen Jarvis-Funktionen: Berliner Zeit, endet nach Mitternacht erst zum Tagesende aus den Einstellungen.
function appHeute(now: Date, dayEnd: number) {
  const tz = { timeZone: 'Europe/Berlin' };
  const day = new Intl.DateTimeFormat('sv-SE', tz).format(now);
  const mins = Number(new Intl.DateTimeFormat('en-GB', { ...tz, hour: '2-digit', hour12: false }).format(now)) % 24 * 60
    + Number(new Intl.DateTimeFormat('en-GB', { ...tz, minute: '2-digit' }).format(now));
  if (!(dayEnd > 0 && dayEnd <= 360) || mins >= dayEnd) return day;
  return L.addDays(day, -1);
}

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Höchstens 60 Anfragen pro Minute und Instanz (einfacher Schutz gegen Schleifen, kein Ersatz für das Geheimnis).
let fenster = { start: 0, n: 0 };
function zuViele() {
  const jetzt = Date.now();
  if (jetzt - fenster.start >= 60000) fenster = { start: jetzt, n: 0 };
  return ++fenster.n > 60;
}

Deno.serve(async (req) => {
  if (req.method !== 'GET') return fail(405, 'methode', 'Nur GET mit ?aktion=.');
  const { data: cfg } = await db.from('push_config').select('key,value').in('key', ['jarvis_secret', 'jarvis_secret_next']);
  const given = req.headers.get('x-jarvis-secret') ?? '';
  const geheimnisse = (cfg ?? []).map((c) => c.value).filter(Boolean) as string[];
  if (!geheimnisse.length) return fail(503, 'nicht_eingerichtet', 'Das Geheimnis ist nicht angelegt.');
  if (!geheimnisse.some((g) => same(given, g))) return fail(403, 'verboten', 'Geheimnis falsch.');
  if (zuViele()) return fail(429, 'zu_viele_anfragen', 'Höchstens 60 Anfragen pro Minute.');

  const url = new URL(req.url);
  const aktion = url.searchParams.get('aktion') ?? '';
  if (!L.gueltigeAktion(aktion)) return fail(400, 'ungueltig', `aktion: ${L.LESEN.join(', ')}.`);

  const { data: owner } = await db.from('settings').select('user_id').order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (!owner) return fail(404, 'kein_konto', 'Es gibt noch kein Konto.');
  const uid = owner.user_id;

  const { data: setRows } = await db.from('settings').select('key,data').eq('user_id', uid).in('key', ['settings', 'exams', 'training', 'srs']);
  const dat = (k: string) => L.wert((setRows ?? []).find((r) => r.key === k));
  const settings = dat('settings') ?? {};
  const today = appHeute(new Date(), Number(settings.dayEnd) || 0);

  // Verlauf der letzten 400 Tage (Serie), Grabsteine fallen weg
  const lade = async (tag: string) => {
    const von = L.addDays(tag, -400);
    const { data, error } = await db.from('day_log').select('day,data').eq('user_id', uid).gte('day', von).lte('day', tag);
    if (error) return null;
    const days: Record<string, any> = {};
    for (const r of data ?? []) if (r.data?.v) days[r.day] = r.data.v;
    return days;
  };
  const meta = async () => L.wert((await db.from('streak').select('data').eq('user_id', uid).maybeSingle()).data);
  const hausaufgaben = async () => ((await db.from('homework').select('data').eq('user_id', uid)).data ?? []).map(L.wert).filter(Boolean);

  let daten: unknown;
  if (aktion === 'heute' || aktion === 'ziele' || aktion === 'woche' || aktion === 'schlaf') {
    const days = await lade(today);
    if (!days) return fail(500, 'lesen_fehlgeschlagen', 'Die Daten ließen sich nicht lesen.');
    if (aktion === 'heute') daten = L.heute({ today, day: days[today], meta: await meta(), days, homework: await hausaufgaben() });
    else if (aktion === 'ziele') daten = L.ziele({ today, day: days[today], settings });
    else if (aktion === 'woche') daten = L.woche({ today, days, meta: await meta(), settings });
    else daten = L.schlaf({ today, days, settings });
  } else if (aktion === 'tagesbericht') {
    const tag = url.searchParams.get('tag') ?? today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tag) || tag > today) return fail(400, 'ungueltig', 'tag als JJJJ-MM-TT, nicht in der Zukunft.');
    const days = await lade(tag);
    if (!days) return fail(500, 'lesen_fehlgeschlagen', 'Die Daten ließen sich nicht lesen.');
    const b = L.tagesbericht({ tag, day: days[tag], days, meta: await meta(), homework: await hausaufgaben() });
    if (!b) return fail(404, 'noch_nicht_verfuegbar', 'Den Bericht gibt es erst nach dem Abendcheck dieses Tages.');
    daten = b;
  } else if (aktion === 'klausuren') daten = L.klausuren({ today, exams: dat('exams') ?? [] });
  else if (aktion === 'training') daten = L.training({ sessions: dat('training') ?? [] });
  else daten = L.karten({ today, srs: dat('srs') ?? {} });

  const out = L.antwort(daten);
  if (L.groesse(out) > L.MAX_BYTES) return fail(500, 'zu_gross', 'Die Antwort wäre zu groß.');
  return send(out);
});
