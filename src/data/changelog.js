// Kurze Änderungsnotizen pro Version. Neueste zuerst. Wird unter Mehr > Was ist neu angezeigt.
export const CHANGES = [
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
