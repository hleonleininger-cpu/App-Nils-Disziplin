# Nachtplan Disziplin-App (Stand 23.12.2026, 23:30, geführt von der JARVIS-Zentrale)

Fragen an die Zentrale bzw. Master stehen im Nachtbericht unter "Fragen"; Antworten landen hier.

## Regeln von Master
Bestehendes Projekt weiterentwickeln, kein Neustart. Kostenlos, keine bezahlte KI-API als Voraussetzung (Cloud-KI höchstens optional). Vanilla JS + Vite, Supabase Free, Vercel Free, Ollama lokal. App bleibt eigenständig, keine zweite Datenhaltung. Qualität, Sicherheit, Stabilität zuerst.

## Stand
M1 fertig (außer Diff aller deployten Functions). M2 bis M4 Serverseite fertig: `jarvis-api` v1 live (8 Lese-, 8 Schreibaktionen, `trocken`, `schluessel`), Migration 0006 ausgeführt. Mit echtem Geheimnis noch nicht getestet (macht die PC-Sitzung).

## Stand 23.12. abends
`main` steht auf 1aed103. Die Nacht-Zweige vom 21. und 22.12. und `claude/planer` sind darin enthalten, neue Arbeit beginnt also auf `main`. Die Pakete A, B, C und E vom 22.12. sind erledigt (Belege: `tests/shared_abgleich.test.js`, `tests/jarvis_api.test.js`, `tests/fokus.test.js`, `tests/zeitumstellung.test.js`, `tests/sync.test.js`), nicht noch einmal bauen.

Der Lauf am 23.12. um 22:33 hat nichts gebaut: Der Routine fehlt der Schreibzugriff auf dieses Repo (Klonen geht, Test-Push 403). Den Zugriff muss Master freigeben.

## Sperre ab 23.12. mittags: Aussehen und „Heute“
Master plant am Mac den Umbau (Planer mit Kacheln zum Anfassen, Zweig `claude/planer`, Entwurf `docs/superpowers/specs/2026-12-23-planer-design.md`). Bis dieser Eintrag weg ist, arbeitet die Nacht **nicht** an Aussehen, Kacheln, Navigation oder der Heute-Seite (`src/styles.css`, `src/ui/`) und fasst `claude/planer` nicht an. Erlaubt: Nachschub F, G und H (Functions, reine Logik, Tests). `claude/planer` ist inzwischen in `main`; ob die Sperre damit endet, entscheidet Master.

## Nachschub (mehrere Pakete je Nacht, mit Tests und Build)
F. Tests für das, was am 23.12. tagsüber dazukam, soweit es reine Logik ist: NRW-Ferien und bewegliche Feiertage (auch über den Jahreswechsel), Urlaub pausiert die Serie, Jahresprogramm 2027 mit drei Stufen, Verschieben und Nachholen in der Woche. Zuerst nachsehen, was schon getestet ist, nur Lücken füllen, gefundene Fehler beheben.
G. `jarvis-api`: die neuen Eingaben (Schritte, Schlafdauer, Haken, Essen, Gewohnheits-Minuten) in den Fuzz-Test aufnehmen, Trockenlauf und Schlüssel je Aktion prüfen, Vertrag und README nachführen. Vertrag v1 nicht brechen.
H. `ZIEL-100.md` um die Funktionen vom 23.12. ergänzen, ehrlich mit Status und Beleg, danach `npm run ziel`. Die Zahl darf dabei sinken.
L6 (Lernpakete erst bei Bedarf laden) nur vorbereiten und die Kosten beschreiben: Der Umbau berührt die Heute-Seite und fällt unter die Sperre.

## Alte Reihenfolge (1 bis 3 und 5 erledigt, 4 bis auf die Formulierung durch Ollama im JARVIS-Repo)
1. Lese-Aktion `projekte` in `jarvis-api` ergänzen (`meilenstein_erledigt` braucht den Projekt-Titel). Vertrag v1 nicht brechen.
2. Güte und Dauer aus "Schon erledigt" auswerten (z. B. Wochenreview).
3. M5 Planung per JARVIS: `src/engine/plan.js` als geteiltes Modul, Abgleichtest gegen die App, Lese-Aktion mit Plan-Vorschlag.
4. M6 Lokale Analyse: App/Function rechnet die Zahlen, Ollama formuliert nur.
5. M8 Aufräumen: Bundle teilen (686 kB).
M7 (iPhone-PWA, Push, zwei Geräte) braucht echte Geräte, nur vorbereiten.

## Fallen
- Immer zuerst `git fetch`; Stand ist GitHub main.
- Tests: `npx vitest run`, `npm run build`, `npm run e2e` (playwright + chromium, dauert). E2E prüft horizontales Scrollen bei 375/320 px. Die QuotaExceededError-Meldung im Testlauf ist gewollt. ESLint hat keine Konfiguration.
- Kein Deno: Function-Code nur per esbuild-Syntaxcheck; reine Logik in eigene .js-Dateien mit vitest.
- Daten als data={v: wert}; Löschen = Grabstein {v:null}. exams, training, projects, srs liegen in Tabelle settings.
- App-Tag endet zum dayEnd-Setting (Europe/Berlin), Zeiten nach Mitternacht > 1440.
- jarvis-heute, -schreiben, -tagesbericht unverändert lassen. Functions nehmen ein einziges Konto an.
- Merge auf main kann Vercel automatisch veröffentlichen.

## Nur mit Masters eigenem Ja
Push oder Merge auf main, Deployment, Migration, neue Abhängigkeiten, Kosten (API-Schlüssel), Registrierung abschalten, Sparring auf lokale KI umbauen oder Anthropic als Schalter behalten.
