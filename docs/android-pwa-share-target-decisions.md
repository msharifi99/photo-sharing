# Android PWA Share Target Decisions

This file records the shared understanding for adding Android share-sheet support to Share Photo.

## Goal

Users should be able to share one photo from any Android app that exposes the system share button, select `Share Photo`, and have the receiver page show the photo with as little interaction as the platform allows.

## Agreed Decisions

- Use a PWA share target for v1 instead of a native Android app.
- Target private use on Android with Chrome-installed PWAs.
- Install the PWA through the HTTPS Cloudflare Tunnel URL.
- Keep the app private; no public app store publishing is required.
- Keep the existing sender page and upload history.
- Add a separate settings page for photo server configuration.
- Direct PWA launch should open `/sender`.
- The sender page should link to settings.
- The receiver should normally also be opened through the Cloudflare Tunnel URL.
- The default photo server is the installed origin.
- The app may be served below `/share-image`; links, manifest paths, service worker scope, and API calls should preserve that prefix.
- Settings may override the photo server URL.
- Sender uploads, sender receiver-status checks, receiver image loading, and receiver WebSocket listening should all use the configured photo server.
- Sharing should be fire-and-forget after setup.
- A share action may briefly open a minimal handler page because Android/Chrome controls that behavior.
- On successful shared upload, the handler should try to close the app and then fall back to `/sender`.
- If no upload URL is configured, use the installed origin first.
- If upload fails, show a minimal graceful failure with retry and settings options.
- Do not add auth for now.
- Do not add a local retry/offline queue for v1.
- Accept one image at a time.
- Advertise common image types only: JPEG, PNG, GIF, and WebP.
- Use `Share Photo` as the installed app and share-sheet label.

## Architecture

The PWA manifest declares a `share_target` that accepts an image file via `POST /share-target`. The service worker intercepts that POST, stores the shared file temporarily in browser cache storage, and redirects to the minimal `/share-target` page. That page reads the temporary file, uploads it to `${configuredServerUrl}/api/upload`, and then closes or returns to `/sender`.

The current server upload flow stays the source of truth:

Android share sheet -> PWA share target -> `POST /api/upload` -> WebSocket broadcast -> receiver displays `/latest`.

## Known Constraints

- This depends on the PWA being installed from a secure HTTPS origin.
- Plain LAN HTTP is not the intended install path.
- Android/Chrome may still briefly show the handler page during share processing.
- If a configured upload URL is unreachable or blocked by the browser, sharing fails gracefully.
