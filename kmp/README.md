# Kotlin Multiplatform port

Port of the Angular app (https://ignaciokoestner.de). Run from the repo root with JDK 21 (`mise install`).

- `mise run kmp-web` – dev server on http://localhost:4200 (Kotlin/JS, Compose Multiplatform)
- `mise run kmp-android` – debug APK
- `mise run kmp-device` – install and launch on a connected device

Layout: `commonMain` = API client, state and the whole Compose UI (`App.kt`, `Charts.kt`), `jsMain` = web entry point, `androidMain` = Android entry point.

Known gaps vs the old Angular app: charts are simple Compose Canvas drawings, not ApexCharts; no per-page URLs on the web.
