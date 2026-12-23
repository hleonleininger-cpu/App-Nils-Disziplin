# Disziplin

Persönliche Lern- und Alltags-App für Nils. Sie kennt den ganzen Tag (Stundenplan, feste Termine, flexible Aufgaben) und zeigt jederzeit genau eine Sache: **Das ist jetzt dran.** Motto: Disziplin schlägt Motivation.

Die App läuft und ist getestet (Unit-Tests, ein End-to-End-Lauf mit simulierten Tagen in 375 px Breite). Sie ist live auf Vercel, siehe Deployment. Bekannte Lücken stehen unten.

## Start

```bash
npm install
npm run dev        # Entwicklung, http://localhost:5173
npm test           # Unit-Tests (Plan, Streak, Import, Lernen, Aktionen)
npm run build      # Produktions-Build nach dist/
npm run e2e        # baut ohne Cloud-Zugang und spielt Tage im Browser durch, Screenshots in ./e2e-shots
```

Ohne weitere Einrichtung läuft die App im **Lokal-Modus**: alles liegt im Browser dieses Geräts, kein Login, keine Synchronisierung. Für Sync zwischen iPhone, MacBook und PC braucht es Supabase (nächster Abschnitt).

Beim ersten Start fragt die App: **Mit Testdaten starten** (14 Tage Verlauf mit einem verpassten und einem entschuldigten Tag, zwei Bücher) oder **Sauber starten**. Beides lässt sich unter *Mehr* jederzeit wiederholen.

### Test-Werkzeuge (Mehr, ganz unten)

- **Test-Uhr:** Datum und Uhrzeit simulieren. So spielst du Morgen, Schulschluss, Abendcheck, den nächsten Tag oder einen verpassten Tag durch, ohne zu warten. Ein roter Hinweis unten links zeigt, dass die Test-Uhr aktiv ist.
- **Lernzeit-Beschleuniger:** ×60 lässt eine Sekunde als Minute zählen, damit die 5-Minuten-Regel in ein paar Sekunden erfüllt ist. Danach wieder auf ×1.

## Cloud-Sync mit Supabase

Projekt `hjlkaclimldsofvsevzd`. Die App liest URL und Publishable Key aus `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, Vorlage `.env.example`). Der Publishable Key ist öffentlich gedacht, die Daten schützt Row Level Security. Der Secret Key kommt **nie** in die App oder ins Repository.

**Eingerichtet (Stand 30.11./1.12.2026):**
- Migration `0001_disziplin.sql`: Tabellen `settings`, `day_log`, `streak`, `books`, `topics`, `packs`, `excuses`, `homework`, `tasks`, `push_subscriptions`, `reminders`, `invites`, alle mit RLS (jede Zeile gehört genau einem Nutzer). Geprüft lokal gegen Postgres (`tests/migration.test.js`) und auf dem Projekt von außen: ohne Login nichts lesbar, nichts schreibbar.
- Migration `0002_push_konfig_und_zeitplan.sql`: Tabelle `push_config` (für Clients gesperrt) und der Zeitplan (pg_cron, jede Minute).
- Edge Function `send-reminders` (ohne manuell gesetzte Geheimnisse, siehe unten).
- Auth: E-Mail und Passwort, "Confirm email" aus, Site URL auf die Vercel-Adresse.

**Sync:** Jeder Tag, die Einstellungen, der Stundenplan, Lernstand, Bücher, Hausaufgaben und Pakete sind einzelne Einträge mit Zeitstempel, die der jeweiligen Tabelle zugeordnet werden (`src/core/sync.js`). Beim Start, beim Zurückkehren in die App und alle 60 Sekunden werden neuere Einträge geholt und lokale Änderungen hochgeladen. Pro Eintrag gewinnt die jüngere Änderung. **Ohne Verbindung läuft alles lokal weiter** und wird später nachgeholt; Heute zeigt dann "Sync-Problem". "Ohne Anmeldung weitermachen" nutzt nur dieses Gerät. Getestet mit einer simulierten Datenbank und zwei Geräten (`tests/sync.test.js`).

**Registrierung:** Bleibt offen, bis dein Konto steht. Danach schaltest du in Supabase "Allow new users to sign up" aus. Die Grundlage für Einladungen ist da (Tabelle `invites`, Funktion `redeem_invite`, die App löst `?invite=CODE` beim Registrieren ein), erzwungen wird nichts.

Anmeldung am iPhone: Passwort funktioniert in der Homescreen-App am zuverlässigsten. Safari und Homescreen-App teilen keine Daten, deshalb dort einmal neu anmelden.

## Deployment (Vercel, kostenloser Hobby-Tarif)

Live: **https://app-nils-disziplin.vercel.app** (Projekt `app-nils-disziplin`, Team JARVIS). Die Umgebungsvariablen `VITE_SUPABASE_URL` und `VITE_SUPABASE_PUBLISHABLE_KEY` sind gesetzt, der Vercel-Anmeldeschutz ist aus (die App hat ein eigenes Login).

Jeder Merge nach `main` geht automatisch in Produktion.

## Auf den iPhone-Homescreen

1. Link in **Safari** öffnen (nicht in einer anderen App).
2. Unten auf **Teilen** tippen (Quadrat mit Pfeil nach oben).
3. **Zum Home-Bildschirm** wählen, **Hinzufügen**.
4. Von dort öffnen. Nur so laufen Vollbild und Benachrichtigungen.

Auf Mac/PC reicht der Browser. In Chrome und Edge gibt es oben rechts ein Installieren-Symbol.

## Kurzbefehl-Adressen

Die Adresse der App mit einem Zusatz am Ende führt eine Aktion aus und springt danach zu Heute (ein Neuladen wiederholt sie nicht):

| Adresse | Wirkung |
|---|---|
| `#/aktion/wasser250`, `#/aktion/wasser500` | trägt die Menge ein |
| `#/aktion/wasser?ml=300` | beliebige Menge von 1 bis 1000 ml |
| `#/aktion/mini` | startet eine Mini-Lektion |

