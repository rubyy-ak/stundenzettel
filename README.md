# Stundenzettel

Programm für Mac und Windows, das monatliche Stundenzettel pro Mitarbeiter erstellt. Die gesetzlichen Feiertage aller Bundesländer sind automatisch eingetragen. Es läuft ohne Internet, alle Daten bleiben auf dem eigenen Computer.

![Monatsansicht](docs/monat.png)

## Herunterladen

Unter [Releases](https://github.com/rubyy-ak/stundenzettel/releases/latest) gibt es die Datei für Mac (Apple-Chip) und Windows. Java ist schon enthalten.

- Mac: `Stundenzettel-Mac.dmg` öffnen und das Programm in den Ordner „Programme“ ziehen
- Windows: `Stundenzettel-Windows.zip` entpacken und darin `Stundenzettel.exe` starten

Das Programm ist nicht bei Apple oder Microsoft registriert, deshalb kommt beim ersten Start eine Warnung:

- Mac: Systemeinstellungen, Datenschutz & Sicherheit, „Dennoch öffnen“
- Windows: „Weitere Informationen“, dann „Trotzdem ausführen“

## Funktionen

- Feiertage je Bundesland, auch für kommende Jahre, dazu eigene betriebsfreie Tage
- Regelarbeitszeiten für einen oder alle Mitarbeiter auf einmal eintragen
- Urlaub und Krankheit als Zeitraum, Feiertage darin zählen nicht mit
- Hinweise bei zu kurzer Pause oder mehr als 10 Stunden Arbeitszeit
- PDF mit Logo und Anschrift des Arbeitgebers, eine Seite pro Mitarbeiter, unten Datum und Unterschrift für Arbeitnehmer und Arbeitgeber
- Archiv mit allen Monaten und den erstellten PDFs
- Konten mit E-Mail-Adresse und Passwort, jedes Konto sieht nur seine eigenen Daten

## Konto und Daten

Konten gelten nur auf dem Computer, auf dem sie angelegt wurden. Es werden keine E-Mails verschickt. Wer das Passwort vergisst, braucht den Wiederherstellungscode, der beim Erstellen des Kontos angezeigt wird.

Passwörter werden nur als BCrypt-Prüfsumme gespeichert. Die Datenbank selbst ist nicht verschlüsselt, dafür ist die Festplattenverschlüsselung des Computers da (FileVault oder BitLocker). „Sicherung speichern“ legt eine unverschlüsselte Datei in den Ordner Downloads, mit der die Daten auf einen anderen Computer umziehen können.

## Entwickeln

Voraussetzungen: Java 25, für die Tests der Oberfläche Node.js 24

```bash
./gradlew bootRun
```

Danach http://localhost:8080 öffnen. Tests ausführen:

```bash
./gradlew test
```

```bash
node --test src/test/js/test.js
```

## Programm bauen

```bash
./gradlew programm
```

Das Ergebnis liegt in `build/programm`. Bei einem Versions-Tag wie `v1.0.0` baut GitHub die Downloads für Mac und Windows und testet sie vorher.

## Technik

- Backend: Java 25, Spring Boot 4, Spring Security, H2, JUnit
- PDF: OpenHTMLtoPDF mit der Schrift Liberation Sans
- Programmfenster: JavaFX, verpackt mit jpackage
- Oberfläche: HTML, CSS und JavaScript ohne Framework
