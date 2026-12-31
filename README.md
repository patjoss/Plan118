<p align="center"><img src="docs/bilder/titel.webp" alt="Plan118, Einsatzplanung für Schweizer Feuerwehren" width="100%"></p>

<p align="center">
<a href="https://github.com/patjoss/Plan118/actions/workflows/bauen.yml"><img src="https://github.com/patjoss/Plan118/actions/workflows/bauen.yml/badge.svg" alt="Tests"></a>
</p>

<p align="center"><a href="#installieren">Installieren</a> · <a href="#die-werkzeuge">Werkzeuge</a> · <a href="#so-arbeitet-ihr-zusammen">Zusammenarbeit</a> · <a href="#häufige-fragen">Fragen</a> · <a href="#entwickeln">Entwickeln</a> · <a href="https://plan118.ch">plan118.ch</a></p>

Plan118 erstellt Einsatzpläne, Feuerwehrpläne, Einsatzkonzepte, Waldbrandkarten, Hochwasserpläne und Einsatzinformationen, die alle gleich aussehen. Du suchst die Adresse, setzt die Zeichen auf die amtliche Karte und veröffentlichst das PDF. Name, Logo und Farbe sind die eurer Feuerwehr.

Einen Server braucht es nicht. Die Daten liegen in eurem eigenen Ordner oder in eurem Google Drive.

> [!NOTE]
> Privates Projekt, kein offizieller Dienst und keine Alarmierung. Prüft jeden Plan, bevor ihr ihn einsetzt.

![Startseite mit dem Stand aller Pläne](docs/bilder/startseite.webp)

## Die Werkzeuge

### Einsatzplan

Das Wichtigste zu einem Objekt auf einem A4-Blatt, mit Sofortmassnahmen, Situationsplan und Kontakten.

- Adresse suchen, die Karte springt hin. Weitere Adressen desselben Objekts findet die Suche auch. Gebäudedaten kommen auf Wunsch aus dem Gebäuderegister des Bundes.
- Zeichen auf die Karte ziehen, die Legende entsteht von selbst.
- Hydranten aus eurem WFS-Dienst oder aus einer Datei. Jede Quelle gilt für eine oder mehrere Ortschaften, alle laufen unter einem Schalter.
- Photovoltaik-Anlagen aus dem Verzeichnis des Bundes werden vorgeschlagen.
- Sofortmassnahmen, Hinweise, Kontakte und mehr sind Bausteine: mit einem Klick dazu oder weg. Auf dem Plan steht nur, was es braucht.
- Eine gemeinsame Kontaktliste: Eine Nummer einmal ändern, dann gilt sie in allen Plänen. Ortschaft und Bemerkung dazu bleiben intern.
- Gebäude, Tiefgarage oder Bach anklicken und markieren, unterirdische Gebäude einblenden. Bäche und Flüsse gibt es für die ganze Schweiz, Gebäude bisher für den Kanton Zürich.
- Amtliche Vermessung in Farbe oder hell, für die ganze Schweiz. Parzellennummern lassen sich im Kanton Zürich ausblenden, damit die Karte ruhig bleibt. Die Karte lässt sich auch für viele Pläne auf einmal umstellen.
- Fotos, Dokumente und das Leitungskataster für Wasser und Abwasser kommen dazu. Plan118 macht daraus ein einziges Dossier. Das Leitungskataster öffnest du auch einzeln.
- Liste mit Filtern und Gruppen. Mehrere Pläne auf einmal wählen, umstellen, drucken und veröffentlichen.
- Übersicht aller Pläne als PDF und Excel, auch für Feuerwehrpläne, Konzepte, Waldbrandkarten und Einsatzinformationen. Suche und Filter gelten mit.
- Schlüsselquittungen beim Schlüsselrohr ablegen oder gleich selbst erstellen, mit dem Logo der Organisation. Sie bleiben intern.

![Einsatzplan mit Karte und Zeichen](docs/bilder/einsatzplan.webp)

![Amtliche Vermessung farbig und hell](docs/bilder/vermessung.webp)

![Angaben mit Bausteinen](docs/bilder/angaben.webp)

![Übersicht der Einsatzpläne als PDF und als Excel](docs/bilder/uebersicht.webp)

### Feuerwehrplan

Detailpläne im Format A3: Schadenplatzorganisation, Wassertransport, Absperrungen.

