// jarvis-api v1, schreibende Aktionen: reine Funktionen. Sie prüfen die Eingabe und beschreiben, was sich ändert;
// index.ts liest den alten Stand, ruft plane() und speichert. So lässt sich alles ohne Datenbank testen und der Trockenlauf
// ist derselbe Weg wie das echte Schreiben. Alle Aktionen lassen sich in der App wieder rückgängig machen.
export const SCHREIBEN = ['hausaufgabe', 'hausaufgabe_erledigt', 'hausaufgabe_loeschen', 'wasser', 'training_eintragen', 'schlaf_start', 'schlaf_ende', 'meilenstein_erledigt', 'schritte', 'schlaf_dauer', 'abhaken', 'essen', 'gewohnheit'];

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const err = (status, code, hinweis) => ({ fehler: { status, code, hinweis } });
const uhr = (min) => `${String(Math.floor((min % 1440) / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;

/** Wie src/engine/werkstatt.js parseTrainingText; tests/jarvis_api.test.js prüft, dass beide gleich rechnen. */
export function parseTraining(input) {
  const exercises = [];
  const errors = [];
  for (const raw of String(input || '').split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    const first = line.search(/\d/);
    const name = (first > 0 ? line.slice(0, first) : '').trim().replace(/[:\-–]+$/, '').trim();
    const sets = [];
    const re = /(\d+(?:[.,]\d+)?)\s*(?:kg)?\s*[x×*]\s*(\d{1,3})/gi;
    let m;
    while ((m = re.exec(line.slice(Math.max(0, first))))) sets.push({ kg: Number(m[1].replace(',', '.')), reps: Number(m[2]) });
    if (!name || !sets.length || sets.some((s) => s.kg > 600 || s.reps < 1)) errors.push(line);
    else exercises.push({ name: name.slice(0, 40), sets: sets.slice(0, 12) });
  }
  return { exercises: exercises.slice(0, 20), errors };
}

/**
 * body: Anfrage. ctx: { today, minutes (Uhrzeit im App-Tag), newId(), homework (Wert der Zeile mit body.id),
 * day (Tageslog heute), vortag (Tageslog gestern), training, projects }.
 * Ergebnis: { fehler } oder { speichern: { tabelle, schluessel, wert }, wirkung, daten }.
 */
export function plane(body, ctx) {
  const a = body?.aktion;
  if (!SCHREIBEN.includes(a)) return err(400, 'ungueltig', `aktion: ${SCHREIBEN.join(', ')}.`);

  if (a === 'hausaufgabe') {
    const fach = text(body.fach, 60);
    const titel = text(body.titel, 120) || 'Hausaufgabe';
    const faellig = text(body.faellig, 10);
    const minuten = Math.round(Math.min(600, Math.max(5, Number(body.minuten) || 60)));
    if (!fach) return err(400, 'ungueltig', 'fach fehlt.');
    if (faellig && !isDate(faellig)) return err(400, 'ungueltig', 'faellig als JJJJ-MM-TT.');
    const id = ctx.newId();
    const wert = { id, subject: fach, title: titel, due: faellig, effort: minuten, remaining: minuten, done: false, created: ctx.today };
    return { speichern: { tabelle: 'homework', schluessel: id, wert }, wirkung: `Hausaufgabe anlegen: ${fach}, ${minuten} Min.`, daten: { id } };
  }

  if (a === 'hausaufgabe_erledigt' || a === 'hausaufgabe_loeschen') {
    const id = text(body.id, 64);
    if (!/^[A-Za-z0-9_-]+$/.test(id)) return err(400, 'ungueltig', 'id fehlt oder ungültig.');
    const old = ctx.homework;
    if (!old) return err(404, 'nicht_gefunden', 'Diese Hausaufgabe gibt es nicht.');
    const weg = a === 'hausaufgabe_loeschen';
    return {
      speichern: { tabelle: 'homework', schluessel: id, wert: weg ? null : { ...old, done: true, remaining: 0 } },
      wirkung: `${weg ? 'Löschen' : 'Abhaken'}: ${text(old.subject, 30)} ${text(old.title, 40)}`.trim(),
      daten: { id },
    };
  }

  if (a === 'wasser') {
    const ml = Math.round(Number(body.ml));
    if (!Number.isFinite(ml) || ml < 1 || ml > 2000) return err(400, 'ungueltig', 'ml von 1 bis 2000.');
    const day = { ...(ctx.day || {}) };
    day.water = (Number(day.water) || 0) + ml;
    day.waterLog = [...(Array.isArray(day.waterLog) ? day.waterLog : []), { t: ctx.minutes, ml }];
    return { speichern: { tabelle: 'day_log', schluessel: ctx.today, wert: day }, wirkung: `${ml} ml Wasser, dann ${day.water} ml.`, daten: { wasser_ml: day.water } };
  }

  if (a === 'training_eintragen') {
    const datum = text(body.datum, 10) || ctx.today;
    if (!isDate(datum) || datum > ctx.today) return err(400, 'ungueltig', 'datum als JJJJ-MM-TT, nicht in der Zukunft.');
    const { exercises } = parseTraining(text(body.text, 1000));
    if (!exercises.length) return err(400, 'ungueltig', 'text: eine Übung je Zeile, z. B. Bankdrücken 60x8 60x8.');
    const id = ctx.newId();
    const saetze = exercises.reduce((n, e) => n + e.sets.length, 0);
    return {
      speichern: { tabelle: 'settings', schluessel: 'training', wert: [...(ctx.training || []), { id, date: datum, exercises }].slice(-200) },
      wirkung: `Training am ${datum}: ${exercises.length} Übungen, ${saetze} Sätze.`,
      daten: { id, uebungen: exercises.length, saetze },
    };
  }

  if (a === 'schlaf_start') {
    if (typeof ctx.day?.sleep?.bed === 'number') return err(409, 'konflikt', 'Die Einschlafzeit ist heute schon eingetragen.');
    return {
      speichern: { tabelle: 'day_log', schluessel: ctx.today, wert: { ...(ctx.day || {}), sleep: { bed: ctx.minutes } } },
      wirkung: `Einschlafzeit ${uhr(ctx.minutes)} eintragen.`,
      daten: { einschlafen_min: ctx.minutes },
    };
  }

  if (a === 'schlaf_ende') {
    if (typeof ctx.vortag?.sleep?.bed !== 'number') return err(409, 'konflikt', 'Gestern Abend wurde keine Einschlafzeit eingetragen.');
    if (typeof ctx.day?.wake === 'number') return err(409, 'konflikt', 'Die Aufstehzeit ist heute schon eingetragen.');
    const dauer = ctx.minutes + 1440 - ctx.vortag.sleep.bed;
    if (dauer < 120 || dauer > 960) return err(409, 'konflikt', 'Die Schlafdauer wäre unplausibel.');
    return {
      speichern: { tabelle: 'day_log', schluessel: ctx.today, wert: { ...(ctx.day || {}), wake: ctx.minutes } },
      wirkung: `Aufgestanden um ${uhr(ctx.minutes)}, ${Math.floor(dauer / 60)} Std ${dauer % 60} Min Schlaf.`,
      daten: { aufstehen_min: ctx.minutes, dauer_min: dauer },
    };
  }

  const tag = (wert, wirkung, daten) => ({ speichern: { tabelle: 'day_log', schluessel: ctx.today, wert: { ...(ctx.day || {}), ...wert } }, wirkung, daten });
  const zahl = (v, min, max) => (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Math.round(Number(v)) : null);

  if (a === 'schritte') {
    const n = zahl(body.schritte, 0, 100000);
    if (n === null) return err(400, 'ungueltig', 'schritte von 0 bis 100000.');
    return tag({ steps: n }, `Schritte heute: ${n}.`, { schritte: n });
  }

  if (a === 'schlaf_dauer') {
    const m = zahl(body.minuten, 180, 720);
    if (m === null) return err(400, 'ungueltig', 'minuten von 180 bis 720.');
    const dauer = Math.round(m / 15) * 15;
    return tag({ sleepMin: dauer }, `Schlaf letzte Nacht: ${Math.floor(dauer / 60)} Std ${dauer % 60} Min.`, { dauer_min: dauer });
  }

  // Schlüssel wie in src/engine/alltag.js (listKey, suppKey); tests/jarvis_api.test.js prüft das
  if (a === 'abhaken') {
    const was = text(body.was, 60).toLowerCase();
    if (!was) return err(400, 'ungueltig', 'was fehlt.');
    const supps = (ctx.alltag?.supps || []).map((n) => ({ name: n, key: `s:${n}` }));
    const punkte = [...supps, ...(ctx.alltag?.lists || []).flatMap((l) => (l.items || []).map((n) => ({ name: n, key: `l:${l.id}:${n}` })))];
    let treffer = was === 'supplements' ? supps : punkte.filter((x) => x.name.toLowerCase() === was);
    if (!treffer.length) treffer = punkte.filter((x) => x.name.toLowerCase().includes(was));
    if (!treffer.length) return err(404, 'nicht_gefunden', 'Kein Punkt mit diesem Namen.');
    if (treffer.length > 1 && was !== 'supplements') return err(409, 'konflikt', 'Mehrere Punkte passen, bitte genauer.');
    const checks = { ...ctx.day?.checks };
    for (const t of treffer) checks[t.key] = true;
    return tag({ checks }, `Abhaken: ${treffer.map((t) => t.name).join(', ').slice(0, 120)}.`, { abgehakt: treffer.length });
  }

  if (a === 'essen') {
    const mahlzeit = text(body.mahlzeit, 10);
    const was = text(body.text, 80);
    if (!['frueh', 'mittag', 'abend', 'snack'].includes(mahlzeit)) return err(400, 'ungueltig', 'mahlzeit: frueh, mittag, abend oder snack.');
    if (!was) return err(400, 'ungueltig', 'text fehlt.');
    return tag({ food: { ...ctx.day?.food, [mahlzeit]: was } }, `Essen eintragen: ${mahlzeit}.`, { mahlzeit });
  }

  if (a === 'gewohnheit') {
    const name = text(body.name, 60).toLowerCase();
    const minuten = zahl(body.minuten, 1, 600);
    if (!name || minuten === null) return err(400, 'ungueltig', 'name und minuten (1 bis 600).');
    const passend = (ctx.program?.habits || []).filter((h) => String(h.name).toLowerCase().includes(name));
    if (!passend.length) return err(404, 'nicht_gefunden', 'Keine Gewohnheit mit diesem Namen.');
    if (passend.length > 1) return err(409, 'konflikt', 'Mehrere Gewohnheiten passen, bitte genauer.');
    const h = passend[0];
    const summe = Math.min(600, (ctx.day?.program?.min?.[h.id] || 0) + minuten);
    return tag({ program: { ...ctx.day?.program, min: { ...ctx.day?.program?.min, [h.id]: summe } } }, `${text(h.name, 40)}: plus ${minuten} Min.`, { minuten: summe });
  }

  // meilenstein_erledigt: projekt = Id oder Titel, meilenstein = Id (sonst der nächste offene)
  const gesucht = text(body.projekt, 80).toLowerCase();
  if (!gesucht) return err(400, 'ungueltig', 'projekt fehlt.');
  const projekte = Array.isArray(ctx.projects) ? ctx.projects.filter((p) => p && typeof p === 'object') : [];
  const treffer = projekte.filter((p) => String(p.id).toLowerCase() === gesucht || String(p.title).toLowerCase().includes(gesucht));
  if (!treffer.length) return err(404, 'nicht_gefunden', 'Kein Projekt mit diesem Namen.');
  if (treffer.length > 1) return err(409, 'konflikt', 'Mehrere Projekte passen, bitte genauer.');
  const p = treffer[0];
  const mid = text(body.meilenstein, 20);
  const liste = Array.isArray(p.milestones) ? p.milestones.filter((m) => m && typeof m === 'object') : [];
  const ms = mid ? liste.find((m) => m.id === mid) : liste.find((m) => !m.done);
  if (!ms) return err(404, 'nicht_gefunden', 'Kein offener Meilenstein.');
  if (ms.done) return err(409, 'konflikt', 'Der Meilenstein ist schon erledigt.');
  const neu = projekte.map((x) => (x.id === p.id ? { ...x, milestones: x.milestones.map((m) => (m && m.id === ms.id ? { ...m, done: true } : m)) } : x));
  return { speichern: { tabelle: 'settings', schluessel: 'projects', wert: neu }, wirkung: `Abhaken: ${text(p.title, 40)}, ${text(ms.title, 40)}.`, daten: { projekt: text(p.id, 20), meilenstein: ms.id } };
}
