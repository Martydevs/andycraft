# Romantic Craft: plan

## Context

This is a birthday gift for Andrea. It's a Minecraft-style first-person world where she walks along a stone path through a flower meadow at sunset. The path leads into a small wood-and-stone house. Inside, one blank wall holds a collage of polaroids of the two of you, and she can click any of them to see it large with its caption. Glowing block letters saying **"TE AMO ANDREA"** float above the roof.

The repo is still the PlayCanvas starter: `src/main.ts` builds a grey test room from about 25 box entities, and `src/controller.ts` wraps the engine's `FirstPersonController`. All of that test room goes. We keep the bootstrap pattern (Ammo loaded through `WasmModule`, then `AppBase` with an explicit `componentSystems` list) and the controller helper.

**Decisions you made:** polaroid-style frames; only the wall photos are interactive (chests are decoration); about 10 to 20 photos, so they all fit on one wall; music plus soft sound effects.
**Defaults I chose:** the interface text is in Spanish. There is no test suite; checks are `typecheck`, `lint` and `build`.

## Purge

- `src/main.ts`: delete the test-room materials, all the `block(...)` calls and the fill light. The file becomes a short entry point.
- `src/starter.css` → replace with `src/ui/style.css`.
- `src/assets/playcanvas.png` → delete. The favicon becomes an inline heart SVG in `index.html`.
- `src/vite-env.d.ts`: remove the unused `camera-controls` and `grid` declarations. Move the `procedural-sky` declaration into `src/scripts.d.ts` and keep only `/// <reference types="vite/client" />`.
- `index.html`: set `lang="es"`, title "Romantic Craft", and add Google Fonts links for **Caveat** (handwriting on the polaroids) and **VT323** (pixel-style interface text).
- `package.json`: set a real description. Change `build` to `tsc --noEmit && vite build` so every build also validates types, and add `"check": "tsc --noEmit && eslint ."`. Keep lint and fmt.
- `README.md` / `CLAUDE.md`: rewrite them for the gift. This also fixes a stale note in `CLAUDE.md`: the current `.gitignore` does **not** ignore `ammo`.

## Target structure

```
src/
  main.ts                 entry: await Ammo → createApp → buildWorld → start game
  app.ts                  AppBase + component systems (render, camera, light, script,
                          collision, rigidbody, particlesystem), fill mode, DPR cap ≤ 2
  game-state.ts           tiny state machine: intro → playing ⇄ paused, playing ⇄ viewing
  scripts.d.ts            ambient types for engine .mjs scripts (FPC, ProceduralSky)
  player/controller.ts    moved from src/controller.ts; slightly slower "stroll" speed
  world/
    rng.ts                seeded PRNG + value noise (deterministic layout)
    atlas.ts              procedural 16×16 pixel-art texture atlas drawn on a canvas
    blocks.ts             block registry: id → per-face tiles, kind (opaque|cutout|glass|cross)
    voxel-grid.ts         Uint8Array world (~96×24×96), get/set, bounds
    mesher.ts             chunked (16³) visible-face mesher with per-vertex AO + tint
    colliders.ts          greedy-merge solid blocks → boxes → one static compound collider
    terrain.ts            flat meadow, soft edge hills, trees, stone path, flowers, lanterns
    house.ts              house blueprint + interior blocks
    props.ts              non-cube props: chests (14/16 box), lantern glow, furnace light
  scene/
    lighting.ts           ProceduralSky sunset + linked sun, scene fog, CameraFrame grade
    love-sign.ts          "TE AMO ANDREA" voxel letters, emissive, floating bob + pulse
    particles.ts          fireflies/petals over meadow, hearts near sign, furnace embers
  memories/
    manifest.ts           load public/memories/memories.json (fallback placeholders)
    polaroid.ts           canvas texture for the frame + caption, photo plane on top
    photo-wall.ts         collage layout, lazy loading, "developing" fade, hover lift
    interact.ts           centre-screen ray vs polaroid rects, hover / click
  ui/
    hud.ts                crosshair, prompt, intro + pause overlays, lightbox (plain DOM)
    style.css
  audio/
    audio.ts              music (HTMLAudioElement) + WebAudio-synthesized SFX
public/
  ammo/                   unchanged
  memories/memories.json  [{ "file": "01.jpg", "caption": "…", "date": "2024-02-14" }]
  memories/*.jpg          your photos
  audio/music.mp3         your song (optional; game runs silently without it)
```

## Key design points

**Voxel rendering.** One block is one world unit. `mesher.ts` emits only exposed faces into a `Mesh` for each chunk and each material (`setPositions/Normals/Uvs/Colors/Indices`). Vertex colours carry ambient occlusion and grass tint, so the terrain needs just three materials: opaque, cutout (`alphaTest`, used for flowers and leaves) and glass (blended, soft warm tint). Crossed-quad "cross" blocks (flowers, grass tufts) go into the cutout mesh. The atlas texture uses nearest filtering with no mipmaps, which gives crisp pixel art. This follows CLAUDE.md and the `reduce-draw-calls` skill: no entity per block, and the atlas is shared by all blocks.

**Collision.** `colliders.ts` greedy-merges solid blocks into a few dozen boxes: the ground slab, the house walls, the roof and the tree trunks. They all hang under one static rigid body as compound `collision` children, and invisible walls mark the world edge. Flowers, glass panes and lanterns have no colliders.

**Scene layout** (−Z is forward):