- Gehört immer zu einem Einsatzplan und übernimmt Nummer, Adresse und Zeichen.
- Funkkanäle für Feuerwehr, Polizei, Sanität und weitere, Abschnitte davon getrennt.
- Zu jedem Zeichen wählst du, auf welchen Blättern es zu sehen ist.
- Signale, Umleitungen, Sperrungen und Zeichen für Bühne, Zelt oder Stand, wenn ein Anlass geplant wird.
- Rechnet für Leitungen Länge, Anzahl Schläuche, Höhe und Druck.
- Mehrere Blätter pro Objekt, mit Freigabe im Plankopf.

![Feuerwehrplan mit Transportleitung](docs/bilder/feuerwehrplan.webp)

### Einsatzkonzept

Konzepte für wiederkehrende Ereignisse, zum Beispiel eine Ölsperre.

- Aus Bausteinen zusammengesetzt, die du mit der Maus ordnest. Die Vorschau läuft mit, ein Klick darauf öffnet die richtige Stelle.
- Text sieht beim Schreiben schon aus wie auf dem Blatt.
- Karteneditor wie in einem Zeichenprogramm: Zeichen auf die Karte ziehen, mehrere wählen, vergrössern, drehen, ausrichten und kopieren. Mit dem Mausrad gehst du nahe heran, ohne dass sich der gedruckte Ausschnitt ändert.
- Funkkanäle und Telefonnummern stehen einmal in den Stammdaten und gelten überall.
- Phasen von Gelb bis Rot mit Auslösern und Massnahmen, wie beim Hochwasser.
- Gilt für ein Objekt, eine Strasse, eine Ortschaft, einen Fluss, einen Punkt oder das ganze Gebiet. Mit Einsatzplänen verknüpft, steht das Konzept immer aktuell in deren Dossier. Hat ein Einsatzplan noch offene Änderungen, veröffentlichst du ihn mit einem Klick gleich mit.
- Vorlage «Merkblatt» für alles, was auf eine Seite gehört, zum Beispiel das Vorgehen bei einem Brandmeldealarm. Die Schrift wird so gross wie möglich.
- Freigabe mit Version, jede veröffentlichte Fassung bleibt im Archiv.

![Einsatzkonzept mit Vorschau](docs/bilder/einsatzkonzept.webp)

![Karteneditor mit Zeichen und Hilfslinien](docs/bilder/karteneditor.webp)

### Waldbrandkarte

Karten für den Einsatz im Wald: Welcher Weg trägt welches Fahrzeug?

- Wege auf der Karte anklicken und einteilen, vom Tanklöschfahrzeug bis «nicht befahrbar». Die Kategorien legt ihr selbst fest. Ein Weg lässt sich an jeder Stelle teilen.
- Zufahrten, Wasserbezug, Wendeplätze und Landeplätze einzeichnen. Sie gelten für alle Karten.
- BORS-Führungsraster mit 1 km, 100 m oder 20 m, Suche nach Rasterfeldern.
- Als Waldbrand- oder reine Befahrbarkeitskarte ins Einsatzkonzept einfügen, mit oder ohne Plankopf, Legende und Raster.
- PDF von A4 bis A0, auf Wunsch zum Falten eingeteilt und mit Lageangaben für Karten-Apps.

![Waldbrandkarte mit eingeteilten Wegen](docs/bilder/waldbrandkarte.webp)

### Hochwasserplan

Der Einsatzplan Hochwasser für eine Gemeinde, aufgebaut nach dem Leitfaden des Kantons Zürich.

- Gemeinde wählen. Plan118 lädt Wassertiefen, Fliesswege, Bäche, Gebäude und Schwachstellen aus den offenen Daten des Kantons.
- Vorschläge prüfen: Wo tritt der Bach über, welche Schule, welches Heim, welche Tiefgarage steht im Wasser, auch bei Starkregen? Ein «Ja» legt Auftrag und Schutzgut an. Die Vorschläge folgen sich wie auf einem Rundgang durchs Gebiet.
- Eigene Punkte aus Erfahrung setzen, und Plan118 sucht die mögliche Ursache. Was am gleichen Ort liegt, erledigst du mit einer Massnahme.
- Massnahmen je Phase aus Bausteinen, die du an deine Organisation anpasst: bei Gelb beobachten, bei Orange sperren, bei Rot evakuieren.
- Für den Workshop: Liste zum Ankreuzen und Karte mit allen Vorschlägen drucken.
- Aufträge mit Phase, Posten, Fotos, Personal und Material. Die Liste zeigt sie nach Phase oder Nummer. Plan118 zählt zusammen, was es braucht, und vergleicht es mit eurem Bestand.
- Interventionskarte und Schutzgüterkarte bis A0, Ablauf, Auftragsblätter, Mittel und Meldeweg. Als Ordner mit Register, als ZIP oder online.
- Im Einsatz wählst du die Phase und löst Aufträge aus, der Verlauf schreibt sich mit.

