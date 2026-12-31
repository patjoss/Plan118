# Eigener Google-Zugang

**Für die normale Benutzung braucht es das nicht.** In den fertigen Versionen von Plan118 genügt «Mit Google anmelden».

Einen eigenen Zugang braucht, wer Plan118 selbst baut oder in der eigenen Google-Organisation nur eigene Zugänge erlaubt.

Google ändert die Bezeichnungen in der Konsole ab und zu. Die Schritte bleiben dieselben.

## 1. Projekt anlegen

1. Öffne <https://console.cloud.google.com/> und melde dich mit dem Konto der Feuerwehr an.
2. Lege ein neues Projekt an, zum Beispiel «Plan118». Als Organisation muss eure eigene stehen.

## 2. Drive-Schnittstelle einschalten

1. Öffne «APIs und Dienste», «Bibliothek».
2. Suche «Google Drive API» und klicke auf «Aktivieren».

## 3. Anmeldeseite einrichten

1. Öffne «Google Auth Platform» und starte die Einrichtung.
2. Name der App: «Plan118». Support-Adresse: eure eigene.
3. Zielgruppe: **Intern**. So können sich nur Personen aus eurer Organisation anmelden, und Google verlangt keine Prüfung.

Steht «Intern» nicht zur Auswahl, gehört das Projekt nicht zu eurer Organisation. Beginne dann nochmals bei Schritt 1.

## 4. Zugang für Plan118 anlegen

1. Öffne «Clients» und klicke auf «Client erstellen».
2. Anwendungstyp: **Desktop-App**. Name: «Plan118».
3. Lade die **JSON-Datei** gleich herunter. Später zeigt Google den geheimen Teil nicht mehr an.

## 5. In Plan118 verwenden

- **Nur auf dem eigenen Computer:** unter «Einstellungen», «Speicherort» den Punkt «Eigenen Google-Zugang verwenden» und dann die Datei wählen.
- **Fest eingebaut:** den Inhalt der Datei beim Bauen als Umgebungsvariable `PLAN118_GOOGLE` mitgeben, auf GitHub als Secret mit diesem Namen.

Stelle die Datei nicht öffentlich ins Internet und nicht in das Repository.

## Was Plan118 darf

Plan118 verlangt Zugriff auf das ganze Google Drive der angemeldeten Person, weil es sonst einen bestehenden gemeinsamen Ordner nicht lesen könnte. Es arbeitet nur in den Ordnern, die du wählst. Die Anmeldung und die Kopien der geladenen Dateien liegen verschlüsselt auf dem eigenen Computer. Beim Abmelden löscht Plan118 beides. Gelöschte Dateien kommen in den Papierkorb von Google Drive.