In der iOS-Kurzbefehle-App: Aktion **URL öffnen** mit `https://app-nils-disziplin.vercel.app/#/aktion/wasser250`, dann zum Homescreen oder Sperrbildschirm hinzufügen. Die Adresse öffnet die App im Browser; ob die installierte Homescreen-App sie übernimmt, habe ich nicht auf einem iPhone geprüft. Die Prüfung der Adresse steht in `src/core/aktion.js` (getestet in `tests/aktion_raster.test.js`).

## Werkstatt

Unter Mehr > Werkstatt liegen die Zusatzwerkzeuge. Alle Daten bleiben im normalen Speicher und werden mit dem Konto abgeglichen.

| Seite | Was sie tut | Wo die Logik steht |
|---|---|---|
| Karteikarten (`#/karten`) | Wiederholung mit fünf Fächern (1, 3, 7, 16, 35 Tage), Zeit zählt als Lernzeit | `src/engine/werkstatt.js`, `src/core/werkstatt.js` |
| Klausuren, Projekte | Lernplan rückwärts vom Termin, Meilensteine bis zur Abgabe | dieselben Dateien |
| Trainingslog | Text wie `Bankdrücken 60x8 60x8 50x10`, Vorschlag +2,5 kg, wenn alle Sätze die Zielwiederholungen schaffen | `parseTrainingText`, `trainingSuggest` |
| Schlaf | Einschlafzeit abends, Dauer am Morgen aus der Aufstehzeit | `sleepNight`, `sleepDebt` |
| Skill-Baum, Review, Zinseszins-Labor, Diagnose | Auswertung und Rechner | `src/ui/werkstatt.js` |
| Sprachbefehle | Web Speech `de-DE`, mit Tippfeld als Ersatz | `src/ui/sprache.js` |
| Sparringspartner | Gesprächsübung gegen eine KI | `supabase/functions/sparring` |

Tests: `tests/werkstatt.test.js`.

### Was der Server dafür braucht (nicht automatisch eingerichtet)

- **Live-Abgleich:** `supabase/migrations/0005_realtime.sql` einspielen. Ohne sie gleicht die App wie bisher jede Minute ab.
- **Sparringspartner:** Funktion `sparring` bereitstellen und das Secret `ANTHROPIC_API_KEY` setzen. Ohne beides zeigt die Seite „noch nicht eingerichtet“. Der Schlüssel gehört nie in den Code oder in die App.
- **Tagesbericht für JARVIS:** `jarvis-tagesbericht` neu bereitstellen, damit die Liste `erfolge` im Bericht erscheint.

