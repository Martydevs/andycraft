# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Andycraft — Romantic Edition** — a birthday gift for Andrea: a blocky first-person voxel world
built with the PlayCanvas Engine. It opens on a title screen over the live world (stone pixel logo,
pulsing yellow splash, buttons Jugar / Subir fotos / Avatar / Salir). She walks a stone path through
a flower meadow at sunset to a small wood-and-stone house; inside, one wall holds a collage of
polaroids she can click to view large, and glowing block letters "TE AMO ANDREA" float above the
roof. No third-party brand names, logos, fonts or copyright lines anywhere in the UI. Priorities, in order: it must feel
romantic and polished (warm lighting, soft post-processing, tasteful effects), run smoothly in a
browser, and keep a clean, modular structure. Interface text is Spanish.

`PLAN.md` is the original design plan; the code follows it. `README.md` (Spanish) explains how to
add photos and music.

## Commands

Bun is the package manager (`bun.lock`); `npm run` equivalents also work.

```bash
bun install
bun run dev         # Vite dev server with HMR at http://localhost:5173
bun run build       # tsc --noEmit && vite build → dist/
bun run start       # preview the production build
bun run check       # tsc --noEmit && eslint .
bun run typecheck   # tsc only (strict, noUnusedLocals/Parameters, erasableSyntaxOnly)
bun run lint        # ESLint (@playcanvas/eslint-config/typescript); lint:fix to autofix
bun run fmt         # Prettier check; fmt:fix to write
```

There is no test framework. Verify with `bun run check`, `bun run build`, and by running the app.
For look-and-feel work, `?shot=spawn|path|door|wall|room|sign|third` skips the menu and places the
camera at a fixed view with no HUD (`third` = F5 behind view); `?shot=menu|photos|avatar` opens that
menu screen (`&skin=1..n`, `&turn=deg` holds the avatar still). `?cake` forces the birthday cake
(e.g. `?shot=room&cake`). Headless browser screenshots work well; shot mode exposes `window.__rc`.
`?stats` logs draw calls.

## Architecture

- **Direct Engine API** (no Editor, React or Web Components). `src/app.ts` builds a minimal `AppBase`
  with an explicit `componentSystems` list (render, camera, light, script, collision, rigidbody,
  particlesystem). A new component type does nothing until its system is registered there. The
  device is pinned to WebGL2 because the shader chunk override in `world/sway.ts` is tested there.
- **Physics is Ammo.js (WASM)** from `public/ammo/`, loaded via `WasmModule` with top-level `await`
  in `src/main.ts` before the app is created.
- **Engine-shipped scripts** come from `playcanvas/scripts/esm/*.mjs` (`FirstPersonController`,
  `ProceduralSky`). They have no types; `src/scripts.d.ts` declares the attributes we use.
- **Flow** (`src/main.ts`): load Ammo → `createApp` → build the voxel world → player (input off) +
  lighting → props, sign, particles → skins + avatar + views → memories → title menu + menu camera →
  HUD/state wiring.
- **Game state** (`src/game-state.ts`): `menu → playing ⇄ paused → menu`, `playing ⇄ viewing`.
  Pointer lock is requested only from user gestures; losing it (Esc, blur) pauses; `app.timeScale`
  is 1 in `menu` (the world stays alive behind the title) and `playing`, 0 in `paused`/`viewing`.
  The HUD (`src/ui/hud.ts`) and menu (`src/ui/menu.ts`), both plain DOM, only emit intents and
  reflect state; the menu's sub-screens (title, photos, avatar, settings, goodbye) are not game
  states.
- **Camera ownership**: the engine `FirstPersonController` sets the camera's local rotation every
  frame, so in `menu` the player's input is off (`player.setInputEnabled(false)`) and
  `scene/menu-camera.ts` drives the camera (orbit shot, avatar close-up, blend back on Jugar). Both
  it and `player/view.ts` (F5 first / behind / front, boom pulled in by a physics ray) run in
  `app.on('update')`, which fires after scripts. Use `player.setLook/getLook`, not `_angles`.
