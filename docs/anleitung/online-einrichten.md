# Online-Seite einrichten

Plan118 macht aus den veröffentlichten Plänen eine Webseite fürs Handy, geschützt mit einem Kennwort. Du brauchst nur etwas Platz bei einem Webhosting, keine Datenbank.

![Online in den Einstellungen](bilder/online-einrichten.webp)

1. «Einstellungen», «Online» öffnen.
2. **Kennwort:** Den Vorschlag nehmen oder ein eigenes setzen, mindestens 16 Zeichen und ohne Name der Feuerwehr, Ortschaft, Postleitzahl oder 118. Alle benutzen dasselbe.
3. **Inhalt:** «Alles», «Ohne Dossiers» oder «Ohne Kontakte». Einsatzkonzepte und Waldbrandkarten kommen auf Wunsch dazu.
4. **Webserver verbinden:** Server, Benutzername, Passwort und Verzeichnis aus den Zugangsdaten deines Hostings eintragen, dazu die Adresse der Seite.
5. «Verbindung prüfen», danach zuoberst «Jetzt hochladen».

Kennwort, Zugang zum Webserver und LAGORIS gelten für alle, die mit Plan118 arbeiten. Ist jemand in den Ferien, lädt jede andere Person mit demselben Kennwort hoch. Die Angaben liegen im Arbeitsordner, verschlüsselt mit dem [Kennwort der Organisation](kennwort.md). Ohne dieses Kennwort sind sie dort lesbar.

> Nimm beim Hosting einen eigenen Benutzer, der nur in das Verzeichnis der Online-Seite kommt.

Steht oben «Für alle übernehmen», liegen die Angaben noch von einer früheren Version nur auf einem Computer. Klicke an dem Computer darauf, der bisher hochgeladen hat.

Mit «Nach dem Veröffentlichen automatisch aktualisieren» lädt Plan118 nach jedem Veröffentlichen von selbst hoch, was sich geändert hat. Der Schalter gilt für alle: Hochgeladen wird an dem Computer, an dem jemand veröffentlicht. Unten im Menü steht, ob online alles aktuell ist.

## Schnittstelle für LAGORIS

Benutzt ihr die Einsatzführung [LAGORIS](https://lagoris.ch), holt sie das Dossier von selbst, sobald jemand einen Einsatz an der Adresse eines Einsatzplans eröffnet.

1. Die Online-Seite muss auf dem Webserver liegen und ihre Adresse eingetragen sein.
2. «LAGORIS einrichten» und «Passwort erstellen» anklicken. Plan118 lädt die Seite nochmals hoch.
3. Adresse und Passwort kopieren und in LAGORIS unter «Admin», «Module», «Plan118» eintragen.

> Das Passwort steht nur dieses eine Mal da. Braucht ihr es nochmals, klickt auf «Neues Passwort erstellen» und tragt das neue in LAGORIS ein. Das bisherige gilt dann nicht mehr.

Das Passwort gilt für alle, die hochladen, und liegt bei den Zugangsdaten im Arbeitsordner. Es ist ein anderes als das Kennwort der Seite, öffnet aber dieselben Dateien samt Kontakten. Gib es nur LAGORIS. Setzt ihr ein neues Kennwort für die Seite, läuft LAGORIS weiter. Hat jemand Fremdes das Passwort gesehen, wechselt beides.

Bei «Ohne Dossiers» erhält LAGORIS nur den Einsatzplan.

## Ohne Verbindung zum Webserver

«Paket erstellen» macht ein ZIP. Entpacken und alles auf den Webserver laden. Die Anleitung dazu liegt im ZIP.

## Sicherheit

- Die Pläne sind verschlüsselt, bevor sie deinen Computer verlassen. Der Webserver sieht nur unlesbare Dateien.
- Wer das Kennwort hat, sieht alles. Gib es getrennt vom Link weiter und wechsle es, wenn jemand die Feuerwehr verlässt.
- Die Seite muss mit https beginnen.
- Plan118 legt eine «.htaccess» auf den Webserver: immer https, keine Liste der Dateien, kein Einbetten in fremde Seiten. Das geht nur, wenn die Adresse der Seite eingetragen ist. Eine eigene «.htaccess» bleibt, wie sie ist.
- Schütze jedes Handy mit einer Bildschirmsperre. Geht eines verloren, wechsle das Kennwort.

**Siehe auch:** [Online-Seite am Handy benutzen](online-nutzen.md)
