# Security

## Scope

This is an independent, community-developed webOS client. It is not affiliated with Nextcloud or LG. Use a dedicated, revocable Nextcloud app password and a trusted HTTPS server.

If you discover a security issue, please use GitHub's private vulnerability reporting feature if enabled. Otherwise, request a private contact channel through a minimal public issue. Never include credentials, login-flow tokens, personal server URLs, private file names, or sensitive logs in public issues.

## Local data

Remembering the login is optional. If enabled, the server URL, username and app password are stored unencrypted in the app's localStorage on the television. The app does not offer a separate PIN or encrypted credential store. Do not enable this option on a shared or untrusted device. Logging out removes the local login but does not revoke the server-side app password; revoke it in Nextcloud when necessary.

The music index and thumbnail cache reside locally in IndexedDB. Favorites, playlists, history, resume and view preferences are stored locally. Clearing the music index does not delete the music files or necessarily clear other preferences.

## External cover lookup

Disabled by default. On explicit request the app sends album and artist names to MusicBrainz and retrieves the selected artwork from Cover Art Archive. Nextcloud credentials are not included in those external requests. Saving a cover requires confirmation, a matching dedicated album folder, and a conditional WebDAV PUT. Server support for HTTP preconditions is required for the overwrite protection. The app does not modify MP3 tags.

## Supported versions

The maintained baseline is v0.5.0. There is no guaranteed support or response time. Please include the app version, TV model and webOS version in reports, after removing private information.
