# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Romantic Craft** — a birthday gift for Andrea: a Minecraft-style first-person voxel world built
with the PlayCanvas Engine. She walks a stone path through a flower meadow at sunset to a small
wood-and-stone house; inside, one wall holds a collage of polaroids she can click to view large, and
glowing block letters "TE AMO ANDREA" float above the roof. Priorities, in order: it must feel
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
For look-and-feel work, `?shot=spawn|path|door|wall|room|sign` skips the intro and places the camera
at a fixed view with no HUD (headless browser screenshots work well); `?stats` logs draw calls.

## Architecture

- **Direct Engine API** (no Editor, React or Web Components). `src/app.ts` builds a minimal `AppBase`
  with an explicit `componentSystems` list (render, camera, light, script, collision, rigidbody,
  particlesystem). A new component type does nothing until its system is registered there. The
  device is pinned to WebGL2 because the shader chunk override in `world/sway.ts` is tested there.
- **Physics is Ammo.js (WASM)** from `public/ammo/`, loaded via `WasmModule` with top-level `await`
  in `src/main.ts` before the app is created.
- **Engine-shipped scripts** come from `playcanvas/scripts/esm/*.mjs` (`FirstPersonController`,
  `ProceduralSky`). They have no types; `src/scripts.d.ts` declares the attributes we use.
- **Flow** (`src/main.ts`): load Ammo → `createApp` → build the voxel world → player + lighting →
  props, sign, particles → memories → HUD/state wiring → lazy photo loading.
- **Game state** (`src/game-state.ts`): `intro → playing ⇄ paused`, `playing ⇄ viewing`. Pointer
  lock is requested only from user gestures; losing it (Esc, blur) pauses; `app.timeScale` is 0
  outside `playing`. The HUD (`src/ui/hud.ts`, plain DOM) only reflects this state.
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
  embers with canvas-drawn sprites).
- **Memories** (`src/memories/`): `manifest.ts` loads `public/memories/memories.json` with
  placeholder fallback; `polaroid.ts` is a frame quad (canvas texture with Caveat caption) plus a
  photo quad whose diffuse "develops"; `photo-wall.ts` lays out the collage and loads photos via
  `createImageBitmap(..., { resizeWidth: 512 })`; `interact.ts` ray-tests the screen centre against
  the card rectangles with plain maths.
- **Audio** (`src/audio/audio.ts`): `HTMLAudioElement` music with fade, WebAudio-synthesized
  footsteps, chime and tick; footsteps are paced from distance travelled.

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
