// jarvis-api v1, für JARVIS (lokaler Assistent). GET ?aktion=heute|tagesbericht|woche|ziele|klausuren|training|schlaf|karten|projekte|plan|analyse.
// POST {"v":1,"aktion":...} schreibt (siehe schreiben.js), optional "trocken": true (nur die Wirkung) und "schluessel" (gleicher
// Schlüssel innerhalb von 10 Minuten wird nicht doppelt ausgeführt). Protokoll ohne Inhalte: Tabelle jarvis_audit (Migration 0006).
// Header x-jarvis-secret: Wert aus public.push_config, Schlüssel 'jarvis_secret' (oder 'jarvis_secret_next' für die Umstellung).
// Antwort: { ok: true, v: 1, daten } oder { ok: false, v: 1, fehler: { code, hinweis } }. Nie Freitext des Nutzers, jede Antwort unter 2 KB.
// Es gibt nur einen Nutzer: die Funktion nimmt das Konto mit den zuletzt geänderten Einstellungen.
// Die alten Funktionen jarvis-heute, jarvis-schreiben und jarvis-tagesbericht bleiben unverändert.
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as L from './lesen.js';
import * as S from './schreiben.js';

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

// Wiederholungsschutz: zuerst im Speicher, mit Migration 0006 auch über Instanzen hinweg in jarvis_audit.
const gemerkt = new Map<string, { bis: number; antwort: unknown }>();
async function schonGetan(schluessel: string) {
  const m = gemerkt.get(schluessel);
  if (m && m.bis > Date.now()) return m.antwort;
  const seit = new Date(Date.now() - 600000).toISOString();
  const { data } = await db.from('jarvis_audit').select('antwort').eq('schluessel', schluessel).eq('ok', true).gte('created_at', seit).limit(1).maybeSingle();
  return data?.antwort ?? null;
}
// Protokoll ohne Inhalte. Fehlt die Tabelle, läuft alles weiter.
async function protokoll(aktion: string, ok: boolean, code: string | null, schluessel: string | null, antwort: unknown) {
  await db.from('jarvis_audit').insert({ aktion, ok, code, schluessel, antwort });
}

