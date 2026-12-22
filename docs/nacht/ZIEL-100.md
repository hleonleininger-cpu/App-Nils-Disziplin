# Ziel 100 %: was zur fertigen App gehört

Stand und Zahl stehen unten und werden von `npm run ziel` aus dieser Tabelle gerechnet (`tests/ziel.test.js` prüft, dass die Zahl stimmt). Es wird nichts gestrichen, damit die Zahl besser aussieht: Ein Punkt, der nicht lösbar ist, bleibt offen oder wartet auf Masters Ja.

Status:
- **fertig**: gebaut und durch einen Test belegt (Unit-Test oder Browser-Lauf, Beleg in der Spalte).
- **offen**: kann ohne Master und ohne Gerät gebaut oder geprüft werden, ist es aber noch nicht.
- **Ja**: braucht Masters Ja (Deploy, Migration, Kosten, Repo-Entscheidung, Änderung außerhalb dieses Repos).
- **Gerät**: braucht ein echtes iPhone, ein zweites Gerät oder das echte Konto. Nicht in der Cloud prüfbar.

## Punkte

| ID | Punkt | Status | Beleg oder was fehlt |
|---|---|---|---|
| K1 | Tagesplan aus Stundenplan A/B mit festen und flexiblen Blöcken | fertig | `tests/plan.test.js`, E2E |
| K2 | „Das ist jetzt dran“ und Heute-Ansicht | fertig | E2E |
| K3 | Ausfall und Freistunden werden zu Lernfenstern, Sportvorschlag | fertig | `tests/plan.test.js`, E2E |
| K4 | Tagesende nach Mitternacht (Einstellung „Der Tag endet um“) | fertig | `tests/tagesende.test.js`, E2E |
| K5 | Zeitumstellung 28.03.2027 / 31.10.2027, Monats- und Jahreswechsel | fertig | `tests/zeitumstellung.test.js` (neu 22.12., zwei Fehler gefunden und behoben) |
| K6 | Verschlafen und Aufstehzeit | fertig | E2E |
| K7 | Eigene Punkte, Routinen, Nachhol-Liste | fertig | `tests/routinen.test.js`, E2E |
| K8 | Hausaufgaben im Tagesplan | fertig | `tests/actions.test.js`, E2E |
| K9 | Bock-Frage und Freizeit-Modell | fertig | E2E |
| K10 | Gestern nachtragen | fertig | `tests/gestern.test.js`, E2E |
| D1 | Streak, Punkte, Stufen, Wochenherausforderung | fertig | `tests/discipline.test.js`, `tests/actions.test.js` |
| D2 | Verpasster Tag, Entschuldigung, Wiedereinstieg | fertig | `tests/gestern.test.js`, E2E |
| D3 | Abendcheck mit Prüfung der Begründung | fertig | `tests/checklist.test.js`, E2E |
| D4 | 120 Tage Zufallslauf ohne Absturz und ohne unsinnigen Plan | fertig | `tests/fuzz.test.js` |
| L1 | Themenwahl und Aufbau der Lernsitzung | fertig | `tests/learning.test.js`, E2E |
| L2 | 16 Lernpakete mit Quellen, Format geprüft | fertig | `tests/packs.test.js` |
| L3 | Import eigener Pakete (JSON, Markdown), klare Fehlermeldungen | fertig | `tests/packs.test.js`, E2E |
| L4 | Karteikarten mit fünf Fächern | fertig | `tests/werkstatt.test.js`, E2E |
| L5 | Mündliche Abfrage per Spracherkennung im Homescreen-App | Gerät | Spracherkennung des Browsers, laut README dort unzuverlässig |
| L6 | Lernpakete erst bei Bedarf laden (weniger beim ersten Start) | offen | Offline ist inzwischen durch den Vorab-Zwischenspeicher möglich. Aber `getPacks()` ist synchron und wird schon auf Heute für den Themenvorschlag gebraucht; echtes Nachladen hieße async-Umbau an vielen Stellen. Startzeit gemessen: ca. 430 ms (4-fach gedrosselt), Gewinn klein. Nicht gebaut, bleibt offen |
| L7 | Inhaltliche Tiefe der Pakete über die Einstiegslektionen hinaus | Ja | Inhalte bestimmt Master (Auftrag für weitere Pakete) |
| W1 | Klausuren mit Lernplan rückwärts | fertig | `tests/werkstatt.test.js`, E2E |
| W2 | Projekte mit Meilensteinen | fertig | `tests/werkstatt.test.js` |
| W3 | Trainingslog mit Vorschlag | fertig | `tests/werkstatt.test.js`, E2E |
| W4 | Schlaf und Schlafschuld, auch über die Zeitumstellung | fertig | `tests/werkstatt.test.js`, `tests/zeitumstellung.test.js`, E2E |
| W5 | Skill-Baum | fertig | `tests/werkstatt.test.js` |
| W6 | Review mit Vorwoche, Stimmungsvergleich, „Schon erledigt“ | fertig | `tests/werkstatt.test.js` |
| W7 | Zinseszins-Labor | fertig | E2E |
| W8 | Sprachbefehle (Erkennung der Befehle) | fertig | `tests/werkstatt.test.js`, E2E |
| W9 | Sparringspartner (Server-Funktion mit KI) | Ja | braucht API-Schlüssel (Kosten) oder den Umbau auf lokale KI, beides Masters Entscheidung |
| W10 | Alle Werkstatt-Seiten öffnen ohne Fehler | fertig | E2E (alle elf Seiten, 0 Konsolenfehler) |
| S1 | Lokal-Modus, Speichern, Meldung bei vollem Speicher | fertig | `tests/store.test.js` |
| S2 | Sicherung, Export, Import, automatische Sicherungen | fertig | `tests/sicherung.test.js`, E2E |
| S3 | Sync zwischen zwei Geräten, Konflikte, falsche Uhr (simulierte Datenbank) | fertig | `tests/sync.test.js` (17 + 6 neue Konfliktfälle) |
| S4 | Alte Daten werden beim Update migriert | fertig | `tests/migration.test.js` |
| S5 | Sync, Login und Registrierung mit dem echten Konto | Gerät | nie gegen die echte Datenbank gelaufen (README, Bekannte Lücken) |
| S6 | Live-Abgleich (Migration 0005 einspielen) | Ja | Migration ausführen ist Masters Ja |
| S7 | Registrierung in Supabase abschalten | Ja | Einstellung in Masters Projekt |
| N1 | Erinnerungen in der App mit Ein-Tipp-Antwort und härterer Nachfrage | fertig | `tests/erinnerungen.test.js`, E2E |
| N2 | Erinnerungszeit für den Server am Tag der Zeitumstellung | fertig | `tests/zeitumstellung.test.js` (neu, Fehler behoben) |
| N3 | Push bei geschlossener App auf dem iPhone | Gerät | `docs/nacht/M7-geraetetest.md` B |
| N4 | Server-Zeitplan und Zustellung auf die Minute | Gerät | iOS entscheidet über die Zustellung, nur am Gerät prüfbar |
| P1 | Layout bei 375 und 320 px ohne seitliches Scrollen | fertig | E2E |
| P2 | Offline-Start der installierten App, schon nach dem ersten Besuch | fertig | E2E (frischer Kontext, ein Besuch, dann offline neu laden). Der Test fand eine Lücke: vorher ging es erst nach dem zweiten Besuch, jetzt füllt der Build den Zwischenspeicher vorab |
| P3 | Layout auf dem iPad (ab 744 px): Seitenleiste, kein Überlappen | fertig | E2E bei 820 und 1024 px (im Browser-Emulator, nicht auf einem iPad) |
| P4 | Installation auf dem iPhone-Homescreen | Gerät | `docs/nacht/M7-geraetetest.md` A |
| P5 | Fokus-Kurzbefehl und Kurzbefehl-Adressen auf dem iPhone | Gerät | `docs/nacht/M7-geraetetest.md` D |
| P6 | Kurzbefehl-Adressen (Prüfung und Wirkung) | fertig | `tests/aktion_raster.test.js`, E2E |
| P7 | Dialoge: aria-modal, Escape, Fokus, Tab-Falle | fertig | `tests/fokus.test.js`, E2E |
| P8 | Echter Screenreader (VoiceOver) | Gerät | nicht in der Cloud prüfbar |
| P9 | Tastaturbedienung und Beschriftung der Formulare | fertig | E2E: alle 24 Seiten und zwei Dialoge ohne Feld ohne Namen, alle Bedienflächen per Tab erreichbar, Enter und Leertaste lösen aus (`src/ui/tastatur.js`). Mit VoiceOver nicht geprüft (P8) |
| P11 | Farbkontrast (WCAG AA) in hellem und dunklem Design | fertig | `tests/kontrast.test.js` (fand: weiße Schrift auf dem hellen Akzent nur 3,6:1, Akzent abgedunkelt) |
| P10 | Startgeschwindigkeit gemessen und im Test begrenzt | fertig | E2E: frischer Kontext, Prozessor 4-fach gedrosselt, Median von 3 Läufen bis zur ersten Ansicht, Grenze 2500 ms (gemessen: ca. 430 ms). Echtes Handy im Mobilnetz nicht gemessen |
| J1 | jarvis-api: 11 Lese-Aktionen mit festem Vertrag, unter 2 KB | fertig | `tests/jarvis_api.test.js` |
| J2 | jarvis-api: 8 Schreib-Aktionen mit Trockenlauf, Schlüssel, Audit | fertig | `tests/jarvis_api.test.js` |
| J3 | jarvis-api: Müll in den Daten stürzt nie ab | fertig | `tests/jarvis_api.test.js` (Fuzz) |
| J4 | jarvis-api: geteilter Code liegt unter `supabase/functions/_shared`, Abgleich mit `src` | fertig | `tests/shared_abgleich.test.js` |
| J5 | jarvis-api: Plan mit Lernthema, Buch, freien Lücken | fertig | `tests/jarvis_api.test.js` |
| J6 | jarvis-api deployen (Migration 0006 vorher) | Ja | Deploy ist Masters Ja |
| J7 | jarvis-api mit dem echten Geheimnis gegen echte Daten | Gerät | `docs/nacht/M7-geraetetest.md` E, am PC |
| J8 | Ollama formuliert die Analyse | Ja | liegt im JARVIS-Repo, dort darf diese Nacht nichts geändert werden |
| J9 | Projekt-Titel dauerhaft an JARVIS | Ja | Frage an Master (Freitext des Nutzers) |
| R1 | Version 1.8.1 in Änderungsliste und Changelog, beide gleich | fertig | `tests/` (Abgleichtest) |
| R2 | Alles auf `main` und veröffentlicht | Ja | Merge auf `main` veröffentlicht automatisch, Masters Ja |

## Stand

**47 von 64 Punkten fertig und getestet = 73,4 %.** Offen: 1. Braucht Masters Ja: 8. Braucht ein echtes Gerät oder das echte Konto: 8.
