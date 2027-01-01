# AGENTS.md

Nx monorepo with an React + Ionic React/Capacitor frontend for air-quality data. The backend lives in the sibling repo `../modular-monolith-backend` (.NET API on http://localhost:5000).

## Setup & commands

Tooling is managed by [mise](https://mise.jdx.dev) (`mise.toml`, Node 24 and Bun 1.5.0); run `mise install` first. Node stays the runtime; Bun is the package manager.

- `mise run install` – `bun install --frozen-lockfile`
- `mise run start` – serve the `shell` app (`nx serve shell`)
- `mise run start:local` / `start:remote` – serve `shell` against `localhost:5000` or `api.ignaciokoestner.de` (sets `VITE_API_BASE_URL`; plain `start` defaults to local in dev)
- `mise run build` – production build of `shell`
- `mise run test` – all tests (Vitest via Nx)
- `mise run mutate` – Stryker mutation tests for `hopper` (`bunx nx mutate hopper`); HTML report in `reports/mutation/hopper`
- `mise run lint` – ESLint for all projects (excludes `open-api`)
- `mise run format` – Prettier (v2) over the repo
- `mise run openapi` – regenerate `libs/open-api` from `swagger.json`
- `mise run mobile:build` / `android:sync` / `android:run` / `android:open` – mobile build and Android (needs the Android SDK)
- `mise run up` – dev container via docker compose

For a single project use `bunx nx test <project>` / `bunx nx lint <project>`. Use `bun run test`, never `bun test`.

## Layout

- `apps/shell` – main web app; `apps/shell-mobile` – Capacitor/Android wrapper; `apps/bevy-game` – Rust/Bevy 3D desert puzzle game (`Sunward`); `*-e2e` – Cypress
- `libs/air-quality` – air-quality feature (routes, `data`, `state`, `ui`)
- `libs/repositories` – repositories feature (`data`, `ui`)
- `libs/shared` – shared UI components and directives
- `libs/open-api` – **generated** API client; do not edit by hand
- `tools/ai-migrations` – notes for migrations (e.g. Vitest 4)

## Conventions

- State lives in React hooks/context (`libs/air-quality/src/state`); the API client is `typescript-fetch`. Prefer function components and hooks.
- Styling: Tailwind 4 + Ionic React.
- Import across libs via their path aliases from `tsconfig.base.json`, and respect Nx module-boundary lint rules.
- To update the API client: refresh `swagger.json` from the running backend's Swagger, then `mise run openapi`, and commit the regenerated output.
- Run `mise run lint` and `mise run test` before finishing a change.