## Fokus-Kurzbefehl (iPhone)

Der Button **Fokus starten** auf der Lern-Karte ruft den Kurzbefehl `shortcuts://run-shortcut?name=Fokus%20Lernen` auf. Anlegen:

1. *Einstellungen > Fokus > +* einen Fokus "Disziplin" erstellen. Dort festlegen, welche Personen und Apps Meldungen schicken dürfen (am besten: keine) und optional, welche Homescreen-Seiten sichtbar sind.
2. *Kurzbefehle*-App öffnen, **+**, Aktion **Fokus festlegen** hinzufügen: Fokus *Disziplin*, *Einschalten*, *Bis ich ihn ausschalte*.
3. Den Kurzbefehl genau **Fokus Disziplin** nennen. Anderen Namen? Dann unter *Mehr > Fokus und Benachrichtigungen* den Namen anpassen.
4. Test: In Safari `shortcuts://run-shortcut?name=Fokus%20Lernen` eintippen.

Ehrlich dazu: Ein Fokus stellt Meldungen ab und kann Homescreen-Seiten ausblenden. Er **sperrt keine Apps**. Eine echte App-Sperre geht auf dem iPhone nur mit einer nativen App (Screen-Time-API). Ich habe den Aufruf nicht auf einem echten iPhone ausprobieren können.
Auf Mac und PC zeigt der Button einen Hinweis auf Website-Blocker (Fokus-Modus des Systems oder ein Blocker wie Cold Turkey).

## Benachrichtigungen auf iOS: was geht, was nicht

| Situation | Geht? |
|---|---|
| App offen oder im Vordergrund | Ja. Alle Erinnerungen (Wasser, Lernen, Hausaufgabe, Sport, Handball-Weg, Lesen, Abendcheck) als Hinweis in der App, mit Ein-Tipp-Antwort. Nach 10 Minuten ohne Reaktion kommt eine zweite, härtere Nachricht. |
| Homescreen-App, geschlossen | Ja, **mit Server-Push** (Supabase Edge Function plus Zeitplan, siehe `scripts/setup-supabase.md`). Ohne den Server kommt im Hintergrund nichts. |
| Nur in einem Safari-Tab | **Nein.** Web-Push gibt es auf dem iPhone nur in der zum Homescreen hinzugefügten App (iOS 16.4 oder neuer). |
| Erlaubnis | Muss per Tipp in der App erfragt werden (*Mehr > Benachrichtigungen > Erlauben*). Wer ablehnt, muss es in den iOS-Einstellungen ändern. |
| Aktionsknöpfe in der Systemmeldung (+250 ml) | **Nein**, iOS zeigt sie nicht. Tippen öffnet die App, dort steht der Ein-Tipp-Knopf. |
| Zuverlässigkeit | iOS entscheidet über Zustellung und Zeitpunkt. Eine Zustellung auf die Minute ist nicht garantiert. |

**Push bei geschlossener App ist eingerichtet und ohne Geheimnisse von Hand:**
- Die Edge Function `send-reminders` erzeugt ihr VAPID-Schlüsselpaar beim ersten Aufruf selbst. Beide Schlüssel und das Zeitplan-Geheimnis liegen nur in `public.push_config` (für Clients unlesbar). Die App holt den öffentlichen Schlüssel von der Funktion.
- pg_cron ruft die Funktion jede Minute auf und liest das Geheimnis zur Laufzeit aus der Tabelle. Ohne das Geheimnis antwortet die Funktion mit 403. Getestet: Zeitplan-Lauf mit HTTP 200.
- Die App legt die Erinnerungen für heute und morgen in `reminders` ab. Der Server sendet fällige Erinnerungen und nach 10 Minuten ohne Reaktion die härtere Nachricht (nicht beim Abendcheck).
- **Noch nie mit einem echten Gerät ausprobiert.** Das kann nur ein Gerät mit Homescreen-App: *Mehr > Benachrichtigungen > Erlauben*, dann *Push aktivieren*, danach *Test-Erinnerung*.

Der gesamte Client-Code liegt in `src/core/notify.js` und `public/sw.js`. Eine spätere native App ersetzt nur dieses Modul.

## Struktur

