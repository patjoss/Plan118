# Online-Seite einrichten

Plan118 macht aus den veröffentlichten Plänen eine Webseite fürs Handy, geschützt mit einem Kennwort. Du brauchst nur etwas Platz bei einem Webhosting, keine Datenbank.

![Online in den Einstellungen](bilder/online-einrichten.webp)

1. «Einstellungen», «Online» öffnen.
2. **Kennwort:** Den Vorschlag nehmen oder ein eigenes setzen, mindestens 16 Zeichen und ohne Name der Feuerwehr, Ortschaft, Postleitzahl oder 118. Alle benutzen dasselbe.
3. **Inhalt:** «Alles», «Ohne Dossiers» oder «Ohne Kontakte». Einsatzkonzepte und Waldbrandkarten kommen auf Wunsch dazu.
4. **Webserver verbinden:** Server, Benutzername, Passwort und Verzeichnis aus den Zugangsdaten deines Hostings eintragen, dazu die Adresse der Seite.
5. «Verbindung prüfen», danach «Jetzt hochladen».

Ab jetzt lädt Plan118 nach jedem Veröffentlichen von selbst hoch, was sich geändert hat. Unten im Menü steht, ob online alles aktuell ist.

## Ohne Verbindung zum Webserver

«Paket erstellen» macht ein ZIP. Entpacken und alles auf den Webserver laden. Die Anleitung dazu liegt im ZIP.

## Sicherheit

- Die Pläne sind verschlüsselt, bevor sie deinen Computer verlassen. Der Webserver sieht nur unlesbare Dateien.
- Wer das Kennwort hat, sieht alles. Gib es getrennt vom Link weiter und wechsle es, wenn jemand die Feuerwehr verlässt.
- Die Seite muss mit https beginnen.
- Plan118 legt eine «.htaccess» auf den Webserver: immer https, keine Liste der Dateien, kein Einbetten in fremde Seiten. Das geht nur, wenn die Adresse der Seite eingetragen ist. Eine eigene «.htaccess» bleibt, wie sie ist.
- Schütze jedes Handy mit einer Bildschirmsperre. Geht eines verloren, wechsle das Kennwort.

**Siehe auch:** [Online-Seite am Handy benutzen](online-nutzen.md)
