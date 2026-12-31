# Mithelfen

Danke für dein Interesse. Plan118 entsteht in der Freizeit, Antworten können darum dauern.

## Fehler melden

Beschreibe, was du gemacht hast, was du erwartet hast und was stattdessen passiert ist. Nenne die Version, sie steht im Programm unten links, und dein System.

**Keine echten Daten:** Issues sind öffentlich. Hänge keine echten Pläne, Fotos, Telefonnummern, Schlüsselstandorte oder Zugangsdaten an. Stelle den Fehler wenn möglich mit einer erfundenen Feuerwehr nach.

## Code ändern

1. Bei grösseren Änderungen zuerst ein Issue eröffnen, damit niemand vergebens arbeitet.
2. `npm ci`, dann `npm start`.
3. Vor dem Pull Request `npm run pruefen` und `npm test` laufen lassen.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `desktop/` | Hauptprogramm (Electron): Fenster, Speicherorte, Updates, Hochladen. Nur hier gibt es Zugriff auf Dateien und Zugangsdaten. |
| `src/huelle/` | Menü, Startseite, Einstellungen, Kalender, Ordner drucken, Online-Paket |
| `src/<werkzeug>/` | je ein Werkzeug: `einsatzplan`, `feuerwehrplan`, `einsatzkonzept`, `waldkarten`, `hochwasser`, `einsatzinfo` |
| `src/teile/` | gemeinsam für die Werkzeuge mit Karte: Zeichen, Kartenebenen, Grundkarten |
| `src/gemeinsam/` | gemeinsam für alles: Ablage, Felder, Listenfilter, Druck |
| `src/online/` | die Seite, die auf dem Webserver liegt |
| `test/` | `einheit/` ohne Oberfläche, `oberflaeche/` bedient das ganze Programm mit nachgebauten Diensten |

- `bauen.js` stellt aus `src/` den Ordner `web/` zusammen. `npm start` und `npm test` rufen es selbst auf.
- Jedes Werkzeug läuft in einer eigenen Seite. Was die gemeinsamen Teile von ihm brauchen, steht in seiner Datei `fuer-teile.js` und heisst dort `#werkzeug`.
- Die Oberfläche spricht nur über `Ablage.auftrag(name, …)` mit dem Hauptprogramm. Die erlaubten Aufträge stehen in `desktop/main.js`.
- Die Namen im Code sind deutsch. Ein Kommentar sagt, warum etwas so ist, nicht was die Zeile tut.
- Eine Oberflächenreihe allein: `node bauen.js --test`, dann `node test/oberflaeche/alle.js einsatzplan`, unter Linux ohne Bildschirm mit `xvfb-run -a` davor.

## Schreibweise

Beispiele und Tests verwenden immer die erfundene Feuerwehr Musterwil. Texte im Programm sind Deutsch in Schweizer Schreibweise, also «ss» statt Eszett.

Beiträge stehen unter der [AGPL-3.0](LICENSE) wie das ganze Projekt.