```
src/
  main.js, styles.css
  core/      store.js (lokaler Speicher), sync.js (Supabase), actions.js (alle Aktionen),
             notify.js (Erinnerungen), defaults.js, events.js
  engine/    plan.js (Tagesplan), discipline.js (Streak, Punkte, Ziele), learning.js (Themen, Sitzungen),
             importer.js (JSON/Markdown-Import mit Prüfung)
  data/      timetable.js (Stundenplan A/B), topics.js, texts.js, packs/index.js und packs/real/*.json (die 16 fertigen Pakete)
  ui/        app.js (Router), heute.js, bock.js, lernen.js, session.js, itemrunner.js, plan.js, abend.js,
             woche.js, settings.js, stundenplan.js, buecher.js, import.js, auth.js, routinen.js, fx.js
public/      manifest, Service Worker, Icons
supabase/    migrations/, functions/ (send-reminders, jarvis-heute, jarvis-schreiben, jarvis-tagesbericht, tagesschau-heute)
tests/       Unit-Tests (vitest)
scripts/     e2e.cjs (Playwright), make-icons.cjs
```

Die Plan-Engine (`engine/plan.js`) ist eine reine Funktion: Stundenplan, feste Termine, Tageszustand, offene Aufgaben und aktuelle Uhrzeit rein, Zeitleiste und "Das ist jetzt dran" raus. Sie wird bei jedem Zeichnen neu berechnet. Deshalb passt sich der Tag von selbst an, wenn Nils tauscht, verschläft oder Stunden ausfallen.

## Bildschirme

1. **Heute:** Streak-Flamme mit Maskottchen, Tagesring, Uhrzeit und nächster fester Termin, große Karte "Das ist jetzt dran", Wasser, Zukunftswissen, Freizeitkonto, Tagesziele, Denkaufgabe des Tages, ganzer Tag, Verschlafen-Knopf.
2. **Worauf hast du Bock?** drei Optionen nach der Schule (am Wochenende nach dem Aufstehen).
3. **Lernen:** Heutiges Thema, Wissensstand je Thema, Mini-Lektion, Auftrag für morgen kopieren, Themen anlegen und pausieren, Bücher, Import.
4. **Lernsitzung:** Wissenscheck bei Wiederkehr, Erklärung, dann wechselnde Formate (Karteikarten, Mini-Quiz, kurze Frage, mündlich per Sprache, Szenario, Fallrätsel/Detektiv, Erklär es einem Freund).
5. **Plan:** Woche A/B, Wochentage, Ausfall-Eingabe mit Vorschlägen für die Lücke.
6. **Abendcheck:** Rückblick, Begründung bei Ausfall, Abendabfrage zum Tagesthema, Vaterunser, eigene Worte, "Jetzt lesen".
7. **Woche:** Zahlen ohne Schönfärberei, Lernzeit je Tag, Streak-Verlauf, Wochenherausforderung, Nutzung der Mechaniken.
8. **Mehr:** Zeiten, Wochentyp A/B, Sport pro Wochentag, Stundenplan-Editor, Motivationsmechaniken an/aus, Benachrichtigungen, Cloud, Sicherung, Testdaten, Test-Werkzeuge.

## Inhaltsformat (Pakete von Claude)

So läuft es: Unter *Lernen* (bei jedem Thema und unter *Importieren*) erzeugt die App einen **Auftrag zum Kopieren**. Du gibst ihn Claude im Chat, Claude liefert ein Paket, du importierst es unter *Lernen > Importieren* (JSON oder Markdown, einfügen oder Datei). Die App übernimmt den Inhalt **unverändert** (nur Leerraum am Rand entfällt). Sie kürzt nichts und lässt nichts stillschweigend weg: Ist etwas fehlerhaft, lehnt sie das Paket ab und sagt genau, was.

**Der Auftrag schreibt Claude vor:**
- Jede Aussage hat eine Quelle: Gesetze mit Paragraph, Fachbücher mit Autor und Ausgabe, offizielle Seiten (Bundesbank, EZB, Bundesregierung, Statistisches Bundesamt, Behörden, Hochschulen). Keine Blogs ohne Autor.
- Was nicht belegbar ist, wird als „unsicher“ markiert (`"uncertain": true` an der Stelle und in der Liste `uncertain`). Keine erfundenen Quellen, Paragraphen oder Zahlen.
- Das Feld `sources` ist immer da. Die App ordnet Erklärabschnitten ihre Quellen über `refs` zu.
- Eine Praxisaufgabe (`practice`) ist Pflicht.

