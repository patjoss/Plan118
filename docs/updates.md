# Updates im Programm

Plan118 sucht beim Start nach einer neuen Version. Gibt es eine, steht unten links «Update verfügbar». Installiert wird sie erst, wenn du unter «Einstellungen», «Version und Update» auf «Jetzt installieren» klickst. Unter Linux fragt das System dabei nach dem Administratorpasswort.

Klappt es nicht, zeigt Plan118 den Grund. Die neue Version lässt sich auch immer von GitHub laden und von Hand installieren, die Daten bleiben erhalten. Die Versionen 0.8.0 bis 0.10.1 melden unter Linux keine Fehler, dort braucht es diesen Weg einmal.

## Unterschrift

Jedes Paket ist ab 0.11.1 unterschrieben (Ed25519). Vor der Installation prüft Plan118, ob die Unterschrift zu genau dieser Datei und Version gehört. Passt sie nicht oder fehlt sie, wird nichts installiert.

Der öffentliche Schlüssel steht in `desktop/signatur.js`. Den geheimen hat nur der Herausgeber: Er liegt auf GitHub als Actions-Secret `PLAN118_SIGNATUR` und als Kopie an einem sicheren Ort. Ohne das Secret entsteht kein Release.

Geht der geheime Schlüssel verloren oder kommt er in falsche Hände:

1. Ein neues Paar erzeugen, siehe unten.
2. Den öffentlichen Teil in `desktop/signatur.js` und das Secret ersetzen, danach eine neue Version herausgeben.
3. Diese eine Version müssen alle von Hand installieren.

```
openssl genpkey -algorithm ed25519 -out plan118-signatur.pem
openssl pkey -in plan118-signatur.pem -pubout
```

Das ist keine Unterschrift für Windows selbst: Bei der ersten Installation warnt SmartScreen weiterhin.

## Testversionen

Eine Versionsnummer mit «-dev», zum Beispiel `1.1.0-dev.1`, ergibt «Plan118 Dev»: ein eigenes Programm mit eigenen Daten neben der normalen Version. Es aktualisiert sich nicht selbst.

## Eine neue Version herausgeben

1. Versionsnummer in `package.json` erhöhen und in `CHANGELOG.md` beschreiben, was neu ist.
2. Auf `main` bringen. GitHub testet, baut und legt den Release an, wenn alles grün ist.