Die Daten gibt es bisher nur für den Kanton Zürich. Die Vorschläge kommen aus Modellkarten und ersetzen keine Begehung.

![Hochwasserplan mit Vorschlägen auf der Karte](docs/bilder/hochwasser.webp)

![Interventionskarte Hochwasser](docs/bilder/interventionskarte.webp)

### Pläne aus vorhandenen Dokumenten

Einsatzkonzepte, Einsatzpläne, Feuerwehrpläne und Einsatzinformationen musst du nicht abtippen.

- «Importieren» gibt dir eine Vorlage mit Anleitung. Lade sie mit deinem PDF oder Word bei deiner KI hoch, dort wird sie ausgefüllt.
- Die fertige Datei liest du in Plan118 ein. Es zeigt dir, was hineinkommt und was fehlt, und legt einen Entwurf an.
- Vergleiche den Entwurf immer mit dem Dokument. Veröffentlicht wird nichts von selbst.

Die Vorlage enthält Funkkanäle und Namen von Kontakten aus deinen Stammdaten, aber keine Telefonnummern. Was du mit ihr bei deiner KI hochlädst, entscheidest du.

### Einsatzinformation

Strassensperrungen und andere befristete Hinweise, die alle kennen müssen.

- Sperrung oder temporäre Einbahn auf der Karte zeichnen. Ort und betroffene Einsatzpläne trägt Plan118 ein.
- Bewilligung, Signalisationsplan und andere Dokumente gleich dazu ablegen.
- Fürs Mail ein gestalteter Text mit Karte zum Einfügen, dazu PDF und Kalenderdatei als Anhang.
- Steht im Kalender und auf der Online-Seite, solange sie gilt.

![Einsatzinformation zu einer Strassensperrung, fertig fürs Mail](docs/bilder/einsatzinfo.webp)

### Ordner drucken

Für alle, die ihre Pläne auch auf Papier im Fahrzeug haben.

- Ein PDF mit Deckblatt, Inhaltsverzeichnis und Registern aus Einsatzplänen, Feuerwehrplänen und Einsatzkonzepten, auf Wunsch auch Waldbrandkarten und Hochwasserpläne. Bei mehreren Ortschaften steht jede im Verzeichnis für sich. Gilt ein Dossier für eine Ortschaft, kommen nur die Pläne und Konzepte von dort hinein, einzelne lassen sich ab- oder dazuwählen.
- Ein Dossier pro Ortschaft oder Thema, darunter beliebig viele Ordner, zum Beispiel für TLF, KLF und Zentrale. Jeder wird für sich gedruckt und aktualisiert.
- Oder nur mit ausgewählten Plänen: in der Liste der Einsatzpläne markieren und «Dossier erstellen», oder in einem Fenster mit Suche und Filter wählen.
- Konzepte und Feuerwehrpläne, die schon im Dossier eines Einsatzplans stecken, kommen nicht doppelt.
- Verweise zwischen Plänen am gleichen Ort und verknüpften Konzepten, im PDF zum Anklicken, auf Papier mit Register und Nummer.
- Beim nächsten Mal auf Wunsch nur die geänderten Blätter, dazu eine Liste, was hinein und was heraus muss.
- Plan118 merkt sich, welcher Stand im Ordner liegt, sobald du ihn als eingelegt bestätigst. Auch ein alter Ordner lässt sich nachführen: seinen Stand wählen oder ein Datum eingeben.

![Ordner drucken: Deckblatt, Verzeichnis, Verweise und Änderungen](docs/bilder/ordner.webp)

### Offene Punkte

Alle Pläne, bei denen noch etwas fehlt, auf einer Seite: nicht veröffentlicht, Prüfung fällig, Auftrag offen, Zugang nicht eingezeichnet und so weiter. Ein Klick auf einen Punkt zeigt nur die Pläne, die ihn haben. Sie stehen nach Ortschaft und Lage, damit du Nachbarn nacheinander erledigst.

![Offene Punkte über alle Pläne](docs/bilder/offen.webp)