**Was der Import prüft:** Ein Paket **ohne Quellen wird abgelehnt**, nicht nur gewarnt. Auch ein Paket, dessen einzige „Quelle“ ein Platzhalter ist, wird abgelehnt. Unvollständige Quizfragen, Szenarien oder Fälle führen zur Ablehnung. Zu lange Texte (über 20.000 Zeichen) werden gemeldet, nicht gekürzt. Fehlt am Anfang die öffnende geschweifte Klammer `{`, meldet die App „JSON unvollständig oder fehlerhaft“ mit Zeile oder fehlender Klammer, statt irreführend „topic fehlt“. Code-Zäune und Einleitungstext um das JSON stören nicht.

**In der Lektion:** Unsichere Aussagen stehen mit einem gelben Kennzeichen „unsicher“ im Text, in einem Kasten „Unsichere Aussagen“ und an einzelnen Karten und Fragen („unsicher belegt“). Die Quellen stehen unter jedem Abschnitt und am Ende.

Ein Paket (JSON) enthält: `topic`, `title`, `level`, `summary`, `sources`, `uncertain`, `explain` (mit `refs`), `terms`, `flashcards`, `quiz`, `questions`, `teachBack`, `practice` (Praxisaufgabe: `task`, `how`, `check`), `scenarios`, `cases`. Das vollständige Format steht in der App (aufklappbar) und in `src/engine/importer.js`. Markdown-Variante mit Abschnitten `## Erklärung`, `## Fachbegriffe`, `## Karteikarten`, `## Quiz`, `## Fragen`, `## Erkläre es einem Freund`, `## Praxisaufgabe`, `## Unsicher`, `## Quellen`. Mehrere Pakete trennt eine Zeile `---`.

**Themen:** Finanzen & Wirtschaft, Investieren, Programmieren, Verhandeln & Gesprächsführung, Menschen lesen, Sherlock-Denken, Bücher, Schule, Selbstverteidigung und neu **Gentleman & Charme**, **Rhetorik & freies Sprechen**, **Selbstorganisation & Zeitmanagement**, **Kleidung & Stil**. Jedes Thema hat Pakete mit Erklärung, Karten, Quiz und einer Praxisaufgabe am Ende der Lektion. Zukunftswissen umfasst weiter Schule und Finanzen.

**Mitgelieferte Pakete:** Die App bringt 16 fertige Pakete mit, je eines oder zwei pro Thema. Jedes nennt seine Quellen (Gesetzestexte, Statistisches Bundesamt, EZB, BaFin, Fachartikel, Dokumentationen) am Ende der Lektion. Was sich nicht sicher belegen lässt, steht in der Box „Unsichere Aussagen“. Ein Test (`tests/packs.test.js`) prüft jedes Paket wie beim Import: Quellen vorhanden, Quiz gültig, Szenarien mit einer besten Option. Ein importiertes Paket mit derselben ID ersetzt das mitgelieferte.

Menschen lesen, Gesprächsführung, Gentleman und Rhetorik sind ausschließlich als ehrliche Kommunikation angelegt. Keine Anleitungen zum Manipulieren.

## Regeln der App (so habe ich sie umgesetzt)