- Spawn at `z≈+30`, facing the house near `z≈0`.
- The stone path winds towards the door on a sine curve. It's about 3 blocks wide with ragged edges, mixing cobblestone, mossy cobblestone and gravel, with fence-post lanterns every ~6 blocks.
- Flowers come from noise and grow denser near the path: poppies, pink tulips, dandelions, cornflowers, oxeye daisies, alliums and rose bushes. Oak trees and gentle hills ring the meadow, and fog hides the world edge.

**House** (about 11 × 9 footprint, walls 5 high, stepped gable roof):

- Walls: a cobblestone base row, oak-log corner pillars, oak-plank walls, glass windows on the sides and an open 2-high doorway.
- Inside: a plank floor. The back wall is built from pale birch planks so the polaroids stand out. There's a stone furnace with a glowing front, a flickering warm point light and ember particles, plus a crafting table, two chests, a pink carpet and hanging lanterns. Across the photo wall runs a string of emissive fairy lights.

**Sunset** (`lighting.ts`, following the `light-scene` skill):

- `ProceduralSky` owns the sun. Settings: elevation ~6°, turbidity ~6, raised Mie glow, and `sunLight` linked to a directional light with shadows sized to the house area.
- Warm peach scene fog matched to the horizon.
- `CameraFrame` with neutral/ACES tone mapping, bloom ~0.02 (inside the documented 0–0.1 range), a gentle warm grade, a light vignette and MSAA.
- Tune one value class at a time against screenshots.

**The "TE AMO ANDREA" sign** (`love-sign.ts`):

- A built-in 5×7 bitmap font (glyphs T, E, A, M, O, N, D, R) lays out two lines: "TE AMO" and "ANDREA".
- The letters are meshed with the same mesher into a single draw, using an HDR emissive rose-gold/pink material so bloom makes them shine.
- The sign floats about 4 blocks above the ridge, facing the path, with a slow sine bob and an emissive pulse. Heart-sprite particles drift around it.

**Photo wall** (`memories/`):

- `memories.json` lists each file with its caption and date.
- Loading starts only after the world is built. Each photo goes through `fetch → createImageBitmap(blob, { resizeWidth: 512 })`, which keeps GPU memory small.
- Each polaroid has two planes: a canvas texture with the white frame and the caption in Caveat, and the photo on top.
- The layout is a seeded, jittered grid with ±6° tilt and a small heart pin on each photo.
- The first time she walks in, each photo "develops": its diffuse colour fades from dark to full over about 3 s, staggered across the wall.
- If the manifest is missing or empty, pastel placeholder cards appear so the scene still works before you add photos.

**Interaction.**

- `interact.ts` casts a ray from the screen centre each frame and tests it against each polaroid's plane rectangle, up to 4 m away. It uses plain maths, so no physics query is needed.
- When she aims at a photo, it lifts slightly towards her, the crosshair becomes a heart and "Clic para ver" appears.
- A click releases pointer lock and opens the DOM lightbox: the large photo, a handwritten caption and the date, with ←/→ for next and previous and Esc to close. Closing locks the pointer again.
- _To verify during implementation:_ how `FirstPersonController` handles pointer lock and mouse clicks, so the game's own click handling doesn't conflict with it.

**Game state and HUD** (following the `manage-game-state` and `build-hud` skills):

- **Intro** overlay: "Para Andrea ❤" with a _Comenzar_ button. That click starts the audio (browsers only allow sound after a user gesture) and locks the pointer.
- **Paused** overlay when pointer lock is lost.
- **Viewing** state while the lightbox is open; player input is disabled.
- Interface text uses VT323 for a Minecraft feel, with a soft pink palette.

**Audio** (`audio.ts`):

- Music: `public/audio/music.mp3` loops with a fade-in, and M toggles it. If the file is missing, the game carries on silently.
- Sound effects are synthesized with WebAudio, so no files are needed: soft footsteps (a softer grass sound outside, a knock sound on the wood floor, paced from the player's speed), a gentle chime when a photo opens and a soft tick when she aims at one.

## Build order (each step ends green on `bun run check` and runs in `bun run dev`)

1. Purge and restructure: `app.ts`, `game-state.ts`, intro and pause overlays, the controller on a temporary flat ground.
2. Atlas, blocks, voxel grid, mesher and colliders: walk on a voxel meadow.
3. Sunset lighting, fog and `CameraFrame` grade.
4. Terrain dressing: path, flowers, trees, lanterns, meadow particles.
5. House and interior props: furnace light and embers, chests, fairy lights.
6. Memories: manifest, polaroids, collage, developing effect, interaction, lightbox.
7. The love sign and heart particles.
8. Audio.
9. Polish:
    - A flower-sway vertex tweak (`override-shader-chunks` skill; sway weight carried in vertex colour alpha).
    - A performance pass: count draw calls, check shadow distance, check the ~60 fps target.
    - README with instructions for adding photos.

## Verification

- `bun run typecheck`, `bun run lint`, `bun run build` must all pass. `build` now runs `tsc` first.
- `bun run dev`, then walk the full experience:
    1. The intro overlay appears and music starts on Start.
    2. The spawn view shows the sunset, the path to the house and the sign glowing above the roof.
    3. Walking the path, the player collides with walls and trees but not with flowers.
    4. Inside, the photos develop, aiming at one highlights it, a click opens the lightbox, ←/→ and Esc work, and pointer lock comes back afterwards.
    5. Esc during play pauses; clicking resumes.
- `bun run start` (production preview): the Ammo physics, the photos from `public/memories/` and the music all load from `dist/`.
- Take screenshots from the gameplay camera at the spawn, the doorway and the photo wall to tune the grade (`light-scene` skill), and check that the sign reads clearly and the photos aren't washed out by bloom.
