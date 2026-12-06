# AGENTS.md

Kotlin Multiplatform (Compose) frontend for air-quality data, in `kmp/`. Backend: sibling repo `../modular-monolith-backend` (.NET API on http://localhost:5000).

Tooling via [mise](https://mise.jdx.dev) (`mise.toml`); run `mise install` first.

- `mise run kmp-web` – dev server on http://localhost:4200
- `mise run kmp-android` – debug APK
- `mise run kmp-device` – install and launch on a connected device
- `mise run up` – production image via docker compose (nginx on :8080, see `README.Docker.md`)

Layout: `commonMain` = API client, state and the shared Compose UI; `jsMain`/`androidMain` = entry points. See `kmp/README.md`.
