# Design

## Context

See `proposal.md` for motivation and scope. The current repository is a single-page Vite 8 + TypeScript 6 + PlayCanvas 2.22 app (`index.html`, `src/main.ts`, no `vite.config.ts`) with:

- An in-menu session-only uploader (`src/memories/uploads.ts` + `photos` screen in `src/ui/menu.ts`).
- A house photo wall (`src/memories/manifest.ts`, `src/memories/memories.ts`, `src/memories/photo-wall.ts`, `src/memories/polaroid.ts`) displaying 12–24 polaroids using `fetch(url)` → `createImageBitmap(blob, { resizeWidth: 512, ... })`.
- A Minecraft-themed UI (`src/ui/style.css`) driven by `--btn-stone` generated from `atlasTile(TILE.stone)` (`src/ui/title-logo.ts` → `src/world/atlas.ts`). Currently `src/world/atlas.ts` imports `playcanvas` directly, so any page importing `title-logo.ts` would pull the PlayCanvas runtime into its bundle.
- `@neondatabase/neon-js` (`^0.9.0-beta`) installed in `package.json`, exporting `createClient` with `BetterAuthVanillaAdapter` (default) and `SupabaseAuthAdapter`.
- `.env` contains `VITE_NEON_AUTH_URL` and `VITE_NEON_DATA_API_URL` (pointing to the `development` branch, quoted — note Vite strips quotes automatically). `.gitignore` does **not** currently exclude `.env`.

### Observed Neon Project State (`andycraft` / `tiny-waterfall-96358784`)

| Branch | Branch ID | Data API | Neon Auth | Tables | RLS | Policies | `authenticated` grants | `anonymous` grants |
|---|---|---|---|---|---|---|---|---|
| `development` | `br-crimson-dust-b51a0y9u` | **enabled** (`db_anon_role: anonymous`, `db_schemas: ["public"]`) | enabled (`allow_sign_up: true`, `allow_localhost: true`, `trusted_origins: []`) | `photos`, `photo_blobs`, `schema_migrations` (0 rows) | **false** | none | Full CRUD on all 3 tables (incl. `schema_migrations`!) | none |
| `production` | `br-old-fire-b5icvqc6` | **disabled** | enabled (`allow_sign_up: true`, `allow_localhost: true`, `trusted_origins: []`) | `photos`, `photo_blobs`, `schema_migrations` (0 rows) | **false** | none | none (Data API off) | none |

Existing schema (`001_init.sql`):
- `public.photos`: `id uuid PK DEFAULT gen_random_uuid()`, `title text NOT NULL CHECK (1..120)`, `caption text NOT NULL DEFAULT ''`, `note text NOT NULL DEFAULT ''`, `taken_on date NULL`, `frame_x/y/z/ry real NULL CHECK (all or none)`, `sort_order integer NOT NULL DEFAULT 0`, `created_at timestamptz NOT NULL DEFAULT now()`.
- `public.photo_blobs`: `photo_id uuid PK FK -> photos(id) ON DELETE CASCADE`, `content_type text NOT NULL`, `byte_size integer NOT NULL`, `sha256 text NOT NULL`, `data bytea NOT NULL`.
- `public.schema_migrations`: `name`, `applied_at`.
- Private S3 storage bucket `recuerdos` exists, but has no backend presigner in a pure client-side app.

## Goals / Non-Goals

**Goals:**
- Keep the architecture 100% static / client-side using `@neondatabase/neon-js` + Vite multi-page build (`index.html` + `upload.html`).
- Ensure `upload.html` reuses Andycraft's exact Minecraft visual identity without bundling PlayCanvas.
- Harden Neon Postgres (RLS, minimal grants, atomic RPC, constraints) and Neon Auth (`allow_sign_up: false` after user setup, `trusted_origins`) so public exposure of `VITE_NEON_AUTH_URL` and `VITE_NEON_DATA_API_URL` is safe.
- Reuse the existing `public.photos` and `public.photo_blobs` schema cleanly via a forward-only SQL migration.
- Keep game startup resilient when Neon is unconfigured, slow, or unreachable.

