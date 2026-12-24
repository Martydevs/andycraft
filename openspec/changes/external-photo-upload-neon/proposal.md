# Proposal

## Why

The "Subir fotos" button in Andycraft's title menu currently opens an in-menu session-only uploader (`createSessionStore` in `src/memories/uploads.ts`): photos live only in browser memory as object URLs and disappear on reload. Moving photo uploads to a dedicated, Minecraft-themed external web page backed directly by Neon (using the already-installed `@neondatabase/neon-js` client SDK) lets Andrea and André persistently upload, caption, and manage memories from any browser — including mobile — and see them on the house photo wall whenever the game opens, while locking down the Neon database for safe client-side access.

## What Changes

- **BREAKING** Replace the in-menu session-only `photos` sub-screen with a direct link on the "Subir fotos" button that opens the external upload page (`upload.html`) in a new tab (`target="_blank" rel="noopener noreferrer"`).
- Add a second Vite HTML entry point (`upload.html` with a dedicated `src/upload/` app) styled with Andycraft's Minecraft-themed CSS identity (stone-textured `.mc-btn` buttons, carved stone `ANDYCRAFT` logo, `.mc-panel`, `VT323` and `Caveat` fonts, polaroid cards, sunset-dark backdrop, and Spanish UI copy).
- Share pure UI visual assets (stone/cobble tiles, logo renderer, base CSS styles) between the game menu and `upload.html` without pulling the PlayCanvas engine runtime into the upload page bundle.
- Integrate `@neondatabase/neon-js` client-side against the existing Neon `andycraft` schema (`public.photos` and `public.photo_blobs`), configured via `VITE_NEON_AUTH_URL` and `VITE_NEON_DATA_API_URL` from `.env`:
  - Require Neon Auth email/password sign-in for uploading, editing captions/dates, and deleting photos.
  - Allow anonymous read-only (`SELECT`) access so the game's photo wall can fetch persisted memories without forcing a login screen.
  - Validate and optimize images client-side (MIME allowlist, size limit, resizing/re-encoding via canvas, SHA-256 checksum) before sending `bytea` payloads over the Neon Data API.
  - Add a Neon SQL migration to harden the database for client-side SDK use: enable Row Level Security (RLS) on `public.photos`, `public.photo_blobs`, and `public.schema_migrations`, revoke client role access to `schema_migrations`, grant minimal `SELECT` to `anonymous` and scoped CRUD to `authenticated`, add an atomic `SECURITY INVOKER` RPC for photo+blob insertion, and enforce data integrity constraints (`content_type`, `byte_size`, `sha256`, max 24 photos).
  - Lock down Neon Auth settings: disable public self-signup after account provisioning and configure `trusted_origins` for production.
- Update the in-game photo wall loader (`src/main.ts` / `src/memories/`) to fetch persisted Neon photos at startup (merged after `public/memories/memories.json`, capped at `MAX_CARDS = 24`), falling back cleanly to `memories.json` and pastel placeholders if Neon env vars are missing or the network request fails.
- Update `.gitignore` to exclude `.env` (currently untracked and unignored) and document the upload workflow, env vars, and Neon security posture in `README.md`.

## Capabilities

### New Capabilities
- `photo-upload-portal`: External Minecraft-themed web page (`upload.html`) opened in a new tab from the game menu's "Subir fotos" button, providing Neon Auth sign-in/sign-out and full polaroid photo management (upload, drag-and-drop, caption/date editing, delete, return-to-game link) in Spanish.
- `neon-photo-storage`: Client-side `@neondatabase/neon-js` data and auth layer backed by hardened Neon Postgres tables (`public.photos`, `public.photo_blobs`), RLS policies, atomic RPC upload, client-side image optimization/validation, and Neon Auth lockdown.
- `memory-photo-wall`: In-game photo wall integration that loads persisted photos from Neon via anonymous read-only access, merges them with `public/memories/memories.json`, enforces the 24-card wall cap, and falls back gracefully when offline or unconfigured.

### Modified Capabilities
None (no existing specs exist under `openspec/specs/`).

## Impact

- **Build & Config**: New `vite.config.ts` for multi-page build (`index.html`, `upload.html`); `.gitignore` updated to ignore `.env`; `.env.example` verified (no secret keys exposed to client — only public `VITE_NEON_AUTH_URL` and `VITE_NEON_DATA_API_URL`); `src/vite-env.d.ts` typed for Neon env vars.
- **UI & Assets**: `src/ui/menu.ts` updated to turn "Subir fotos" into an external-tab link and remove the in-menu `photos` screen; CSS extracted/shared in `src/ui/style.css` (or `src/ui/theme.css`); PlayCanvas-free tile/logo helper extracted from `src/world/atlas.ts` and `src/ui/title-logo.ts` so `upload.html` does not bundle PlayCanvas.
- **Memories & Storage**: New `src/neon/` module (typed client factory, bytea codec, image optimizer, photo repository); `src/memories/manifest.ts`, `src/memories/photo-wall.ts`, and `src/main.ts` updated to load remote Neon photos (and handle `blob`/object URL cleanup); `src/memories/uploads.ts` retired or repurposed for shared caption/date constants.
- **Neon Database & Auth** (`andycraft` project, `tiny-waterfall-96358784`):
  - Current `development` branch (`br-crimson-dust-b51a0y9u`) has Data API enabled and Neon Auth enabled, while `production` (`br-old-fire-b5icvqc6`) still has Data API disabled.
  - Both branches currently have **RLS disabled**, zero policies, `allow_sign_up: true`, and full grants for `authenticated` including on `public.schema_migrations`. Applying the hardening migration and auth lockdown is mandatory before exposing the app.
- **Dependencies**: Uses already-installed `@neondatabase/neon-js` (`^0.9.0-beta`). No new runtime dependencies required.
- **Documentation**: `README.md` updated to describe the external upload page, Neon setup, and security configuration.
