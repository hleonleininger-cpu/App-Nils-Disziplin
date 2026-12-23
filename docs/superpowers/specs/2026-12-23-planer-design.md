# Disziplin als Planer zum Anfassen

Stand 23.12. Vorlage: Video eines Planers ("Dayglow") mit Glas-Kacheln, die man antippt, dreht und zieht.

## Ziel
Eintragen soll sich wie Anfassen anfühlen, und die App soll den ganzen Tag abdecken.

## Entschieden (Master, 23.12.: alle Punkte Ja)
Wasserglas, Schlaf-Regler, Schritte-Läufer, Lese-Schieber, Stimmung, Tagebuch, Essen, Supplements,
Routinen-Listen, Woche zum Ziehen, Ziele-Rad, Fokus-Timer als Kachel, Glas-Look, Seitenleiste am
Mac/PC, kurze Tipps je Kachel (feste Regeln), Eingabe über JARVIS. Farbe auswählbar wie im
JARVIS-HUD (dieselben Farbnamen).

## Nicht-Ziele
Neubau, KI-Dienst in der App, neue Kosten, Schritte automatisch vom Handy lesen.

## Grenzen
- Bestehende Daten, Punkte, Streak, Tests und Lokal-Modus bleiben.
- Neue Daten als eigene Schlüssel: sie landen über die vorhandene Sync-Regel in `settings`, ohne
  Datenbank-Migration.
- Tagebuch und Stimmung gehen nicht an JARVIS oder Server-Funktionen.
- Merge nach `main` ist live: nur nach Masters Ja je Etappe.
- Handy zuerst (375 px); Ziehen geht mit Finger und Maus, jede Geste hat auch Knöpfe.

## Ansätze
- A: nur "Heute" mit Kacheln zum Anfassen. Klein, keine neuen Bereiche.
- B (gewählt): alles aus dem Video. Größer, mehr täglich auszufüllen.
- C: neue App. Verliert Gebautes und Getestetes.

## Etappen (jede für sich fertig, getestet, einzeln live)
1. Aussehen: Farbwahl, Glas-Look, Seitenleiste, "Jetzt dran" ganz oben, keine doppelten Knöpfe.
2. Anfassen: Wasser, Schlaf, Schritte, Lesen, Fokus-Timer, Tipps.
3. Neue Bereiche: Routinen, Stimmung, Tagebuch, Essen, Supplements (jede Kachel abschaltbar).
4. Planung: Woche zum Ziehen, Ziele-Rad.
5. Eingabe über JARVIS (ändert die Server-Funktion: Veröffentlichen nur nach Masters Ja).

## Nachtrag 23.12.: Jahresprogramm (vor Etappe 2)
Tägliche Gewohnheiten in drei Stufen (voll, langer Schultag, Notfall; langer Schultag ab Schulschluss
15:00 von selbst) und je Monat Thema, Mission, 30-Tage-Fähigkeit, Ziele und Tagesaufgaben. Bewertung
und Gegensteuern nach festen Regeln, eine Erinnerung am Abend. Inhalte kommen als Datei in die
eigenen Daten, nicht in den Code.

## Nachtrag zu Etappe 3
Tagebuch und Stimmung liegen je Tag unter `diary:<Datum>`, nicht in den Tagesdaten, weil die
Server-Funktionen die Tagesdaten lesen. Die Bewertung aus dem Abendcheck bleibt, wo sie war.

## Offen, je vor der Etappe
Die Supplements und Uhrzeiten (3), die Ziele 2027 (4).

## Dem Bau überlassen
Aufteilung in Dateien, Zeichnung der Kacheln, Wortlaut der Tipps.
