# Kotlin Multiplatform port

Port of the Angular app (https://ignaciokoestner.de). Run from the repo root with JDK 21 (`mise install`).

- `mise run kmp-web` – dev server on http://localhost:4200 (Kotlin/JS + Compose HTML, Tailwind classes via CDN, ApexCharts via CDN)
- `mise run kmp-android` – debug APK (needs an Android SDK; not verified)

Layout: `commonMain` = API client + state (shared), `jsMain` = web UI (`web/`), `androidMain` = Compose UI.

Known gaps vs Angular: Flowbite JS is replaced by hand-written toggles, Tailwind comes from the CDN (no build), Android only has a minimal screen.
