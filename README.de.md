# Nextcloud Music für LG webOS

[English README](README.md)

Ein unabhängiger MP3-Player für LG Smart-TVs mit Zugriff auf die eigene Nextcloud-Musiksammlung über HTTPS und WebDAV. Kein zusätzlicher Serverdienst erforderlich.

## Screenshot

![Nextcloud Music auf dem LG G5](screenshots/player.jpg)

## Installation

Voraussetzungen: LG-TV mit Developer Mode, webOS CLI (für den Paketbau) oder webOS Dev Manager (für die Installation), eine erreichbare Nextcloud mit vertrauenswürdigem HTTPS-Zertifikat.

```sh
ares-package .
```

Die erzeugte Datei `de.rosiak.nextcloudmusic_0.5.0_all.ipk` über webOS Dev Manager installieren. Die QR-Anmeldekomponenten sind bereits enthalten; ein separates Gallery-Repository ist nicht erforderlich. Keine Deinstallation einer vorhandenen App nötig, sofern ein Update akzeptiert wird.

Unter **Verbindung** Nextcloud-Adresse eintragen und per QR-Login oder separatem App-Passwort anmelden. Musik-Stammordner auswählen (Standard: /Music), anschließend unter **Alben** die Bibliothek scannen.

## Funktionen

- Ordner-, Album-, Interpreten- und Titelansicht, lokale Suche und A–Z-Filter.
- MP3-Wiedergabe, ID3-Metadaten und Albumcover; Shuffle und Repeat.
- Lokaler Index und Vorschaubilder in IndexedDB.
- Favoriten, Wiedergabelisten, Verlauf und bearbeitbare Wiedergabewarteschlange.
- Vollbildplayer, manueller und automatischer OLED-Schonmodus.
- Wiedergabe fortsetzen und letzte Hauptansicht wiederherstellen.
- Optionale MusicBrainz-/Cover-Art-Archive-Suche; nach Bestätigung Speicherung als cover.jpg in Nextcloud.

## Grenzen und Datenschutz

Die Oberfläche ist derzeit deutschsprachig. Praxistests erfolgten auf einem LG G5; andere Modelle sind nicht ausdrücklich bestätigt. Stereo über Web Audio, kein Streaming: MP3-Dateien werden vor dem Abspielen vollständig geladen und decodiert (maximal 32 MiB komprimiert, 90 Sekunden Lade-Timeout). Lange Dateien können viel RAM beanspruchen. Der Index ist auf 20.000 Titel und 5.000 Ordner begrenzt. Favoriten, Listen und Verlauf werden nicht mit Nextcloud synchronisiert.

Der OLED-Modus zeichnet eine schwarze App-Oberfläche, schaltet das Panel aber nicht hardwareseitig ab. Fortsetzen startet erst nach Bestätigung; die komplette frühere Warteschlange, Unterordner und Suchfilter werden nicht wiederhergestellt.

Anmeldung optional lokal und unverschlüsselt gespeichert. Separates widerrufbares Nextcloud-App-Passwort verwenden. Externe Cover-Suche standardmäßig aus; nur Album- und Interpretenname werden bei der Suche an die öffentlichen Dienste übermittelt. Upload mit Bestätigung, Ordnerprüfung und HTTP-Vorbedingung gegen Überschreiben. Keine Änderung an MP3-Tags.

Weitere Hinweise: [SECURITY.md](SECURITY.md). Tests: `node --test tests/*.test.cjs`. MIT-Lizenz, QR-Fremdcode siehe [LICENSE-QR.txt](LICENSE-QR.txt). Unabhängiges Projekt, nicht mit LG oder Nextcloud verbunden.
