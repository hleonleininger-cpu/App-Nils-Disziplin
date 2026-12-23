# Nachtplan Disziplin-App (Stand 22.12.2026, geführt von der JARVIS-Zentrale)

Fragen an die Zentrale bzw. Master stehen im Nachtbericht unter "Fragen"; Antworten landen hier.

## Regeln von Master
Bestehendes Projekt weiterentwickeln, kein Neustart. Kostenlos, keine bezahlte KI-API als Voraussetzung (Cloud-KI höchstens optional). Vanilla JS + Vite, Supabase Free, Vercel Free, Ollama lokal. App bleibt eigenständig, keine zweite Datenhaltung. Qualität, Sicherheit, Stabilität zuerst.

## Stand
M1 fertig (außer Diff aller deployten Functions). M2 bis M4 Serverseite fertig: `jarvis-api` v1 live (8 Lese-, 8 Schreibaktionen, `trocken`, `schluessel`), Migration 0006 ausgeführt. Mit echtem Geheimnis noch nicht getestet (macht die PC-Sitzung).

## Stand 22.12. abends
Pakete 1 bis 5 unten sind erledigt (Zweig `claude/nacht-2026-12-22`, 399 Tests, nicht gemergt, nicht deployt).

## Sperre ab 23.12. mittags: Aussehen und „Heute“
Master plant am Mac den Umbau (Planer mit Kacheln zum Anfassen, Zweig `claude/planer`, Entwurf `docs/superpowers/specs/2026-12-23-planer-design.md`). Bis dieser Eintrag weg ist, arbeitet die Nacht **nicht** an Aussehen, Kacheln, Navigation oder der Heute-Seite (`src/styles.css`, `src/ui/`) und fasst `claude/planer` nicht an. Erlaubt: Nachschub A, B, E (Functions, reine Logik, Tests).

## Nachschub (mehrere Pakete je Nacht, mit Tests und Build)
A. Deploy-Sicherheit: `lesen.js` importiert aus `../../../src/`. Eine Lösung bauen, die ohne Zweifel mit `supabase functions deploy` funktioniert (z. B. erzeugte Kopie unter `supabase/functions/_shared/` mit Abgleichtest gegen `src`).
B. M5 Rest: in der Aktion `plan` Lernthema und Buch liefern (Logik von `topicFor`/`currentBook` rein machen, ohne Freitext aus Nutzereingaben) und einen Vorschlag für freie Lücken.
C. Dialoge: Tab-Fokus bleibt im Dialog, mit E2E-Prüfung.
D. Lernpakete wirklich erst bei Bedarf laden (nur wenn Offline-Betrieb und E2E grün bleiben).
E. Testlücken: Sync-Konflikte, Tageswechsel nach Mitternacht, Zeitumstellung 28.03.2027.

## Alte Reihenfolge
1. Lese-Aktion `projekte` in `jarvis-api` ergänzen (`meilenstein_erledigt` braucht den Projekt-Titel). Vertrag v1 nicht brechen.
2. Güte und Dauer aus "Schon erledigt" auswerten (z. B. Wochenreview).
3. M5 Planung per JARVIS: `src/engine/plan.js` als geteiltes Modul, Abgleichtest gegen die App, Lese-Aktion mit Plan-Vorschlag.
4. M6 Lokale Analyse: App/Function rechnet die Zahlen, Ollama formuliert nur.
5. M8 Aufräumen: Bundle teilen (686 kB).
M7 (iPhone-PWA, Push, zwei Geräte) braucht echte Geräte, nur vorbereiten.

## Fallen
- Immer zuerst `git fetch`; Stand ist GitHub main.
- Tests: `npx vitest run` (385), `npm run build`, `npm run e2e` (playwright + chromium, dauert). E2E prüft horizontales Scrollen bei 375/320 px. Die QuotaExceededError-Meldung im Testlauf ist gewollt. ESLint hat keine Konfiguration.
- Kein Deno: Function-Code nur per esbuild-Syntaxcheck; reine Logik in eigene .js-Dateien mit vitest.
- Daten als data={v: wert}; Löschen = Grabstein {v:null}. exams, training, projects, srs liegen in Tabelle settings.
- App-Tag endet zum dayEnd-Setting (Europe/Berlin), Zeiten nach Mitternacht > 1440.
- jarvis-heute, -schreiben, -tagesbericht unverändert lassen. Functions nehmen ein einziges Konto an.
- Merge auf main kann Vercel automatisch veröffentlichen.

## Nur mit Masters eigenem Ja
Push oder Merge auf main, Deployment, Migration, neue Abhängigkeiten, Kosten (API-Schlüssel), Registrierung abschalten, Sparring auf lokale KI umbauen oder Anthropic als Schalter behalten.
