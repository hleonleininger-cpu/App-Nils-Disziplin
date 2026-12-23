// Kurze Änderungsnotizen pro Version. Neueste zuerst. Wird unter Mehr > Was ist neu angezeigt.
export const CHANGES = [
  {
    version: '1.8.1',
    date: '22.12.2026',
    items: [
      "Neu: Im Wochenreview steht, wie oft du Aufgaben als „Schon erledigt“ eingetragen hast, mit Minuten und durchschnittlicher Güte.",
      "Geändert: Dialoge lassen sich mit Escape schließen und sind für Screenreader als Dialog ausgezeichnet. Die App lädt schneller nach Updates, weil sie in mehrere Dateien aufgeteilt ist.",
      "Neu: Die installierte App startet schon nach dem ersten Besuch ohne Netz. Bisher ging das erst nach dem zweiten Besuch.",
      "Geändert: In Dialogen bleibt der Fokus mit Tab und Umschalt+Tab im Dialog.",
      "Behoben: An den Tagen der Zeitumstellung (28.03.2027 und 31.10.2027) kam die Erinnerung vom Server eine Stunde zu spät oder zu früh, und die Schlafdauer der Nacht war eine Stunde falsch.",
      "Neu: Alles ist jetzt mit der Tastatur bedienbar (Tab, Enter, Leertaste), jedes Eingabefeld hat einen Namen für Screenreader, der Fokus ist sichtbar.",
      "Geändert: Heute ist jetzt ein Dashboard aus Kacheln (Tagesziele, Streak, Uhr, Wasser, Ziele, Plan, Gute Taten, Nachholen, Denkaufgabe). Am Computer und iPad liegen die Kacheln nebeneinander, die Schnellleiste an der Seite entfällt.",
      "Geändert: Alle Übersichtsseiten (Woche, Lernen, Plan, Mehr, Werkstatt und weitere) laufen als Kachelraster. Auf dem Handy sind es zwei schmale Spalten mit quadratischen Kacheln, am Computer und iPad breite Flächen mit bis zu drei Spalten.",
      "Geändert: Mac und iPad quer haben jetzt eine eigene Aufteilung: breite Seitenleiste mit direkten Zielen, Energiekern und Kennzahlen links, der Tagesplan als eigene Spalte rechts.",
      "Neu: Energiekern auf Heute. Eine 3D-Kugel zeigt deinen Tag, jeder Ring darum ist ein Ziel und füllt sich mit. Du kannst sie drehen und antippen.",
      "Neu: Disziplin-Index von 0 bis 100 aus den letzten drei Wochen mit Vergleich zur Vorwoche, dazu Prognosen bis zum nächsten Level und zum Rekord.",
      "Neu: Lernstadt unter Woche. Jeder Lerntag ist ein Turm in 3D, antippen zeigt Datum und Minuten.",
      "Neu: Kommandozentrale mit Strg K, ⌘K oder der Lupe. Seiten suchen, Aktionen starten oder frei schreiben, zum Beispiel 300 ml Wasser.",
      "Geändert: Jede Übersichtsseite beginnt jetzt mit Kennzahl-Kacheln, zum Beispiel Lernzeit und Lerntage in der Woche oder offene Hausaufgaben und Zeitbedarf.",
      "Geändert: Neues Design mit dunklen Glaskarten, orangem Leuchten und schwebender Navigation. Dunkel ist jetzt die Voreinstellung (unter Mehr > Design umstellbar). Die Schrift im hellen Design hat mehr Kontrast.",
    ],
  },
  {
    version: '1.8.0',
    date: '20.12.2026',
    items: [
      "Neu: Werkstatt unter Mehr. Sie bündelt alle neuen Werkzeuge an einer Stelle.",
      "Neu: Karteikarten. Jede Karte aus deinen Paketen kommt wieder, bis sie sitzt (Abstände 1, 3, 7, 16 und 35 Tage). Die Zeit zählt als Lernzeit und für den Streak.",
      "Neu: Klausuren. Datum und Lernaufwand eintragen, die App rechnet aus, wie viele Minuten du pro Tag brauchst. Die nächste Klausur steht im Briefing.",
      "Neu: Projekte mit Meilensteinen, zum Beispiel für die Facharbeit. Fünf Schritte werden gleichmäßig bis zur Abgabe verteilt.",
      "Neu: Trainingslog. Eine Zeile pro Übung (Bankdrücken 60x8 60x8 50x10), dazu Volumen und ein Vorschlag fürs nächste Mal.",
      "Neu: Schlaf. „Ich gehe jetzt schlafen“ am Abend, am Morgen rechnet die App die Dauer aus. Dazu Schlafziel und Schlafschuld der letzten sieben Nächte. Der Knopf steht auch am Ende des Abendchecks.",
      "Neu: Skill-Baum. Jedes Thema bekommt ein Level von Prototyp bis Mark X, aus Sitzungen, Wissensstand und „Erklär es einem Freund“.",
      "Neu: Review. Wochenrückblick mit Vergleich zur Vorwoche und eine Auswertung, wie Sport, Schlaf, Lernziel und Wasser mit deiner Abendbewertung zusammenhängen. Das ist ein Vergleich von Durchschnittswerten, kein Beweis.",
      "Neu: Zinseszins-Labor. Startbetrag, Sparrate, Zins und Laufzeit verändern, Diagramm und Endwert ändern sich sofort.",
      "Neu: Morgenbriefing oben auf Heute (Serie, Nächstes, Klausur, Projekt, Karteikarten, Hausaufgaben, Schlafschuld). Lässt sich für den Tag wegklicken.",
      "Neu: Sprachbefehle (Mehr > Werkstatt): „Was ist als Nächstes dran?“, „Status“, „250 ml Wasser getrunken“, „Fertig“, „Lernen“. Wo der Browser nicht zuhören kann, tippst du den Befehl.",
      "Neu: Fokus-Zähler. Am Ende einer Lernsitzung steht, wie oft du die App währenddessen verlassen hast.",
      "Neu: Der Tagesziel-Ring auf Heute pulsiert wie ein Reaktor, solange ein Block läuft, und wird warnrot, wenn es abends noch kein Lernen gab.",
      "Neu: Diagnose-Seite mit Version, Sync, Benachrichtigungen, Speicher und Fehlerprotokoll.",
      "Neu: Sparringspartner. Gespräche üben (Taschengeld, Schülerjob, Referat, Widerspruch) gegen eine KI. Braucht einen Server-Schlüssel und läuft erst nach Einrichtung.",
      "Neu: Live-Abgleich zwischen Geräten, sobald der Server dafür freigeschaltet ist. Bis dahin bleibt es beim Abgleich jede Minute.",
      "Neu: Der Tagesbericht für JARVIS enthält jetzt eine Liste „erfolge“ mit dem, was am Tag gut lief.",
    ],
  },
  {
    version: '1.7.0',
    date: '20.12.2026',
    items: [
      "Neu: Lern-Raster unter Woche. Die letzten 26 Wochen als Raster, jeder Tag ein Feld. Je heller, desto mehr Lernzeit (ab 5, 20, 45 und 60 Minuten). Rot sind verlorene Tage, Blau Tage mit angenommener Begründung.",
      "Neu: Kurzbefehl-Adressen. Die Adresse deiner App mit #/aktion/wasser250 am Ende trägt 250 ml Wasser ein und springt zu Heute, mit #/aktion/wasser?ml=300 eine andere Menge (1 bis 1000), mit #/aktion/mini startet sie eine Mini-Lektion. Damit lässt sich in der iOS-Kurzbefehle-App ein Knopf bauen.",
      "Geändert: Die Erinnerung „Dein Streak hängt“ hat jetzt einen Knopf, der direkt eine Mini-Lektion startet.",
    ],
  },
  {
    version: '1.6.1',
    date: '18.12.2026',
    items: [
      "Neu: Eigenes Layout für das iPad (und andere Geräte ab etwa 744 Pixel Breite). Die Navigation steht als Seitenleiste links, die Spalte ist breiter, Überschriften, Karten und Knöpfe sind größer. Auf dem iPhone ändert sich nichts.",
    ],
  },
  {
    version: '1.6.0',
    date: '17.12.2026',
    items: [
      "Neu: Seite „Routinen“ (Mehr > Routinen verwalten). Du trägst eigene Routinen ein, mit Name, Uhrzeit, Dauer, Wochentagen und einem Startdatum, optional auch einem Enddatum. Wählst du keinen Wochentag, gilt die Routine nur an dem einen Datum. Jede Routine steht dann im Plan zur eingetragenen Uhrzeit. Einen einzelnen Tag lässt du im Plan über „Streichen“ aus, die Routine selbst bleibt bestehen. Routinen geben keine Punkte und ändern nichts an Serie und Tageszielen. Sie werden mit deinen Einstellungen in die Cloud gesichert.",
    ],
  },
  {
    version: '1.5.2',
    date: '15.12.2026',
    items: [
      "Neu: Über dem Tag steht jetzt, wann zuletzt mit der Cloud abgeglichen wurde, und ein Knopf „Aktualisieren“. Er holt sofort alles, was auf einem anderen Gerät oder durch JARVIS (zum Beispiel eine Hausaufgabe oder Wasser) eingetragen wurde, und zeichnet die Ansicht neu. Das automatische Nachladen beim Zurückkehren in die App und jede Minute gab es schon. Der Knopf erscheint nur, wenn du angemeldet bist.",
    ],
  },
  {
    version: '1.5.1',
    date: '12.12.2026',
    items: [
      "Geändert: Ein Spiel ist kein Training. Heißt der Eintrag zum Beispiel „Handball Spiele“ (auch „Spiel“, „Turnier“, „Wettkampf“), spricht die App von Spiel: Der Dialog heißt „Spiel heute“ mit „Beginn des Spiels“, „Dauer des Spiels“ und „Heute kein Spiel“, der Plan-Block zeigt „75 Min Spiel“, und der Startknopf heißt „Spiel starten“. Die Beschriftungen wechseln schon beim Auswählen oder Tippen des Namens. Für alle anderen Einträge bleibt alles wie bisher.",
    ],
  },
  {
    version: '1.5.0',
    date: '11.12.2026',
    items: [
      "Neu (Schalter, standardmäßig aus): „Nachrichten des Tages“ im Abendcheck. Unter Mehr > Ton und Name einschalten. Dann zeigt der Abendcheck vor dem Gebet bis zu fünf Schlagzeilen von tagesschau.de mit Uhrzeit, dem Teaser-Text der Tagesschau und einem Link zur Meldung. Es ist keine eigene Zusammenfassung, sondern der Text, den die Tagesschau selbst liefert. Ohne Internet oder bei einem Fehler siehst du einen Hinweis und machst normal weiter. Der Abendcheck bleibt unverändert, solange der Schalter aus ist.",
    ],
  },
  {
    version: '1.4.2',
    date: '10.12.2026',
    items: [
      "Geändert: Lernen und Lesen fallen heute nicht mehr aus dem Plan, nur weil die Abendcheck-Richtzeit vorbei ist. Sind sie noch offen, rutschen sie dahinter (bis 23:55), und der Abendcheck verschiebt sich nach hinten. Für spätere Tage und kurz vor Mitternacht gilt weiter die alte Regel („Passt heute nicht mehr“, Verteilung auf die nächsten Tage).",
    ],
  },
  {
    version: '1.4.1',
    date: '9.12.2026',
    items: [
      "Behoben: Änderungen in „Dein Tag“ (Lernen, Lesen) wurden an anderen Stellen nicht übernommen, wenn du den Block vorher über „Ändern“ bearbeitet hattest. Ursache: Der Dialog speicherte den vorausgefüllten Namen dauerhaft mit, danach überdeckte er jede neue Auswahl von Fach, Thema oder Buch. Jetzt wird nur ein wirklich geänderter Name festgehalten, und eine neue Auswahl ersetzt den alten Namen, die alte Zeit und die alte Dauer.",
    ],
  },
  {
    version: '1.4.0',
    date: '9.12.2026',
    items: [
      "Neu: „Aus Versehen gestartet“. Läuft ein Block, den du gar nicht begonnen hast (zum Beispiel Lesen), nimmt dieser Knopf unter „Fertig“ den Start zurück. Der Block ist danach wieder offen, nichts wird als erledigt gezählt.",
      "Behoben: „Freizeit“ aus „Was zuerst?“ wurde nicht zum aktuellen Block, wenn davor ein Block mit fester Uhrzeit stand (zum Beispiel Lesen um 16:00). Jetzt wird jeder bewusst gewählte Block der aktuelle.",
    ],
  },
  {
    version: '1.3.9',
    date: '9.12.2026',
    items: [
      "Behoben: „Anderes zuerst“ (Was zuerst?) wirkte bei Blöcken mit fester Uhrzeit nicht. Wenn du zum Beispiel Lernen auf 17:00 gelegt hattest und um 16:11 „Lernen“ gewählt hast, blieb alles bei 17:00. Jetzt gilt deine Wahl: Der Block beginnt sofort und ist der aktuelle Block. Hat die feste Zeit schon begonnen, ändert sich nichts.",
    ],
  },
  {
    version: '1.3.8',
    date: '9.12.2026',
    items: [
      "Behoben: Hast du bei Lernen oder Lesen erst über „Ändern“ eine Uhrzeit gesetzt und später in der Auswahl eine neue eingetragen, blieb die alte Zeit stehen (zum Beispiel oben in der Leiste 11:35 statt 17:00). Jetzt gilt immer die zuletzt eingetragene Zeit. Ein geänderter Name bleibt dabei erhalten.",
    ],
  },
  {
    version: '1.3.7',
    date: '7.12.2026',
    items: [
      "Neu: Gestern nachtragen. Auf der Heute-Seite im Bereich „Selten gebraucht“ (Karte „Gestern nachtragen“) trägst du für den Vortag nach: Lernzeit, Wasser, Aufgaben mit echter Uhrzeit (auch nach Mitternacht) und den Abendcheck. Punkte gibt es wie sonst.",
      "Rettest du einen als verpasst gezählten Tag, etwa mit 5 Minuten Lernzeit oder einer angenommenen Begründung, nimmt die App die Folgen zurück: die „Tag verpasst“-Meldung, die Strafe für heute und den Wiedereinstieg. Das geht nur für gestern, nicht für ältere Tage. Die Lernzeit lässt sich jetzt auch bei heute und gestern mit Streak-Punkten nachholen, wenn der Tag vorher unter 5 Minuten lag.",
    ],
  },
  {
    version: '1.3.6',
    date: '7.12.2026',
    items: [
      "Neu: Tagesende. Wenn du nach Mitternacht noch wach bist, kannst du unter Mehr > Zeiten einstellen, wann dein Tag endet („Der Tag endet um“: Mitternacht, 01:00 bis 04:00). Bis dahin gehört alles noch zum Vortag: Abendcheck, Lernen, Abhaken, Wasser und Gute Taten. Der neue Tag beginnt erst zur eingestellten Uhrzeit, und der Vortag zählt erst dann als abgeschlossen.",
      "Standardmäßig bleibt alles wie bisher (Mitternacht). Nach Mitternacht erscheinen Uhrzeiten ganz normal, zum Beispiel 00:30. Unter „Tag endet um“ 03:00 wird eine frühe Aufstehzeit vor 03:00 dem alten Tag zugerechnet, stell es deshalb nicht höher als nötig ein.",
    ],
  },
  {
    version: '1.3.5',
    date: '5.12.2026',
    items: [
      "Neu: Lernzeit korrigieren. Wenn du vergessen hast, die Zeit anzuhalten, und plötzlich 5 Stunden eingetragen sind: Tippe oben auf die Flamme (Streak) und dann auf „Lernzeit heute korrigieren“, oder im Abendcheck auf die kleine Uhr neben „Min gelernt“. Du trägst die echte Zeit ein (0 bis 600 Minuten), das geht für heute und die letzten 7 Tage.",
      "Was dabei passiert: Es ändert sich nur die eingetragene Zeit, damit auch Lernziel und Serie dieses Tages. Schon vergebene Punkte bleiben. Setzt du die Zeit unter 5 Minuten, zählt der Tag nicht mehr für die Serie, das steht vorher im Fenster. Der Anteil „Zukunftswissen“ wird im gleichen Verhältnis mit gekürzt.",
    ],
  },
  {
    version: '1.3.4',
    date: '5.12.2026',
    items: [
      "Neu: Zu spät gestartet? Bei Training, Selbstverteidigung, Lesen, Projekt, Ausgleich und eigenen Punkten gibt es im Hauptblock „Schon angefangen?“. Du wählst „vor 5 bis 60 Minuten“ oder eine Uhrzeit, der Block läuft dann ab diesem Beginn, und die gemessene Zeit stimmt. Läuft er schon, korrigierst du den Beginn mit „Beginn korrigieren“. Höchstens 3 Stunden zurück, nur für heute.",
      "Neu: Schon abgehakt, aber die Zeit stimmt nicht? An abgehakten Blöcken (im Tagesverlauf unter „erledigt“ und im Plan) gibt es eine kleine Uhr. Damit änderst du Beginn und Dauer. Punkte, Serie und Tagesziele bleiben dabei, wie sie sind, es ändert sich nur die eingetragene Zeit.",
      "Nicht dabei: Lernen und Hausaufgaben. Ihre Zeit kommt aus der Lernsitzung und wirkt auf Serie und Lernziel.",
    ],
  },
  {
    version: '1.3.3',
    date: '4.12.2026',
    items: [
      "Behoben: Die Wasser-Erinnerungen kamen doppelt und mit veraltetem Stand. Ursache: Zu jeder Wasser-Erinnerung schickte der Server nach 10 Minuten eine zweite, harte Nachricht, auch wenn du schon getrunken hattest, und der Text („Bisher 0,00 von 3 Litern“) stammte vom Morgen. Jetzt gibt es beim Wasser keine zweite Nachricht mehr, und der Server wird nach jeder Änderung (zum Beispiel Wasser getrunken) abgeglichen: Erledigte Erinnerungen entfallen, der Text zeigt den aktuellen Stand.",
      "Bei ausgeschaltetem „Harter Ton“ schickt der Server jetzt auch bei den anderen Erinnerungen keine zweite, harte Nachricht mehr. Fehler beim Abgleich der Erinnerungen landen im Fehlerprotokoll.",
    ],
  },
  {
    version: '1.3.2',
    date: '4.12.2026',
    items: [
      "Sicherer: Die Test-Uhr kann deine echten Daten nicht mehr gefährden. Beim Start wird auf Reste geprüft: Ein winziger Zeitversatz wird entfernt, und eine Test-Uhr, die länger als 12 Stunden an ist, wird automatisch ausgeschaltet (mit Hinweis). Deine echten Daten werden dabei nie verändert. Sonst hättest du tagelang in der Kopie gearbeitet, und alles dort wäre beim Zurücksetzen weg gewesen.",
    ],
  },
  {
    version: '1.3.1',
    date: '4.12.2026',
    items: [
      "Neu: Automatische Sicherung. Jeden Tag wird dein Stand auf diesem Gerät gesichert (die letzten 7 Tage), getrennt von deinen normalen Daten. Unter Mehr > Automatische Sicherung kannst du einen früheren Stand wiederherstellen.",
      "Vor jeder Wiederherstellung, vor „Sauber neu starten“, vor den Testdaten und vor dem Laden einer Sicherungsdatei legt die App den jetzigen Stand extra ab („Stand vor der letzten Aktion“). Es gibt also immer einen Rückweg. Ein leerer Stand wird nie als Sicherung abgelegt.",
    ],
  },
  {
    version: '1.3',
    date: '3.12.2026',
    items: [
      'Das Design ist deutlich größer und kräftiger: größere Schrift und Knöpfe, ein Hauptblock mit Farbverlauf und Fortschrittsbalken, dicke farbige Plan-Einträge, größere Reiter. Auf dem Mac liegt die Leiste links, die Inhaltsbreite ist größer.',
      'Neu: Obere Leiste auf jeder Seite mit Training, Lernen und Lesen. Grün = erledigt, orange = läuft, rot und pulsierend = noch keine Zeit eingetragen, überfällig oder verpasst. Verpasstes steht zusätzlich als rotes Band, ein Tipp führt in den Plan.',
      'Neu: Zahlen an den Reitern (offene Punkte bei Heute, Nachhol-Einträge bei Plan) und am App-Symbol auf dem Homescreen (wenn dein Gerät das erlaubt).',
      'Neu: Große Erinnerung. Wenn ein eingeplanter Block dran ist, füllt sie den ganzen Bildschirm (mit Ton und Vibration, wenn eingeschaltet): Los, in 10 Minuten nochmal oder Ändern. Beim Training kommt sie 10 Minuten vor dem Hinweg, abends für den Abendcheck. Jede Erinnerung kommt einmal pro Tag, außer du schiebst sie.',
    ],
  },
  {
    version: '1.2',
    date: '2.12.2026',
    items: [
      'Der Plan ist leerer: drei Kernaufgaben pro Tag. Lernen (Thema oder Schule), Sport, Lesen. Selbstverteidigung ist als Plan-Block aus (einschaltbar unter Mehr).',
      'Heimweg: Nach Schulschluss kommt ein Heimweg-Block (Standard 40 Minuten, einstellbar). 15:20 plus 40 ergibt 16:00 zu Hause, Dienstag 13:10 plus 40 ergibt 13:50.',
      'Hausaufgaben zählen zum Lernziel. Sie ersetzen den Themenblock ganz oder teilweise, der Tag wird dadurch nicht länger.',
      'Neu: Dein Tag. Beim Öffnen wählst du, was du heute machst: Training, Lernen und Lesen planst du mit deinen eigenen Zeiten. Beim Training trägst du Art (Handball, Gym, Boxen, MMA ...), Beginn, Dauer und Hin- und Rückweg ein, die App plant Hinweg, Training und Rückweg als Fenster und alles andere drumherum. Bei Lernen und Lesen kannst du optional auch Beginn und Dauer festlegen. Dann gibst du selbst das Go. Ohne Zeit plant die App. Bei Lernen sagst du Schule (Fach und Aufgabe) oder nächstes Thema, bei Lesen Buch und aktuelle Seite. Leere Felder zeigen „Wähle aus“, auf Heute und im Plan. Die früheren automatischen Trainingszeiten (Gym ab 19:00, Handball fest mit 20 Minuten Weg) sind aus, einschaltbar unter Mehr. Der Abendcheck fragt, wie viele Seiten du gelesen hast, und das Buch rückt entsprechend vor.',
      'Begründungen: Echte Gründe (krank, Termin, Familie, Notfall) bringen keine Strafe und keinen Ausgleich mehr, die Serie bleibt. „Zu faul“, „vergessen“, „kein Bock“ und Zeitvertreib (Zocken, YouTube, Netflix ...) werden abgelehnt und bestraft: Der Tag zählt als ausgefallen, die Serie reißt, und am nächsten Tag steht im Plan eine Strafe mit 30 Minuten Extra-Lernen (nicht änderbar, keine Punkte). Das Abarbeiten zählt als Lernzeit.',
      'Der Plan steht im Vordergrund: Auf Heute folgt direkt unter dem Hauptblock „Dein Plan heute“ (größer, mit Rahmen), schon Erledigtes ist eingeklappt, sodass das, was jetzt und gleich dran ist, oben steht. Wasser, Gute Taten, Freizeit und Co. stehen darunter unter „Weiteres für heute“ und lassen sich zuklappen. Plan ist jetzt der zweite Reiter. Auf der Plan-Seite steht der Tag zuerst, „Dein Tag“ nur oben, wenn noch etwas fehlt.',
      'Der Plan ist von dir veränderbar. Bei jedem Block (Lernen, Lesen, Training, Hausaufgaben ...) gibt es einen Stift: Name, Beginn und Dauer ändern, auf später verschieben oder für heute streichen. Mit „+ Eigener Punkt“ legst du eigene Punkte an (Zimmer aufräumen, Friseur ...).',
      'Neu: Nachholen. Eine eigene Seite (im Plan und auf Heute verlinkt) mit allem, was liegen geblieben ist oder was du auf später verschoben hast. Du kannst Einträge bearbeiten, löschen, neu anlegen, ihnen einen Tag und eine Uhrzeit geben oder sie heute einplanen. Einträge mit Tag erscheinen nur an diesem Tag.',
      'Die Auswahl nach der Schule („Was jetzt?“) und die Startseite zeigen jetzt, was für den Tag ansteht: Training, Lernen und Lesen mit Uhrzeiten, dein gewähltes Fach oder Thema und das Buch. Fehlt noch ein Training, steht dort „Eintragen“.',
      'Neu: Nachtragen. War dir etwas dran, du hast es aber nicht abgehakt (zum Beispiel Training ohne Handy)? Verpasste Blöcke haben jetzt den Knopf „Hab ich gemacht“, auf Heute, im Plan und im Feld Sport. Es wird mit den geplanten Zeiten und den Punkten eingetragen.',
      'Neu: Aufgehalten? Auf Heute trägst du ein, was dich aufhält (zum Beispiel „Esse noch“) und wie lange. Der Rest des Tages rückt um diese Zeit nach hinten. Du kannst früher fertig melden oder 10 Minuten dranhängen.',
      'Neu: Gute Taten. Trag auf Heute ein, was du Gutes getan hast (Haushalt, Zimmer aufräumen ...). Die ersten drei pro Tag geben je 10 Punkte.',
      'Sport: Gym ist jetzt der Standard. Die Joggen-Tage wurden einmalig auf Gym umgestellt (Mehr, Sport pro Wochentag). Joggen und eigener Sport bleiben wählbar.',
      'Tagesziele sind jetzt drei: Lernen, Sport, Lesen. Wasser läuft daneben weiter. Die Wochenherausforderungen Selbstverteidigung und Zukunftswissen entfallen, dafür gibt es Gute Taten. Streak (mindestens 5 Minuten Lernen) und Punkte pro Aufgabe bleiben wie sie waren.',
    ],
  },
  {
    version: '1.1',
    date: '1.12.2026',
    items: [
      'Mehrere Tabs überschreiben sich nicht mehr gegenseitig. Änderungen aus einem anderen Tab werden übernommen.',
      'Schlägt das Speichern fehl, erscheint eine rote Meldung. Fehler landen im Fehlerprotokoll unter Mehr.',
      'Sicherung: Anzeige, wann zuletzt gesichert wurde, und eine Erinnerung, wenn die letzte Sicherung älter als 7 Tage ist.',
      'Test-Uhr läuft in einer getrennten Kopie, nichts davon landet in deinen echten Daten oder in der Cloud. Die Werkzeuge sind ausgeblendet (fünfmal auf die Versionsnummer tippen).',
      'Reste früherer Simulationen lassen sich unter Mehr > Daten ansehen und nach Bestätigung entfernen.',
      'Kleine Fehler behoben: langer oder leerer Name, doppelte Meldungen, Projekt-Dauer, schmale Bildschirme, verständlichere Import-Meldungen, grüne Meldung nach Konto anlegen, Sprechen ohne Spracherkennung.',
      'Sync: Der Server vergibt die Zeit. Eine falsch gehende Handy- oder PC-Uhr überschreibt keine neueren Daten mehr, und es werden alle Einträge geholt, nicht nur die ersten 5000. Das greift, sobald die Datenbank-Migration 0003 eingespielt ist. Bis dahin läuft der Sync wie bisher.',
      'Am Ablauf von Streak, Punkten und Tageszielen hat sich nichts geändert.',
    ],
  },
  {
    version: '1.0.1',
    date: '1.12.2026',
    items: ['Helles Design als Standard (umschaltbar), eigener Sport pro Wochentag, Fokus-Ansicht, 16 fertige Lernpakete mit Quellen.'],
  },
];
export const VERSION = CHANGES[0].version;
