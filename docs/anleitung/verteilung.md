# Durch die IT verteilen

Für Städte und Gemeinden, die Programme zentral installieren, zum Beispiel mit Intune und dem PSAppDeployToolkit. Die IT gibt den Speicherort vor, die Benutzer richten nichts ein.

## Vorbereiten

1. Ein Netzlaufwerk wählen, auf das alle zugreifen, die mit Plan118 arbeiten. Wer Pläne bearbeitet, braucht Schreibrecht.
2. Dort einen Ordner für Plan118 festlegen, zum Beispiel `\\server\feuerwehr\Plan118`. Der Ordner darüber muss schon bestehen.
3. Am besten den Netzwerkpfad nehmen statt eines Laufwerkbuchstabens. Er gilt für alle gleich.

## Still installieren

```
Plan118-1.0.0-Windows.exe /S /allusers /SPEICHERORT="\\server\feuerwehr\Plan118" /UPDATES=aus
```

| Schalter | Wirkung |
| --- | --- |
| `/S` | Ohne Fenster und Rückfragen. Gross geschrieben. |
| `/allusers` | Für alle Benutzer, nach «Programme». Braucht Administratorrechte und ist bei Intune als «System» nötig. |
| `/SPEICHERORT="…"` | Gemeinsamer Ordner. Plan118 legt darin «Arbeitsordner» und «Veröffentlicht» an. |
| `/ARBEITSORDNER="…"` und `/VEROEFFENTLICHUNGSORDNER="…"` | Statt des Speicherorts, wenn die beiden Ordner an verschiedenen Orten liegen. Nur zusammen. |
| `/UPDATES=aus` | Plan118 sucht nicht selbst nach Updates, die IT verteilt neue Versionen. |

Im PSAppDeployToolkit (Version 4):

```
Start-ADTProcess -FilePath 'Plan118-1.0.0-Windows.exe' -ArgumentList '/S /allusers /SPEICHERORT="\\server\feuerwehr\Plan118" /UPDATES=aus'
```

Wieder entfernen: `"C:\Program Files\Plan118\Uninstall Plan118.exe" /S /allusers`. Die Pläne auf dem Netzlaufwerk bleiben.

## Der erste Start

1. Der erste Benutzer trägt Name, Logo und Ortschaften der Feuerwehr ein. Dabei entstehen die Ordner auf dem Netzlaufwerk, nicht schon bei der Installation.
2. Alle weiteren geben nur noch ihren Namen an.

Am einfachsten öffnet jemand von der Feuerwehr Plan118 zuerst, bevor es an alle geht.

## Vorgaben später ändern

Die Schalter stehen danach in der Registrierung unter `HKLM\Software\Plan118\Vorgaben`, als Text mit den Namen `Speicherort`, `Arbeitsordner`, `Veroeffentlichungsordner` und `Updates`. Ändert die IT einen Wert, gilt er beim nächsten Start. Pfade dürfen Variablen wie `%OneDrive%` enthalten. Benutzer können den vorgegebenen Speicherort in Plan118 nicht wechseln.

Unter Linux stehen dieselben Namen in `/etc/plan118/vorgaben.json`:

```
{ "Speicherort": "/mnt/feuerwehr/Plan118", "Updates": "aus" }
```

## Neue Versionen

Die neue Version mit demselben Befehl darüber installieren, auf allen Computern etwa gleichzeitig. Hat jemand schon eine neuere, zeigen die anderen oben einen gelben Hinweis. Ändert eine neue Version die Form der Daten, können ältere nicht mehr speichern, aber weiterhin ansehen und drucken.

> Plan118 ist für Windows noch nicht signiert. Sperrt euer Schutzprogramm unbekannte Programme, braucht es eine Freigabe durch die IT.

## Lizenz

Der [Lizenzschlüssel](lizenz.md) muss nicht mitverteilt werden. Er liegt im Arbeitsordner: Eine Person trägt ihn ein, dann gilt er auf jedem Computer.

**Siehe auch:** [Speicherort](speicherort.md), [Updates](updates.md)
