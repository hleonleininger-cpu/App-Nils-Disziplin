# M7 Gerätetest: Checkliste (Vorbereitung, nichts davon automatisch prüfbar)

Braucht ein echtes iPhone (iOS 16.4 oder neuer) und ein zweites Gerät. Reihenfolge so lassen, jeder Schritt baut auf dem vorigen auf. Ergebnis je Zeile: ok / Fehler / Notiz.

## A. Installation (iPhone)
1. Safari: App-Adresse öffnen, Teilen > Zum Home-Bildschirm. Von dort starten (nicht im Safari-Tab).
2. Einmal neu anmelden (Safari und Homescreen-App teilen keine Daten).
3. Mehr > Diagnose: Version, Sync „verbunden“, Speicher ohne Warnung, Fehlerprotokoll leer.
4. Querformat und Notch: nichts abgeschnitten, kein seitliches Scrollen.

## B. Push (iPhone, Homescreen-App)
1. Mehr > Benachrichtigungen > Erlauben, dann Push aktivieren, dann Test-Erinnerung. Meldung kommt an?
2. App schließen (aus dem App-Umschalter wischen), Test-Erinnerung vom Server auslösen (siehe `scripts/setup-supabase.md`). Kommt die Meldung bei geschlossener App?
3. Tipp auf die Meldung „Dein Streak hängt“: öffnet sie die App und startet die Mini-Lektion?

## C. Zwei Geräte (iPhone + MacBook/PC)
1. Auf beiden dasselbe Konto. Auf Gerät 1 Wasser 250 ml eintragen: erscheint es auf Gerät 2 binnen ca. einer Minute (mit Live-Abgleich sofort)?
2. Auf beiden gleichzeitig etwas ändern (z. B. Wasser), dann beide online: stimmen die Summen nach dem Abgleich?
3. Gerät 2 offline (Flugmodus), dort etwas eintragen, wieder online: kommt es an, geht nichts verloren?

## D. Kurzbefehle und Sprache
1. Kurzbefehle-App: URL öffnen `…/#/aktion/wasser250`. Trägt die Homescreen-App oder Safari ein? (README: bisher ungeprüft)
2. Mehr > Werkstatt > Sprachbefehle: „250 ml Wasser getrunken“ per Mikrofon (Safari/Homescreen-App).

## E. jarvis-api (nach Deploy, mit dem echten Geheimnis, am PC)
1. `GET ?aktion=heute`, `plan`, `analyse`, `projekte`: Antwort `ok: true`, unter 2 KB.
2. `plan`: stimmen die Blöcke mit der Heute-Seite überein (Zeiten, Status)?
3. Schreiben mit `"trocken": true`, dann echt, dann derselbe `schluessel` noch einmal (darf nichts doppelt tun).

Fehler bitte mit Gerät, iOS-Version, Uhrzeit und dem Eintrag aus Mehr > Diagnose > Fehlerprotokoll melden.