### Kalender

Aufträge mit Termin, Hinweise, die ablaufen, und Pläne, die geprüft werden müssen, stehen in einem Kalender. Ein Klick öffnet den Plan.

![Kalender mit Aufträgen und befristeten Hinweisen](docs/bilder/kalender.webp)

### Am Handy und online

- **Online-Paket:** Plan118 macht aus den veröffentlichten Plänen eine Webseite als ZIP. Entpacken, auf einen beliebigen Webserver laden, fertig. Es braucht weder PHP noch Datenbank. Die Karte dort ist die schnelle Basiskarte von swisstopo. Auf Knopfdruck kommt die amtliche Vermessung in Farbe, mit Hausnummern und den markierten Gebäuden.
- **Teilen:** Jeder Plan hat einen Link zum Weiterleiten und einen QR-Code zum Abfotografieren. Zum Öffnen braucht es das Kennwort der Seite.
- **In der Nähe:** Ein Tipp zeigt den eigenen Standort, rund 120 m Umgebung und die zehn nächsten Pläne mit ihrer Distanz. Der Standort bleibt auf dem Gerät, nur die Karte rundum kommt wie sonst von swisstopo.
- **Standort im Wald:** In jeder Waldbrandkarte zeigt ein Tipp, wo man steht, und gross das Planquadrat aus dem BORS-Raster zum Durchgeben am Funk. Das geht auch ohne Empfang.
- **Direkt auf den Webserver:** Mit einer Verbindung über SFTP oder FTPS lädt Plan118 die Seite selbst hoch, auf Wunsch nach jedem Veröffentlichen von selbst im Hintergrund. Unten im Menü steht, ob online alles aktuell ist. Hochgeladen wird nur, was sich geändert hat. Das Passwort bleibt verschlüsselt auf dem eigenen Computer, unverschlüsseltes FTP gibt es nicht.
- **Kurz und übersichtlich:** eine Liste und eine Karte mit allen Einsatzplänen, dazu pro Plan eine gut lesbare Seite. Dossier, Feuerwehrplan und Dokumente öffnen sich dort mit einem Klick, am Computer als ganze Seiten mit allen Dokumenten daneben. Einsatzkonzepte und Waldbrandkarten kommen auf Wunsch dazu, mit eigenem Piktogramm an der Stelle, die du wählst. Piktogramm und Farbe sind wählbar, Gewässer, Strassen und Gebäude lassen sich hervorheben, auch mehrere zusammen.
- **Mit Kennwort verschlüsselt:** Die Pläne sind schon im ZIP verschlüsselt (AES-256) und öffnen sich erst im Browser. Der Webserver sieht nur unlesbare Dateien. Die Seite braucht https.
- **Als App, auch ohne Internet:** Die Seite lässt sich als «Plan118» installieren. Auf Knopfdruck kommen alle Pläne verschlüsselt aufs Gerät. Nach dem Hochladen eines neuen Pakets holt die App beim nächsten Öffnen nur, was sich geändert hat.
- **Markdown:** Einsatzkonzepte lassen sich als Markdown herunterladen, zum Beispiel für ein Wiki.

![Online-Seite am Handy: Anmeldung, Liste, Karte und Einsatzplan](docs/bilder/online.webp)

![Einsatzplan online am Computer: Angaben links, Karte rechts](docs/bilder/online-computer.webp)

![Einsatzkonzept online am Computer: links die Kapitel, rechts Karte und Text](docs/bilder/online-konzept.webp)

### Einstellungen

Nach Themen geordnet, mit einer Suche. Jede Karte zeigt gleich, was eingestellt ist, und ob es für alle gilt oder nur für diesen Computer.

![Übersicht der Einstellungen](docs/bilder/einstellungen.webp)

### Hell oder dunkel

Das Programm gibt es hell, dunkel oder wie das System. Karten und PDF bleiben hell, damit sie aussehen wie auf Papier.

![Startseite im dunklen Modus](docs/bilder/dunkel.webp)

### Karten des Bundes

Oberflächenabfluss, Gas- und Stromleitungen, Notfalltreffpunkte, Luftfahrthindernisse und weitere öffentliche Karten schaltest du in den Einstellungen einzeln ein. Dazu kommen eure eigenen Ebenen aus WMS, WMTS, WFS, GeoPackage oder GeoJSON.

## Das kommt heraus