- **Abendcheck:** Keine feste Uhrzeit. Nils startet ihn per Knopf, sobald er zu Hause ist. Der Plan reserviert die Zeit nach dem letzten Block (frühestens zur Richtzeit aus den Einstellungen, 21:30 Mo bis Fr). Eine Erinnerung darf kommen, aber der Abendcheck gilt nie automatisch als verpasst. Der Streak hängt nur an der Lernzeit.
- **Fokus:** Aufgaben zuerst. Freizeit gibt es erst nach den Aufgaben, über einen Knopf.
- **Freizeit:** Kein festes Limit mehr. Der Knopf **15 Minuten Freizeit** (Heute, auch in der Bock-Frage) fügt einen 15-Minuten-Block ganz vorn ein und schiebt alles Folgende nach hinten. Die App rechnet vorher durch: Würde dadurch eine Aufgabe nicht mehr vor den Abendcheck passen, lehnt sie ab und nennt die Aufgabe. So oft, wie der Tag es hergibt.
- **Streak:** Ein Tag zählt ab 5 Minuten Lernzeit (Lektionen, Hausaufgaben). Tagesring mit sechs Zielen: Lernen, Sport, Wasser, Selbstverteidigung, Lesen, 15 Minuten Zukunftswissen.
- **Zukunftswissen:** Lernzeit in Schule und Finanzen (Finanzen & Wirtschaft, Investieren, Schule) und Hausaufgaben. Lesen zählt nicht mehr dazu.
- **Verpasster Tag:** Keine 5 Minuten und keine akzeptierte Begründung bis Mitternacht: Tag verloren, Streak reißt. Beim nächsten Öffnen kommt die Meldung ("Du Versager", nur dafür, mit Vornamen, abschaltbar unter *Harter Ton*) und sofort der nächste Schritt.
- **Wiedereinstieg:** Drei Mini-Lektionen am Tag nach dem Ausfall setzen die Kette auf die **Hälfte des früheren Stands** (aufgerundet, der heutige Lerntag ist mitgezählt). Streak war 10, danach steht sie bei 5. Die App zeigt das oben auf Heute: „Noch 2 Mini-Lektionen, dann bist du bei 5“.
- **Begründung:** Eine akzeptierte pro Kalenderwoche. Sie braucht eine Kategorie, mindestens zwei Sätze und darf nicht "kein Bock/vergessen/keine Zeit" enthalten. Ausgleich am nächsten Tag: ein Block "Ausgleich für gestern" (15 Minuten) kommt vor die Freizeit, dazu eine Seite mehr lesen. Das ersetzt "15 Minuten weniger Freizeit", weil es kein festes Freizeitkonto mehr gibt.
- **Selbstverteidigung:** Jeden Tag 15 Minuten (3 Aufwärmen, 7 Schattenboxen, 5 Seilspringen), auch an Gym-Tagen. Sie wird vor Sport und Lesen eingeplant und fällt nicht aus dem Plan. Die Einstellung heißt *Selbstverteidigung pro Tag* (15, 20 oder 30 Minuten).
- **Gym:** Abends, frühestens 19:00, immer **75 Minuten inklusive Hin- und Rückweg** (einstellbar), ungekürzt, auch bei spätem Start (20:10 bis 21:25). Es gibt nur diese eine Zahl, überall. Die Beschreibung richtet sich nach der Uhrzeit („Training am Abend, inklusive Hin- und Rückweg“) und nennt keine Minuten. Passt es nicht mehr in den Tag, wird es nicht verkürzt, sondern wandert auf die nächsten Tage. **Joggen** ist flexibel, frühestens 16:00. In einer Ausfall-Lücke wird nur Joggen vorgeschlagen, nie Gym.
- **Handball:** Nur Montag (18:30 bis 20:15) und Freitag (18:00 bis 20:00). 20 Minuten Hinweg und 20 Minuten Rückweg sind als feste Blöcke eingeplant. In den Einstellungen ist Handball nur für Mo und Fr wählbar.
- **Hausaufgaben:** Unter *Hausaufgaben* eintragen (Fach, Aufgabe, Frist, Aufwand 30 Min, 1 Std oder 2 Std). Die App plant sie nach Frist in Stücken von höchstens 60 Minuten vor dem Lernen ein. Die Zeit zählt als Lernzeit und als Zukunftswissen.
- **Bücher:** "Die 1 %-Methode" und "Think and Grow Rich" sind angelegt (Seitenzahlen kannst du eintragen). Weitere Bücher fügst du unter *Lernen > Bücher* hinzu.
- **Nachholen:** Was bis zum Tagesende nicht mehr passt oder ausgelassen wurde (Lernen, Lesen, Selbstverteidigung, Sport), wandert auf die nächsten Tage (höchstens zwei Blöcke am Tag, nach 6 Tagen verfällt es).
- **Themenwahl:** Ein Thema bleibt mindestens 3 und höchstens 10 Tage dran, solange Lücken bleiben. Sitzt die Grundlage (Wissensstand ab 70 %, "Erklär es einem Freund" bestanden, mindestens zwei Sitzungen), wechselt die App zum am längsten nicht gelernten Thema. Bei Wiederkehr beginnt jede Sitzung mit einem Wissenscheck.
- **Wochenherausforderung:** Die Zielzahl für „Seitenfresser“ (120 Seiten) steht in den Einstellungen und ist jederzeit änderbar.
- **Wochentyp A/B:** Fortlaufend abwechselnd ab KW 47 = A (KW 48 = B), auch über den Jahreswechsel. Unter *Mehr* umstellbar. Der Stundenplan wurde gegen deine Tabelle geprüft: Montag A hat Informatik in 5/6, Montag B ist 5/6 frei. Freitag hat in Woche A Kunst und in Woche B Philosophie in 7/8, also nie früher Schluss.

