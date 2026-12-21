# Nachtplan Disziplin-App (Stand 21.12.2026, von der JARVIS-Zentrale)

Die Zentrale führt diesen Plan. Fragen an sie stehen im Nachtbericht unter "Fragen"; Antworten landen hier.

Stand: `jarvis-api` v1 ist auf main, deployt, Migration 0006 ausgeführt. Mit dem echten Geheimnis noch nicht getestet.

Reihenfolge, je Nacht ein Paket, mit Tests und Build:
1. `jarvis-api` härten: Tests für jede Aktion samt Fehlerfällen, Trockenlauf, Wiederholungsschutz, Audit ohne Inhalte. Vertrag v1 nicht brechen.
2. Gleichzeitige Bearbeitung auf zwei Geräten: Wasser darf sich nicht gegenseitig überschreiben (README "Bekannte Lücken"). Ohne neue Migration; braucht es eine, als Frage melden.
3. Sync und Login gegen die simulierte Datenbank um Randfälle erweitern (offline, Konflikte, abgelaufene Sitzung).
4. Fehleranzeige und Diagnose-Seite: verständliche Meldungen, wenn Server oder Funktion fehlt.
5. Bedienung auf iPhone und iPad prüfen und kleine Mängel beheben, README "Bekannte Lücken" nachführen.

Nur mit Masters eigenem Ja: Push oder Merge auf main, Deployment, Migration, neue Abhängigkeiten, Kosten (z. B. Sparringspartner mit API-Schlüssel).