![Vier PDF: Einsatzplan, Feuerwehrplan, Einsatzkonzept und Waldbrandkarte](docs/bilder/pdf.webp)

Alle Bilder zeigen die erfundene Feuerwehr Musterwil. Objekte, Namen und die Einteilung der Wege sind Beispiele, nur der Kartenhintergrund ist echt.

## Anleitung

In Plan118 öffnet «Anleitung» links im Menü oder die Taste F1 auf jeder Seite gleich das passende Thema, mit Bildern, Suche und als PDF. Dieselbe Anleitung steht hier: **[Anleitung zu Plan118](docs/anleitung/README.md)**.

![Die Anleitung neben dem Einsatzplan](docs/bilder/anleitung.webp)

## Installieren

Die Dateien liegen beim [neusten Release](https://github.com/patjoss/Plan118/releases/latest), unten bei «Assets».

| System | Datei |
| --- | --- |
| Windows | `Plan118-…-Windows.exe` |
| Debian, Ubuntu | `Plan118.deb` |
| Fedora, openSUSE | `Plan118.rpm` |

Die Windows-Datei ist noch nicht signiert, darum warnt Windows beim Installieren. Mit «Weitere Informationen» und «Trotzdem ausführen» geht es weiter.

Beim ersten Start fragt Plan118 nach Name, Logo, Speicherort und Ortschaften. Wer später dazukommt, wählt nur noch den gemeinsamen Speicherort.

In einer Stadt oder Gemeinde kann die IT Plan118 still installieren und den Speicherort vorgeben, zum Beispiel mit Intune: [Durch die IT verteilen](docs/anleitung/verteilung.md).

## So arbeitet ihr zusammen

**Speicherort.** Im gewählten Ordner entsteht «Plan118» mit zwei Ordnern: «Arbeitsordner» für Pläne, Fotos und Einstellungen, «Veröffentlicht» für die fertigen PDF. Beide lassen sich später wechseln. Plan118 fragt dann, ob der bisherige Inhalt mitkommt.

| Speicherort | So geht es |
| --- | --- |
| Google Drive | In Plan118 «Mit Google anmelden». Plan118 sieht danach dieselben Ordner wie das angemeldete Konto. |
| Netzlaufwerk oder lokaler Ordner | Ordner wählen. |
| Nextcloud, ownCloud, NAS (WebDAV) | «WebDAV direkt» wählen, Adresse, Benutzername und Kennwort eintragen. Bei Nextcloud am besten ein App-Passwort. Die Adresse muss mit `https://` beginnen. |
| OneDrive, Dropbox | Den Ordner wählen, den das Programm des Anbieters abgleicht. |

**Speichern.** Änderungen speichert Plan118 von selbst, zuerst auf diesem Computer. Zu Google Drive oder WebDAV gehen sie danach im Hintergrund. Auch beim Veröffentlichen wartest du nur, bis das PDF erstellt ist. Unten im Menü steht, ob alles hochgeladen ist. Das PDF im Ordner «Veröffentlicht» ändert sich erst mit «Veröffentlichen». «PDF öffnen» in der Liste zeigt es direkt im Programm. In jedem Editor stehen «PDF ansehen» und «Veröffentlichen» oben rechts. «Veröffentlichen» ist grau, solange sich seit dem letzten Mal nichts geändert hat.

**Nummern.** Jede Plannummer gibt es nur einmal, Plan118 reserviert sie beim Anlegen. Der Standard ist `{PLZ}-{NR:4}`, zum Beispiel `8953-0007`, die Form ist einstellbar. Kommt durch ein verspätetes Abgleichprogramm trotzdem eine Nummer doppelt vor, bleiben beide Pläne erhalten. Veröffentlichen geht erst wieder, wenn einer eine neue Nummer hat.

**Gleichzeitig am selben Plan.** Hat jemand anderes den Plan inzwischen geändert, meldet Plan118 das und überschreibt nichts.

## Häufige Fragen

<details><summary><b>Was kostet Plan118?</b></summary><br>Nichts. Plan118 ist freie Software mit allen Funktionen. Auf den Ausdrucken steht klein «Erstellt mit Plan118 · plan118.ch». Wer das Projekt unterstützt und eine <a href="https://plan118.ch/#preis">Lizenz für die Feuerwehr</a> kauft, druckt ohne diesen Hinweis.</details>

<details><summary><b>Wo liegen unsere Daten?</b></summary><br>Nur an dem Speicherort, den ihr wählt. Einen Server von Plan118 gibt es nicht. Für Karten, Adressen, Gebäudedaten und Höhen fragt das Programm die Dienste des Bundes und der Kartenanbieter ab. Diese sehen dabei den Kartenausschnitt oder die gesuchte Adresse.</details>

<details><summary><b>Geht es ohne Internet?</b></summary><br>Pläne in einem lokalen Ordner lassen sich öffnen. Für Karten und Adressen braucht es Internet, für Google Drive und WebDAV ebenfalls. Fällt die Verbindung während der Arbeit aus, bleibt der offene Plan bearbeitbar, und Plan118 lädt die Änderungen später hoch.</details>

<details><summary><b>Gibt es Plan118 für Mac?</b></summary><br>Noch nicht. Zuerst kommen Windows und Linux.</details>

<details><summary><b>Ist das ein offizielles Programm?</b></summary><br>Nein. Plan118 ist ein privates Projekt, kein offizieller Dienst und keine Alarmierung. Es gibt keine Gewähr und keinen Anspruch auf Support. Prüft jeden Plan, bevor ihr ihn einsetzt.</details>

## Mithelfen

Fehler und Ideen gehören in die [Issues](https://github.com/patjoss/Plan118/issues). Bitte keine echten Pläne, Telefonnummern oder Zugangsdaten anhängen, alles dort ist öffentlich. Mehr steht in [CONTRIBUTING.md](CONTRIBUTING.md). Sicherheitslücken bitte vertraulich melden, siehe [SECURITY.md](SECURITY.md).

## Entwickeln

```sh
npm ci
npm start        # aus dem Quellcode starten
npm test         # Tests, unter Linux ohne Bildschirm mit xvfb-run
npm run pruefen  # Regeln und Format prüfen (ESLint, Prettier)
npm run formatieren
npm run paket    # Installationsdateien in ausgabe/
```

| Ordner | Inhalt |
| --- | --- |
| `desktop/` | Zugriff auf Dateien, Google Drive, WebDAV und den Webserver |
| `src/huelle/` | Startseite, Einrichtung und Einstellungen |
| `src/gemeinsam/` | Ablage, Speichern und Helfer für die Oberfläche, für alle Werkzeuge |
| `src/einsatzplan/`, `src/feuerwehrplan/`, `src/einsatzkonzept/`, `src/waldkarten/`, `src/hochwasser/`, `src/einsatzinfo/` | die Werkzeuge |
| `src/online/` | Seite fürs Handy und fürs Online-Paket |
| `src/teile/` | Teile, die mehrere Werkzeuge brauchen: Grundkarten, Kartenebenen, Zeichen, Führungsraster |
| `test/` | Tests der Einzelteile und der ganzen Oberfläche |

Jedes Werkzeug startet in `main.js`. Was mehrere Dateien ändern, steht in `zustand.js`. Was die gemeinsamen Teile vom Werkzeug brauchen, gibt `fuer-teile.js` weiter. `bauen.js` setzt daraus mit esbuild die Oberfläche in `web/` zusammen.

Neue Versionen und Updates: [docs/updates.md](docs/updates.md). Was sich geändert hat: [CHANGELOG.md](CHANGELOG.md).

Selbst gebaute Fassungen brauchen für Google Drive einen [eigenen Google-Zugang](docs/google-einrichten.md). Die Texte der Anleitung liegen in `docs/anleitung`, `bauen.js` nimmt sie ins Programm. Die Bilder machen `docs/bilder.js` und `docs/titelbild.js`.

## Quellen und Lizenz

Autor: Patrick Joss. Quellcode: [AGPL-3.0](LICENSE). Alle Funktionen sind frei. Auf den Ausdrucken steht klein «Erstellt mit Plan118 · plan118.ch», mit einer [Lizenz](docs/anleitung/lizenz.md) für die Feuerwehr fällt der Hinweis weg.

Piktogramme: nach FKS/VKF, für Plan118 gezeichnet. Hochwasser: Aufbau nach dem Leitfaden «Einsatzplan Hochwasser» des AWEL, Daten aus den offenen Daten (OGD) des Kantons Zürich, Zeichen für Plan118 gezeichnet. Karten: swisstopo, Kantone, OpenStreetMap-Mitwirkende (Kacheln: Swiss OpenStreetMap Association). Schriften: Barlow und Liberation Sans (OFL). Die Lizenzen der verwendeten Bibliotheken liegen dem Programm als `LIZENZEN.txt` bei.