async function schreibe(uid: string, body: any, today: string) {
  const schluessel = typeof body.schluessel === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(body.schluessel) ? body.schluessel : null;
  if (body.schluessel !== undefined && !schluessel) return fail(400, 'ungueltig', 'schluessel: 8 bis 64 Zeichen A-Z a-z 0-9 _ -.');
  if (schluessel && !body.trocken) {
    const alt = await schonGetan(schluessel);
    if (alt) return send(alt);
  }
  const row = async (tabelle: string, spalte: string, wert: string) => {
    const { data, error } = await db.from(tabelle).select('data').eq('user_id', uid).eq(spalte, wert).maybeSingle();
    if (error) throw new Error('lesen');
    return L.wert(data);
  };
  // Uhrzeit wie in der App (nowMin): nach Mitternacht im alten App-Tag über 1440
  const now = new Date();
  const tz = { timeZone: 'Europe/Berlin' };
  const real = (Number(new Intl.DateTimeFormat('en-GB', { ...tz, hour: '2-digit', hour12: false }).format(now)) % 24) * 60
    + Number(new Intl.DateTimeFormat('en-GB', { ...tz, minute: '2-digit' }).format(now));
  const minutes = real + (today !== new Intl.DateTimeFormat('sv-SE', tz).format(now) ? 1440 : 0);

  let plan: any;
  try {
    const a = body.aktion;
    plan = S.plane(body, {
      today,
      minutes,
      newId: () => crypto.randomUUID().replace(/-/g, '').slice(0, 10),
      homework: a.startsWith('hausaufgabe_') ? await row('homework', 'id', String(body.id ?? '')) : null,
      day: ['wasser', 'schritte', 'abhaken', 'essen', 'gewohnheit'].includes(a) || a.startsWith('schlaf_') ? await row('day_log', 'day', today) : null,
      alltag: a === 'abhaken' ? await row('settings', 'key', 'alltag') : null,
      program: a === 'gewohnheit' ? await row('settings', 'key', 'program') : null,
      vortag: a === 'schlaf_ende' ? await row('day_log', 'day', L.addDays(today, -1)) : null,
      training: a === 'training_eintragen' ? await row('settings', 'key', 'training') : null,
      projects: a === 'meilenstein_erledigt' ? await row('settings', 'key', 'projects') : null,
    });
  } catch {
    return fail(500, 'lesen_fehlgeschlagen', 'Die Daten ließen sich nicht lesen.');
  }
  if (plan.fehler) {
    if (!body.trocken) await protokoll(body.aktion, false, plan.fehler.code, schluessel, null);
    return fail(plan.fehler.status, plan.fehler.code, plan.fehler.hinweis);
  }
  if (body.trocken) return send(L.antwort({ trocken: true, wirkung: plan.wirkung }));

  const { tabelle, schluessel: id, wert } = plan.speichern;
  const spalte = tabelle === 'day_log' ? 'day' : tabelle === 'homework' ? 'id' : 'key';
  const { error } = await db.from(tabelle).upsert({ user_id: uid, [spalte]: id, data: { v: wert }, updated_at: now.toISOString() }, { onConflict: `user_id,${spalte}` });
  if (error) {
    await protokoll(body.aktion, false, 'speichern_fehlgeschlagen', schluessel, null);
    return fail(500, 'speichern_fehlgeschlagen', 'Das Speichern hat nicht geklappt.');
  }
  const antwort = L.antwort({ ...plan.daten, wirkung: plan.wirkung });
  if (schluessel) gemerkt.set(schluessel, { bis: Date.now() + 600000, antwort });
  // Gespeichert wird nur die Antwort ohne die Klartext-Wirkung
  await protokoll(body.aktion, true, null, schluessel, L.antwort(plan.daten));
  return send(antwort);
}

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'POST') return fail(405, 'methode', 'GET liest, POST schreibt.');
  const { data: cfg } = await db.from('push_config').select('key,value').in('key', ['jarvis_secret', 'jarvis_secret_next']);
  const given = req.headers.get('x-jarvis-secret') ?? '';
  const geheimnisse = (cfg ?? []).map((c) => c.value).filter(Boolean) as string[];
  if (!geheimnisse.length) return fail(503, 'nicht_eingerichtet', 'Das Geheimnis ist nicht angelegt.');
  if (!geheimnisse.some((g) => same(given, g))) return fail(403, 'verboten', 'Geheimnis falsch.');
  if (zuViele()) return fail(429, 'zu_viele_anfragen', 'Höchstens 60 Anfragen pro Minute.');

  const url = new URL(req.url);
  const aktion = url.searchParams.get('aktion') ?? '';
  let body: any = null;
  if (req.method === 'POST') {
    try {
      body = await req.json();
    } catch {
      return fail(400, 'kein_json', 'Der Körper ist kein JSON.');
    }
    if (body?.v !== L.VERSION) return fail(400, 'ungueltig', 'v: 1 fehlt.');
    if (!S.SCHREIBEN.includes(body.aktion)) return fail(400, 'ungueltig', `aktion: ${S.SCHREIBEN.join(', ')}.`);
  } else if (!L.gueltigeAktion(aktion)) return fail(400, 'ungueltig', `aktion: ${L.LESEN.join(', ')}.`);

  const { data: owner } = await db.from('settings').select('user_id').order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (!owner) return fail(404, 'kein_konto', 'Es gibt noch kein Konto.');
  const uid = owner.user_id;

  const { data: setRows } = await db.from('settings').select('key,data').eq('user_id', uid).in('key', ['settings', 'exams', 'training', 'srs', 'projects', 'timetable']);
  const dat = (k: string) => L.wert((setRows ?? []).find((r) => r.key === k));
  const settings = dat('settings') ?? {};
  const today = appHeute(new Date(), Number(settings.dayEnd) || 0);
  if (body) return schreibe(uid, body, today);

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
  if (aktion === 'heute' || aktion === 'ziele' || aktion === 'woche' || aktion === 'schlaf' || aktion === 'analyse') {
    const days = await lade(today);
    if (!days) return fail(500, 'lesen_fehlgeschlagen', 'Die Daten ließen sich nicht lesen.');
    if (aktion === 'heute') daten = L.heute({ today, day: days[today], meta: await meta(), days, homework: await hausaufgaben() });
    else if (aktion === 'ziele') daten = L.ziele({ today, day: days[today], settings });
    else if (aktion === 'analyse') daten = L.analyse({ today, days, meta: await meta(), settings });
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
  else if (aktion === 'projekte') daten = L.projekte({ today, projects: dat('projects') ?? [] });
  else if (aktion === 'plan') {
    const days = await lade(today);
    if (!days) return fail(500, 'lesen_fehlgeschlagen', 'Die Daten ließen sich nicht lesen.');
    const jetzt = new Date();
    const tz = { timeZone: 'Europe/Berlin' };
    const real = (Number(new Intl.DateTimeFormat('en-GB', { ...tz, hour: '2-digit', hour12: false }).format(jetzt)) % 24) * 60
      + Number(new Intl.DateTimeFormat('en-GB', { ...tz, minute: '2-digit' }).format(jetzt));
    const minuten = real + (today !== new Intl.DateTimeFormat('sv-SE', tz).format(jetzt) ? 1440 : 0);
    const { data: lernRows } = await db.from('topics').select('key,data').eq('user_id', uid).in('key', ['learn', 'topics']);
    const lern = (k: string) => L.wert((lernRows ?? []).find((r) => r.key === k));
    const { data: paketRows } = await db.from('packs').select('data').eq('user_id', uid);
    const { data: buchRow } = await db.from('books').select('data').eq('user_id', uid).maybeSingle();
    daten = L.plan({
      today, minuten, day: days[today], settings, timetable: dat('timetable'), meta: await meta(), homework: await hausaufgaben(),
      learn: lern('learn'), eigeneThemen: lern('topics'), eigenePakete: (paketRows ?? []).map(L.wert).filter(Boolean), books: L.wert(buchRow),
    });
  } else if (aktion === 'training') daten = L.training({ sessions: dat('training') ?? [] });
  else daten = L.karten({ today, srs: dat('srs') ?? {} });

  const out = L.antwort(daten);
  if (L.groesse(out) > L.MAX_BYTES) return fail(500, 'zu_gross', 'Die Antwort wäre zu groß.');
  return send(out);
});
