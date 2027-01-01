# Sicherheit

Hast du eine Sicherheitslücke gefunden? Bitte melde sie vertraulich über «Security» → «Report a vulnerability» auf GitHub und nicht als öffentliches Issue. Ohne Konto bei GitHub geht es per Mail an info@plan118.ch. Plan118 wird in der Freizeit gepflegt, eine Antwort kann darum etwas dauern.

## So ist Plan118 geschützt

- Die Oberfläche hat keinen Zugriff auf das Betriebssystem. Sie kann nur eine feste Liste von Aufträgen erteilen und lädt keinen Code aus dem Internet.
- Passwörter auf dem Gerät und die Google-Anmeldung sind mit dem Schlüsselbund des Betriebssystems verschlüsselt. Fehlt dieser, gelten sie nur bis zum Schliessen des Programms.
- Kopien aus Google Drive und WebDAV sowie Änderungen, die noch hochgeladen werden, liegen auf dem Computer verschlüsselt (AES-256-GCM). Der Schlüssel liegt im Schlüsselbund. Fehlt dieser, gelten Kopien nur bis zum Schliessen, und wartende Änderungen liegen bis zum Hochladen unverschlüsselt da, damit ein Absturz nichts löscht. Beim Abmelden löscht Plan118 die Kopien.
- Das Kennwort der Online-Seite und der Zugang zum Webserver gelten für alle und liegen im Arbeitsordner. Mit einem Kennwort der Organisation sind sie dort verschlüsselt (AES-256-GCM, PBKDF2 mit 600'000 Runden), ohne sind sie lesbar. Jeder Computer merkt sich das Kennwort im Schlüsselbund.
- Das Kennwort der Organisation hält Plan118 geschlossen, verschlüsselt aber die Pläne nicht. Wer den Arbeitsordner öffnen kann, kann sie lesen und das Kennwort zurücksetzen. Die Zugangsdaten gehen dabei verloren, lesbar werden sie nicht.
- Zugänge zu Kartendiensten, die für alle gelten, liegen im Arbeitsordner. Wer ihn öffnen kann, kann sie lesen.
- Das Online-Paket ist verschlüsselt, bevor es das Gerät verlässt (AES-256-GCM, Schlüssel aus dem Kennwort mit PBKDF2 und 600'000 Runden). Der Schutz ist so gut wie das Kennwort. Kurze und naheliegende lehnt Plan118 ab.
- Wer auf der Online-Seite angemeldet bleibt, hat den Schlüssel im Browser. Er lässt sich dort benutzen, aber nicht auslesen, und verfällt nach 180 Tagen ohne Nutzung. Wer ein entsperrtes Gerät in der Hand hat, sieht die Pläne trotzdem.
- Zum Webserver geht es nur verschlüsselt, über SFTP oder FTPS. Bei SFTP bestätigst du den Schlüssel des Servers, bevor das Passwort hingeht.
- Updates sind unterschrieben (Ed25519). Passt die Unterschrift nicht, wird nichts installiert.

## Welche Versionen Korrekturen bekommen

Nur die neuste. Plan118 meldet beim Start, wenn es eine gibt.