- **Avatar** (`src/player/`): `skin-painter.ts` paints 64 × 64 skins in the standard box-model
  layout (inner + outer layer); `skins.ts` holds the four presets (palette constants at the top) and
  loads extra PNGs from `public/skins/skins.json`; `avatar.ts` builds six jointed boxes (two mesh
  instances each) under the player with a walk swing; hidden in first person.
- **World** (`src/world/`): `atlas.ts` paints a 16×16-tile pixel-art atlas on a canvas and creates
  the four shared materials (opaque, cutout, glass, glow); `blocks.ts` is the block registry;
  `voxel-grid.ts` is a `Uint8Array` volume (96×24×96) with per-block rotation; `mesher.ts` emits
  only visible faces per 16³ chunk with vertex AO, shade and variation in vertex colour RGB and the
  sway weight in alpha; `colliders.ts` greedy-merges solid blocks into boxes under one static
  compound rigid body plus edge walls; `terrain.ts` and `house.ts` author the layout;
  `props.ts` adds point lights and the fairy-light mesh; `sway.ts` overrides `transformVS`.
- **Scene** (`src/scene/`): `lighting.ts` (ProceduralSky sunset owning the sun light, linear fog,
  `CameraFrame` with neutral tone mapping, bloom 0.03, warm grade, vignette, MSAA), `love-sign.ts`
  (5×7 bitmap font meshed through the same mesher), `particles.ts` (fireflies, petals, hearts,
  embers, cake sparkles with canvas-drawn sprites), `menu-camera.ts`, `desk.ts` (a 3×2 block
  dark-wood desk on `house.deskSpot`, meshed from a 1/8-scale grid with the mesher's `tileSpan`
  so its planks keep world texel density), `birthday-cake.ts` (a 7×4×7 voxel cake at 1/8 scale
  with a slice cut out, meshed from the three cake blocks, placed on `desk.top` with sparkles only
  when `isBirthday()`), `quality.ts` (the three graphics presets from the Ajustes screen: pixel
  ratio, MSAA, sun shadows and bloom; saved in `localStorage`).
- **Menu UI** (`src/ui/`): `title-logo.ts` draws the stone logo from the shared 5×7
  `pixel-font.ts` and an atlas tile (also used for the button texture via `--btn-stone`);
  `splashes.ts` holds the splash lines and the `BIRTHDAY` date.
- **Memories** (`src/memories/`): `manifest.ts` loads `public/memories/memories.json` and
  `mergeMemories` fills placeholders up to 12 (max 24); `uploads.ts` is the session-only
  `MemoryStore` for menu uploads (object URLs; a backend store can implement the same shape);
  `memories.ts` owns the wall + interaction and rebuilds both when uploads change; `polaroid.ts` is a frame quad (canvas texture with Caveat caption) plus a
  photo quad whose diffuse "develops"; `photo-wall.ts` lays out the collage and loads photos via
  `createImageBitmap(..., { resizeWidth: 512 })`; `interact.ts` ray-tests the screen centre against
  the card rectangles with plain maths.
- **Audio** (`src/audio/audio.ts`): `HTMLAudioElement` music with fade, WebAudio-synthesized
  footsteps, chime, tick and menu click; footsteps are paced from distance travelled. `unlock()`
  creates the context on the first menu click without starting the music; `start()` (Jugar) plays
  or resumes it; `fadeOut()` is used by Salir.

## Conventions and gotchas

- Changing a `StandardMaterial` colour or float at runtime needs `material.update()` for the
  uniform to refresh; it is cheap (no recompile) as long as `emissiveIntensity` never lands exactly
  on 0 or 1.
- Vertex colours are read as sRGB by the lit shader; the mesher writes brightness values directly.
- Canvas/ImageBitmap textures use `PIXELFORMAT_SRGBA8`; the block atlas uses nearest filtering and
  no mipmaps for crisp pixels, so keep the UV inset in `mesher.ts`.
- The house is centred at x = 0.5 (odd block width); use `HOUSE.centerX`/`centerZ`.
- Don't create an entity per block. Everything voxel goes through the grid and the mesher; extra
  decoration should be a mesh or a particle system, not many entities.
- The PlayCanvas skills in `.claude/skills/` (mirrored in `.agents/skills/`) cover engine
  conventions, lighting, effects, HUD, game state and draw-call work; both folders are lint-ignored.