**Non-Goals:**
- Adding a backend API server, serverless functions, or S3 presigning proxy.
- Migrating storage from `public.photo_blobs` to the private `recuerdos` S3 bucket (requires server-side credentials/presigning).
- In-game authentication UI or in-game photo uploading.
- Changing the 3D scene, polaroid shader/layout, or `public/memories/memories.json` format.
- Supporting multi-tenant user accounts or per-user photo albums (this is a shared gift album for Andrea and André).

## Decisions

### 1. Multi-page Vite build (`upload.html`) instead of SPA routing or separate repo
- **Decision**: Add `vite.config.ts` with `build.rollupOptions.input` defining `main: resolve(__dirname, 'index.html')` and `upload: resolve(__dirname, 'upload.html')`. The menu's "Subir fotos" element becomes an `<a class="mc-btn wide menu-link" href="./upload.html" target="_blank" rel="noopener noreferrer">Subir fotos</a>` (retaining click audio via the existing `[data-action]` or link listener).
- **Rationale**: Same deployment artifact (`dist/index.html` and `dist/upload.html`), shared `.env`, shared CSS variables and assets, zero hosting rewrite rules required (works on Netlify, Vercel, GitHub Pages, or `vite preview`), and relative `./upload.html` works even under a subpath.
- **Alternatives considered**: Separate repo (duplicates CSS/theme/env and requires two deployments); hash-based SPA route inside `index.html` (violates "web page outside the game" and forces loading PlayCanvas/Ammo just to upload a photo).

### 2. Extract PlayCanvas-free pixel-texture helpers for shared theming
- **Decision**: Move pure canvas texture painting (`ATLAS_TILES`, `TILE_PX`, `TILE`, `paintAtlas`) out of `src/world/atlas.ts` into a pure module `src/world/atlas-paint.ts` (zero `playcanvas` imports). `src/world/atlas.ts` re-exports from it and keeps `createBlockMaterials`. `src/ui/title-logo.ts` imports `atlas-paint.ts` instead of `atlas.ts`. Share base Minecraft UI CSS custom properties and `.mc-btn`, `.mc-panel`, `.thumb`, logo, and typography styles between `index.html` and `upload.html` via a shared stylesheet `src/ui/mc-theme.css` imported by both `src/ui/style.css` and `src/upload/upload.css`.
- **Rationale**: `upload.html` renders the exact carved stone `ANDYCRAFT` logo and exact stone-tiled `.mc-btn` buttons while keeping its JS bundle free of PlayCanvas and Ammo.
- **Alternatives considered**: Copying CSS/hardcoding a static stone PNG (drifts from the procedural atlas and duplicates design tokens).

### 3. Store images in existing `public.photo_blobs` (`bytea`) with client-side WebP optimization
- **Decision**: Use the existing `public.photos` + `public.photo_blobs` tables over Neon Data API (PostgREST). Before upload, the client (`src/neon/image.ts`):
  1. Checks MIME allowlist (`image/jpeg`, `image/png`, `image/webp`) and rejects raw files over 15 MB.
  2. Decodes using `createImageBitmap(file, { imageOrientation: 'from-image' })` to validate it is genuinely a decodable image and strip EXIF metadata (including GPS location!) automatically when redrawing to canvas.
  3. Resizes proportionally so `max(width, height) <= 1280px` (plenty sharp for both lightbox and 512px wall texture).
  4. Encodes via `canvas.toBlob(..., 'image/webp', 0.82)` (falling back to `image/jpeg` at `0.85`, reducing quality down to `0.65` if needed) until `blob.size <= 1_048_576` (1 MiB hard cap).
  5. Computes SHA-256 hex digest using `crypto.subtle.digest('SHA-256', arrayBuffer)`.
  6. Converts bytes to PostgreSQL hex format `\x<hex>` for PostgREST `bytea` transport, and parses `\x<hex>` back to `Uint8Array` → `Blob` on read (validating `content_type` against the allowlist before creating an object URL).