### Annahmen

- Lernziel 45 Minuten Mo bis Fr, 60 am Wochenende. Ein Lernblock in einer Freistunde zählt dazu.
- Nach der Schule kommen 30 Minuten "Essen & runterkommen", dann die Frage "Was jetzt?". Am Wochenende 30 Minuten nach dem Aufstehen.
- Wer 2 Stunden nach der Aufstehzeit nicht "Ich bin wach" getippt hat, gilt als aufgestanden. Verschlafen geht jederzeit über den Knopf; Schulstunden vor der angegebenen Aufstehzeit werden als verschlafen markiert.
- Der Handball-Termin zählt als Sport, sobald er vorbei ist, außer Nils markiert ihn als ausgefallen.

## Design

Der Fokus der App heißt „Disziplin“, der iPhone-Kurzbefehl „Fokus Disziplin“. Ruhige dunkle Fläche, ein Akzent (Orange), starke Typografie, keine Emojis (eigene Linien-Symbole in `src/ui/icons.js`), kein Maskottchen. Die nächste Aufgabe ist die größte Karte auf der Startseite. Titel der Stufen: Stufe I, Konsequent, Verlässlich, Hartnäckig, Souverän, Eisern, Meister, Elite, Unbeugsam, Legende. Getestet in 375 px Breite (iPhone).

## Bekannte Lücken

- **Push** ist serverseitig getestet (Schlüssel, Zeitplan, Zugriffsschutz), aber nicht mit einem echten iPhone. Ob eine Meldung ankommt, zeigt erst der Test auf deinem Gerät.
- **Login und Sync** sind gegen die echte Datenbank noch nicht mit einem echten Konto gelaufen (das Anlegen eines Testkontos in deinem Projekt habe ich nicht gemacht). Gegen eine simulierte Datenbank mit zwei Geräten sind sie getestet.
- **Gleichzeitige Bearbeitung** auf zwei Geräten: pro Eintrag gewinnt die jüngere Änderung. Wer auf beiden gleichzeitig Wasser einträgt, überschreibt sich.
- **Echte App-Sperre** gibt es nicht (nur der Fokus-Kurzbefehl). Dafür braucht es die native App.
- **Mündliche Abfrage** nutzt die Spracherkennung des Browsers. In der Homescreen-App ist sie unzuverlässig. Fallback: Diktierfunktion der Tastatur.
- **Fokus-Kurzbefehl, Homescreen-Installation und Spracheingabe** habe ich nicht auf einem echten iPhone probiert.
- **Inhalte:** Die 16 Pakete sind mit Quellen geschrieben und gegen Originalseiten geprüft, aber es sind Einstiegslektionen. Für mehr Tiefe erzeugst du weitere Pakete mit dem Auftrag aus der App.
- **Abendcheck-Texte** liegen im Klartext in der Datenbank deines Kontos, ohne Ende-zu-Ende-Verschlüsselung.
- **Zeitzone** ist die des Geräts.
- Die Bonuspunkte der Wochenherausforderung holt Nils in der Woche-Ansicht per Knopf ab.

## Daten und Sicherheit

- Keine Passwörter oder Schlüssel im Code. Zugang nur über Umgebungsvariablen (`.env` ist in `.gitignore`).
- Alle Cloud-Daten hängen an `auth.uid()` (Row Level Security). Ohne Login sieht niemand etwas.
- *Mehr > Sicherung* exportiert alles als JSON, *Sicherung laden* spielt es zurück.

## JARVIS-Zugang (lesend)
Die Edge Function `jarvis-heute` liefert dem lokalen Assistenten JARVIS das Tageslog von heute, Serie/Punkte und offene Hausaufgaben (nur Lesen, GET mit Header `x-jarvis-secret`). Einspielen: Migration `0004_jarvis_heute.sql` im SQL Editor ausführen und die Funktion deployen (`supabase functions deploy jarvis-heute --no-verify-jwt`). Das Geheimnis steht danach in `public.push_config` unter `jarvis_secret` (Table Editor) und kommt auf dem PC in den Schlüsselbund von JARVIS.

