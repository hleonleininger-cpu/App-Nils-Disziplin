// Läuft einmal im Hauptprozess, bevor die Testprozesse starten: alle Tests laufen in der Zeitzone der App (Berlin),
// unabhängig vom Rechner. So zeigen Sommer-/Winterzeit-Tests dasselbe auf jedem System.
export default function setup() {
  process.env.TZ = 'Europe/Berlin';
}