- **Rationale**: Pure client-side compatible with `@neondatabase/neon-js`, matches the existing DB schema, strips sensitive EXIF metadata, keeps Data API payloads fast (~100–350 KB typical vs multi-MB phone photos), and prevents SVG/HTML upload XSS.
- **Alternatives considered**: Neon Storage S3 bucket `recuerdos` (cannot be securely written directly from a browser without a backend issuing presigned URLs); storing unresized base64 data URIs (inflates payload ~33% and breaks performance on mobile).

### 4. Security hardening via forward-only SQL migration + atomic `SECURITY INVOKER` RPC + Auth lockdown
- **Decision**: Create `migrations/002_harden_client_access.sql` (applied to `development` and `production`, and recorded in `public.schema_migrations`) to:
  1. Revoke all privileges on `public.schema_migrations` from `PUBLIC`, `anonymous`, and `authenticated`, and enable RLS with no policies on it.
  2. Reset grants on `public.photos` and `public.photo_blobs`:
     - `REVOKE ALL` from `PUBLIC`, `anonymous`, `authenticated`.
     - `GRANT SELECT` to `anonymous` and `authenticated`.
     - `GRANT INSERT, UPDATE, DELETE` on `public.photos` and `GRANT INSERT, DELETE` on `public.photo_blobs` to `authenticated`.
     - (Note: restrict `UPDATE` on `public.photos` to metadata columns via policy/column grants or allow editing `title`, `caption`, `note`, `taken_on`, `sort_order` only — preventing tampering with `id`/`created_at`.)
  3. Enable RLS (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`) on `public.photos` and `public.photo_blobs`:
     - `SELECT` policy for `anonymous, authenticated`: `USING (true)`.
     - `INSERT` policy for `authenticated`: `WITH CHECK (auth.user_id() IS NOT NULL)`.
     - `UPDATE` policy on `public.photos` for `authenticated`: `USING (auth.user_id() IS NOT NULL) WITH CHECK (auth.user_id() IS NOT NULL)`.
     - `DELETE` policy for `authenticated`: `USING (auth.user_id() IS NOT NULL)`.
  4. Add data integrity `CHECK` constraints on `public.photos` and `public.photo_blobs`:
     - `photos_caption_len`: `length(caption) <= 120` (UI enforces `CAPTION_MAX = 40`).
     - `photos_note_len`: `length(note) <= 500`.
     - `photo_blobs_content_type_check`: `content_type IN ('image/jpeg', 'image/png', 'image/webp')`.
     - `photo_blobs_size_check`: `byte_size > 0 AND byte_size <= 1048576 AND byte_size = octet_length(data)`.
     - `photo_blobs_sha256_check`: `sha256 ~ '^[0-9a-f]{64}$'`.
  5. Add a `SECURITY INVOKER` RPC `public.upload_photo(p_title text, p_caption text, p_taken_on date, p_content_type text, p_sha256 text, p_data_hex text)` that:
     - Runs under the caller's Postgres role (so `anonymous` cannot call it and RLS applies!).
     - Serializes capacity check with `pg_advisory_xact_lock` to prevent concurrent uploads exceeding 24 rows.
     - Raises an error if `(SELECT count(*) FROM public.photos) >= 24`.
     - Decodes `decode(p_data_hex, 'hex')`, computes/verifies `encode(sha256(v_bytes), 'hex') = lower(p_sha256)` on the server side (`sha256()` is built into Postgres 11+; no `pgcrypto` needed!), and inserts both `photos` and `photo_blobs` in a single atomic transaction.
     - Returns the created `public.photos` metadata row.
     - `REVOKE EXECUTE` from `PUBLIC, anonymous`; `GRANT EXECUTE` to `authenticated`.
     - Note: pass raw lowercase hex without `\x` prefix (or strip optional `\x`) so `decode()` is unambiguous across PostgREST versions.
  6. Note on `production` Data API & Neon Auth:
     - Enable Neon Data API on `production` (`br-old-fire-b5icvqc6`) with `auth_provider: neon_auth`.
     - Provision authorized user account(s) (Andrea/André) via Neon Console or Neon Auth, then disable public self-signup (`allow_sign_up: false`) on both branches.
     - Register the deployed production origin(s) in `trusted_origins` (keep `allow_localhost: true` for dev or disable on prod if desired).
- **Rationale**: RLS + `SECURITY INVOKER` RPC + `allow_sign_up: false` closes every major client-side PostgREST attack vector: unauthorized writes, anonymous mutations, `schema_migrations` tampering, orphan rows, oversized blobs, MIME spoofing, and hash mismatches. Verifying `sha256` inside Postgres guarantees integrity even if someone bypasses the UI and calls the Data API directly with a valid session.
- **Alternatives considered**: Putting an `owner_id` column on `photos` (not needed because both Andrea and André manage the single shared photo wall; any authenticated user should be able to edit/delete any photo). Using direct two-step REST inserts from the client (risks orphan `photos` rows on network drop and cannot atomically cap the table at 24 rows).

### 5. `@neondatabase/neon-js` client factory & SDK usage
- **Decision**: Create `src/neon/client.ts` exporting:
  - `getNeonConfig()`: reads `import.meta.env.VITE_NEON_AUTH_URL` and `import.meta.env.VITE_NEON_DATA_API_URL`, trims whitespace, validates URLs (`https:` required unless hostname is `localhost` / `127.0.0.1`).
  - `createNeonClient()` using `createClient<Database>({ auth: { url, allowAnonymous: true }, dataApi: { url } })` (default `BetterAuthVanillaAdapter`).
  - Uses explicit TypeScript `Database` interface matching `public.photos`, `public.photo_blobs`, and `upload_photo` RPC (minimal hand-written type file in `src/neon/types.ts` — or generated via `neon-js gen-types`).
  - Uses `allowAnonymous: true` so the game wall (`index.html`) can call `.from('photos').select(...)` without signing in, while the upload page (`upload.html`) checks `client.auth.getSession()` and requires a real email/password session (`client.auth.signIn.email({ email, password })`) before rendering management controls.
  - **Double-check caveat**: Verify during implementation whether `allowAnonymous: true` issues an anonymous JWT when signed out and attaches the authenticated user's JWT once signed in, AND verify that Postgres assigns the `anonymous` vs `authenticated` role correctly for `auth.user_id()`! (If `allowAnonymous` behaves differently on `0.9.0-beta`, create a dedicated unauthenticated reader client for the game wall and a strict `allowAnonymous: false` client for the upload page.)
- **Rationale**: Keeps Neon auth/data wiring isolated in one module with strict typing and safe failure when unconfigured.

### 6. In-game photo wall loading & lazy blob fetching
- **Decision**: Add `loadNeonMemories()` in `src/memories/neon-memories.ts` (called alongside `loadManifest()` in `src/main.ts` with a reasonable timeout, e.g. 6 seconds):
  - Fetches metadata first (`id, title, caption, taken_on, sort_order, created_at`) ordered by `sort_order ASC, created_at ASC`.
  - Passes lightweight `Memory` entries with an optional `blobLoader` / `photoId` (or fetches blobs with concurrency 2 inside `PhotoWall.loadPhotos()`), reusing a single created `objectUrl` per loaded photo for both the wall texture (`createImageBitmap`) and the lightbox (`hud.showMemory`), and revoking object URLs on `wall.destroy()` or reload.
  - Note: fetching `photos` metadata first keeps startup fast and guarantees `memories.length` is immediately ready for the wall grid; `PhotoWall.loadPhotos()` already downloads 2 photos at a time lazily!
  - `mergeMemories(manifest, neonMemories)` places manifest entries first, then Neon photos, capped at `MAX_CARDS = 24`, padded to `MIN_CARDS = 12`.
  - Remove the in-menu `createSessionStore` usage from `src/main.ts` and `src/ui/menu.ts`. (Keep `CAPTION_MAX = 40` in a shared module or `src/memories/manifest.ts`, and retire `src/memories/uploads.ts`.)

### 7. Upload page UX (`src/upload/`)
- **Decision**: Structure `upload.html` + `src/upload/`:
  - `upload.html`: clean semantic HTML shell (`lang="es"`), Google Fonts (`VT323`, `Caveat`), same pixel-heart favicon as `index.html`, `<script type="module" src="/src/upload/main.ts"></script>`.
  - `src/upload/main.ts`: bootstraps shared stone CSS var (`--btn-stone`) and carved stone logo (`drawTitleLogo('ANDYCRAFT')`), checks config, checks session, switches cleanly between:
    1. **Config error panel** (if env vars missing/invalid).
    2. **Sign-in panel** (email + password form, disabled during submit, friendly Spanish errors, no signup button).
    3. **Gallery manager panel** (header with "Volver al juego" link + "Cerrar sesión" button; dropzone panel with remaining slots counter `X / 24` and "Añadir fotos…" button; polaroid grid matching `.thumbs`/`.thumb` style with editable caption input + date input + save indicator + `×` delete button with inline/modal Minecraft-styled confirmation; upload progress/toast area).
  - Keep page scrollable (`html, body { overflow-y: auto; height: auto; min-height: 100%; }`) unlike the game's `overflow: hidden` lock.

## Risks / Trade-offs

- **[Risk] `@neondatabase/neon-js` is `0.9.0-beta` and `allowAnonymous` / `auth.user_id()` / `bytea` RPC behavior may have beta quirks** → Mitigation: Verify end-to-end against `development` branch early during implementation (anonymous `SELECT`, anonymous `upload_photo` rejection, authenticated `upload_photo` + `UPDATE` + `DELETE`, `schema_migrations` denial). If `allowAnonymous: true` interferes with sign-in tokens, split into a read-only reader client (`allowAnonymous: true`) and an auth-required writer client (`allowAnonymous: false`).
- **[Risk] `production` branch currently has Data API disabled and `allow_sign_up: true`** → Mitigation: Document exact checklist in `tasks.md` and `README.md` so production is configured identically to development before deployment.
- **[Risk] Fetching `bytea` rows over PostgREST hex-encoded doubles wire size (2 chars per byte)** → Mitigation: Client-side WebP compression caps each image well under 1 MiB (typically ~150–350 KB, ~300–700 KB hex); `PhotoWall` fetches lazily at concurrency 2 and reuses the decoded `Blob` URL for the lightbox. Also avoid selecting `data` when listing metadata (`SELECT id, title, caption, taken_on...` only).
- **[Risk] Uploading 24 photos fills up wall capacity when `public/memories/memories.json` also has entries** → Mitigation: Display clear capacity messaging on `upload.html` (`MAX_CARDS = 24`) and merge manifest + Neon capped at 24 on the game wall.
- **[Risk] `.env` is currently untracked and NOT in `.gitignore`** → Mitigation: Add `.env` and `.env.*` (with `!.env.example`) to `.gitignore` as one of the first implementation tasks.
- **[Risk] Authenticated users sharing one album means either account can delete any photo** → Mitigation: Accepted for this two-person gift app; require an explicit confirmation step in the UI before deleting.

## Migration Plan

1. **Repo safety**: Add `.env` to `.gitignore` immediately (verify `git status` no longer shows `.env` as untracked).
2. **Database migration (`development` first)**: Apply `migrations/002_harden_client_access.sql` to `br-crimson-dust-b51a0y9u` (`development`) and record in `public.schema_migrations`.
3. **Auth setup (`development`)**: Provision Andrea/André user account(s), then set `allow_sign_up: false`.
4. **Code implementation**: Multi-page Vite config, shared theme/atlas-paint extraction, `src/neon/` client+codec+optimizer, `upload.html` + `src/upload/`, menu link update, in-game wall Neon loader.
5. **Verification on `development`**: Run `bun run check`, `bun run build`, and test anonymous read, rejected anonymous write, rejected self-signup, rejected `schema_migrations` read, authenticated upload/edit/delete, and in-game wall rendering.
6. **Production rollout**: Enable Neon Data API on `production` (`br-old-fire-b5icvqc6`), apply `002_harden_client_access.sql`, provision accounts, set `allow_sign_up: false`, set `trusted_origins` to the production domain, and deploy `dist/` with production `VITE_NEON_*` env vars.
7. **Rollback**: Revert the frontend commit to restore `memories.json`-only wall behavior; database migration is additive/hardening and can remain in place safely.