### JARVIS-Zugang schreibend
`jarvis-schreiben` (gleiches Geheimnis `jarvis_secret`) kann nur zwei Dinge: eine Hausaufgabe anlegen und Wasser für heute eintragen. Deployen: `supabase functions deploy jarvis-schreiben --no-verify-jwt`. Punkte und Ziele rechnet die App beim nächsten Abgleich selbst; JARVIS holt vor jeder Änderung eine Bestätigung von Nils ein.

### JARVIS-Tagesbericht
`jarvis-tagesbericht` (gleiches Geheimnis `jarvis_secret`, nur lesend) liefert per GET den Bericht eines abgeschlossenen Tages, optional mit `?tag=JJJJ-MM-TT` (Standard: heute). Es gibt ihn erst, wenn der Abendcheck dieses Tages erledigt ist, sonst antwortet die Funktion mit 404. Der Bericht enthält Lernminuten, Serie und Punkte, Wasser, Seiten, gute Taten, erledigte Blöcke und die Zahl offener Hausaufgaben. Freitexte (eigene Worte, Begründungstext) sind bewusst nicht enthalten. XP und Echo schreibt JARVIS selbst nach TB-016. Deployen: `supabase functions deploy jarvis-tagesbericht --no-verify-jwt`. Die Berechnung liegt in `supabase/functions/jarvis-tagesbericht/bericht.js`, getestet in `tests/tagesbericht.test.js` (inklusive Abgleich der Serie mit der App).

### jarvis-api (Version 1)

Eine Function für alles, mit festem Vertrag; die älteren drei bleiben unverändert. Deployen: erst Migration `0006_jarvis_audit.sql` ausführen, dann `supabase functions deploy jarvis-api --no-verify-jwt`.

**Geteilter Code:** `plan.js`, `werkstatt.js` und was sie brauchen liegen als byte-gleiche Kopien in `supabase/functions/_shared/src/` (die CLI nimmt nur Dateien unterhalb von `supabase/functions` mit). Nach Änderungen an diesen Modulen in `src/`: `npm run sync-shared`. `tests/shared_abgleich.test.js` schlägt an, wenn eine Kopie abweicht oder die Function etwas von außerhalb importiert.

- **Lesen:** `GET ?aktion=heute|tagesbericht|woche|ziele|klausuren|training|schlaf|karten|projekte|plan|analyse` (`tagesbericht` optional mit `&tag=JJJJ-MM-TT`).
- **`plan`** liefert die nächsten offenen Blöcke, das heutige Lernthema (gleiche Wahl wie die App, eigene Themen nur mit Kennung), das Buch von heute (nur Seitenzahlen, kein Titel) und bis zu vier freie Lücken (ab 20 Minuten, bis fünf Minuten vor dem Abendcheck) mit Vorschlag `lernen`, `lesen` oder `frei`. Nur Zahlen, Zeiten und feste Namen.
- **Schreiben:** `POST {"v":1,"aktion":...}` mit `hausaufgabe` (fach, titel, faellig, minuten), `hausaufgabe_erledigt` / `hausaufgabe_loeschen` (id), `wasser` (ml), `training_eintragen` (text, datum), `schlaf_start`, `schlaf_ende`, `meilenstein_erledigt` (projekt, meilenstein), `schritte` (schritte), `schlaf_dauer` (minuten), `abhaken` (was: ein Supplement oder Listenpunkt, oder `supplements` für alle), `essen` (mahlzeit frueh/mittag/abend/snack, text), `gewohnheit` (name, minuten). Tagebuch und Stimmung haben mit Absicht keine Aktion.
- **Optionen:** `"trocken": true` zeigt nur die Wirkung. `"schluessel"` (8 bis 64 Zeichen) führt dieselbe Anfrage innerhalb von 10 Minuten nicht doppelt aus.
- **Antwort:** `{"ok":true,"v":1,"daten":{}}` oder `{"ok":false,"v":1,"fehler":{"code","hinweis"}}`.
- **Geheimnis wechseln:** neuen Wert als `jarvis_secret_next` in `push_config` anlegen, JARVIS umstellen, dann `jarvis_secret` ersetzen.
