# Nextcloud Music for LG webOS

An independent music player for LG Smart TVs, using your own Nextcloud music library via HTTPS WebDAV. No streaming proxy, additional server service or native toolchain required.

**Version:** 0.5.0 · **Tested on:** LG G5 · **License:** MIT

[Deutsche Anleitung](README.de.md)

## Screenshot

![Nextcloud Music on LG G5](screenshots/player.jpg)

## Features

- Browse folders, albums, artists and tracks, with local search and alphabet filters.
- MP3 playback, ID3 metadata, embedded and folder artwork, shuffle and repeat.
- Local IndexedDB library index and lazy-loaded cover thumbnails.
- Favorites, playlists, listening history and an editable playback queue.
- Fullscreen player and configurable automatic OLED-friendly black screen.
- Resume the last track and position; restore the last sidebar view on startup.
- Optional MusicBrainz / Cover Art Archive lookup, with confirmed artwork upload to Nextcloud.

## Requirements

- LG webOS television with Developer Mode enabled; LG G5 is the tested model. Other models are not yet verified.
- A reachable Nextcloud instance with a trusted HTTPS certificate.
- A dedicated revocable Nextcloud app password, or QR login via Nextcloud Login Flow v2.
- webOS CLI for building the package and a compatible installation tool, such as [webOS Dev Manager](https://github.com/webosbrew/dev-manager-desktop).

The current app interface is in German.

## Build and install

Clone or obtain this project's source, then run the following from the repository root:

```sh
ares-package .
```

Install the resulting `de.rosiak.nextcloudmusic_0.5.0_all.ipk` using webOS Dev Manager on a TV with Developer Mode enabled. The QR login modules are bundled; no separate Gallery project is required. A prebuilt IPK package is available on the [Releases page](../../releases/latest).

For details on Developer Mode, see [LG's webOS TV developer documentation](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app).

## First use

1. Open **Verbindung** (connection), enter your Nextcloud HTTPS base URL and connect using QR login or an app password.
2. Set **Musik-Stammordner** (music root, default `/Music`) to your music folder.
3. Open **Alben** (albums) and choose **Bibliothek scannen** (scan library). Subsequent scans reuse unchanged metadata where possible.
4. Browse your library and select a track. The **Player** settings control automatic OLED mode, resume and opt-in external artwork lookup.

## Architecture and limitations

This is a standalone HTML/CSS/JavaScript application. Music is retrieved via WebDAV and decoded using Web Audio. MP3 files are fully downloaded before playback, not streamed; the compressed file limit is 32 MiB and the track loading timeout is 90 seconds. Decoded PCM can require substantially more memory. Audio output is stereo on the tested LG G5. No claim of discrete surround support.

The library index is limited to 20,000 tracks and 5,000 folders. Favorites, playlists, history and resume data are local to the TV, not synced to Nextcloud. Resume is user initiated; the complete previous queue is not restored. The OLED mode displays a black app surface without switching off the panel in hardware. The application requires compatible Web Audio, browser networking and WebDAV behavior; other TV models and server configurations may differ.

## Privacy and security

Use a dedicated app password. Remembered credentials are stored unencrypted in localStorage, if explicitly enabled. The app has no separate PIN. External artwork lookup is disabled by default; requested searches disclose album/artist names to MusicBrainz, and selected images are downloaded from Cover Art Archive without Nextcloud credentials. Confirmed JPEG uploads use a dedicated album folder, a directory check and a conditional PUT; the server must honor the precondition for overwrite protection. MP3 tags are never modified. See [SECURITY.md](SECURITY.md).

## Tests and contributions

```sh
node --test tests/*.test.cjs
```

Unit tests cover audio state, metadata, library behavior, collections, resume and cover upload safeguards. They do not replace real TV tests. Feedback and focused contributions are welcome; please remove private data from reports. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License and credits

[MIT](LICENSE). The bundled QR encoder is derived from Kazuhiko Arase's QRCode for JavaScript; its separate MIT notice is retained in [LICENSE-QR.txt](LICENSE-QR.txt).

This is an independent community project, not an official Nextcloud or LG application. No guaranteed support is provided.
