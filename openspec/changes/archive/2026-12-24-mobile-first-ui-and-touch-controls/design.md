# Design

## Context

Andycraft is a PlayCanvas Engine + TypeScript + Vite single-page app with plain DOM overlays (`src/ui/menu.ts`, `src/ui/hud.ts`, `src/ui/style.css`). All UI copy is in Spanish. See `proposal.md` for motivation and scope.

Key existing constraints discovered in the codebase:
- `FirstPersonController` (`playcanvas/scripts/esm/first-person-controller.mjs`) already attaches `DualGestureSource` to the canvas using its default `"joystick-touch"` layout: left half is a floating `VirtualJoystick` (range `70px`) firing `app.fire('joystick:left', bx, by, sx, sy)` (and `(-1, -1, -1, -1)` on release), right half outputs raw pixel drag deltas (`movementX`, `movementY`) into `rightInput`, and double-tap triggers `jump`.
- In `FirstPersonController.update(dt)`, `rightInput` is multiplied by `_mobileTurnSpeed * dt`, which makes touch look speed frame-rate-dependent—the same issue `src/player/controller.ts` already fixes for mouse look.
- `src/game-state.ts` unconditionally calls `canvas.requestPointerLock()` on `start()`, `resume()`, and `closeViewer()`, with a `400ms` timeout that calls `onLockRefused()` and transitions back to `'paused'`.
- `src/memories/interact.ts` gates raycasting and click handling behind `document.pointerLockElement === canvas` (passed via `callbacks.active()` from `src/main.ts`).
- `src/ui/style.css` is currently desktop-first with only two `@media (max-width: 640px)` blocks, which fail to handle landscape mobile phones whose widths are `667px`–`932px` while heights are only `360px`–`430px`.
- `index.html` lacks `viewport-fit=cover` and `canvas` lacks `touch-action: none`.

## Goals / Non-Goals

**Goals:**
- Keep the architecture minimal and idiomatic to the existing plain-DOM + PlayCanvas codebase (no UI framework, no extra npm dependencies).
- Reuse `FirstPersonController`'s built-in `DualGestureSource` and `joystick:left` event rather than reimplementing virtual joystick math from scratch.
- Clearly separate input mode (`touch` vs `desktop`), orientation gating (`landscape-orientation`), responsive CSS (`style.css`), and touch HUD elements so each piece is easy to reason about and test.
- Preserve exact desktop mouse + keyboard behavior when not in touch mode.

**Non-Goals:**
- Fullscreen API forced entry on load (only optional/best-effort orientation lock during user gesture; no jarring forced fullscreen popup on desktop).
- Supporting portrait-mode gameplay or a dual portrait/landscape layout.
- Custom configurable touch-control remapping, sensitivity sliders, or button layout editors.
- PWA service worker / offline caching (beyond optional lightweight mobile meta tags in `index.html`).

## Decisions

### 1. Input mode detection (`touch` vs `desktop`)
Use a tiny helper (`src/ui/input-mode.ts` or similar) that determines whether the session uses touch controls:
- Initial detection: `window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0` (wait: some touch laptops have a mouse as primary pointer; checking `(pointer: coarse) && (hover: none)` or tracking the last real pointer event gives accuracy!).
- Best approach: initialize `isTouchMode` from `window.matchMedia('(hover: none) and (pointer: coarse)').matches` and expose a reactive listener that also switches dynamically on the first real `pointerdown` event (`event.pointerType === 'touch'` → touch mode; `event.pointerType === 'mouse'` when not coarse → desktop mode).
- **Rationale**: Works seamlessly on real phones/tablets, Chrome DevTools mobile emulation (which emulates coarse/no-hover), and touch laptops (using mouse stays in desktop pointer-lock mode, tapping enters touch mode without breaking).
- **Alternative considered**: User-agent sniffing. Rejected because it is brittle and fails on iPadOS desktop UA and DevTools emulation.
- **Alternative considered**: Screen-width threshold (`< 900px`). Rejected because large phones/small tablets in landscape exceed `900px`, and narrow desktop browser windows still have a mouse.

### 2. Landscape-only enforcement (`src/ui/orientation.ts`)
Create a small self-contained orientation guard mounted above both `.menu` (`z-index: 20`) and `.hud` (`z-index: 10`), at e.g. `z-index: 100`:
- Uses `window.matchMedia('(orientation: portrait)')` (with `change` listener, plus `resize`/`orientationchange` fallback) to toggle the blocking rotate-device overlay.
- Strictly blocks portrait orientation across the whole app (including desktop narrow/portrait panes and DevTools portrait emulation) because the user requested restricting the game to horizontal view.
- Displays a centered Spanish prompt (`Gira tu dispositivo` / `Este juego se juega en horizontal.`) with a simple crisp pixel/SVG phone-rotation animation matching the game's rose/cream/dark-plum palette (`#2a1420`, `--pink-soft`, `--cream`).
- Fires an `onChange(isPortrait)` callback so `src/main.ts` calls `state.pause()` when rotating to portrait while `state.state === 'playing'` (and keeps the game paused on return to landscape until the user explicitly taps `Volver al juego`).
- Attempts `screen.orientation?.lock?.('landscape')?.catch(() => {})` best-effort inside `start()`/`resume()` user gestures when in touch mode; never awaits or throws on failure.
- **Alternative considered**: CSS-only rotate overlay (`@media (orientation: portrait)`). Rejected as the sole mechanism because CSS alone cannot pause the simulation when rotated into portrait during active play. CSS handles instant visual blocking with zero flash; JS handles the pause transition and orientation lock.

### 3. Game state machine changes for touch mode (`src/game-state.ts`)
- Add a `pause()` method on `GameStateMachine` (`playing` → `paused`, exits pointer lock if active) so the orientation guard (and mobile Pause button) pause cleanly through the state machine without duplicating state transitions.
- Accept an `isTouchMode: () => boolean` option (or setter). When `isTouchMode()` is `true`:
  - `start()`, `resume()`, and `closeViewer()` transition to `'playing'` without calling `requestPointerLock()` and without arming the `400ms` `relockTimer`.
  - `pointerlockchange` and `pointerlockerror` listeners remain no-ops for pausing while in touch mode.
  - `window.blur` still pauses gameplay (e.g. switching apps/tabs on mobile).
- **Rationale**: Single source of truth for state transitions, zero race conditions with browsers that reject `requestPointerLock()` asynchronously or lack it entirely (iOS Safari).

### 4. Reusing `DualGestureSource` + normalizing touch look + dedicated Jump button (`src/player/controller.ts`)
- Keep PlayCanvas's `FirstPersonController` and its built-in `DualGestureSource` (`"joystick-touch"` layout).
- Expose `joystick:left` UI positions (`bx, by, sx, sy`) to `src/ui/hud.ts` to position a translucent rose-tinted pixel/circle joystick base + thumb DOM element directly under the player's finger (`pointer-events: none`). Hide the element whenever `bx < 0`.
- Fix frame-rate-dependent touch look sensitivity in `controller.ts`:
  - `DualGestureSource` emits raw CSS pixel deltas (`movementX`, `movementY`) into `rightInput`, which `FirstPersonController.update` multiplies by `mobileTurnSpeed * dt`.
  - Override `controller.mobileTurnSpeed = dt > 0 ? LOOK_DEGREES_PER_TOUCH_PIXEL / dt : 0` each frame (e.g. `LOOK_DEGREES_PER_TOUCH_PIXEL = 0.22`), mirroring the existing mouse `lookSens` fix.
- Add a `triggerJump()` method on `Player`:
  - Directly checks `internals._grounded && !internals._jumping` and calls `entity.rigidbody!.applyImpulse(0, controller.jumpForce, 0)` (setting `internals._jumping = true`) — exact same jump physics as pressing `Space`, triggered immediately on `pointerdown` of the on-screen Jump button.
  - Note: Also ensure `setInputEnabled(false)` suppresses any buffered double-tap jump (already drained by `originalUpdate(0)` with `jumpForce = 0`).
- **Alternative considered**: Writing a completely custom touch joystick + look handler. Rejected because `FirstPersonController` already ships `DualGestureSource` and handles multi-touch pointer ID tracking and capture on the canvas cleanly.

### 5. Touch HUD action buttons and polaroid interaction
- Add a `.touch-controls` container inside `.hud` (visible only when `state === 'playing'` and `isTouchMode` is true):
  - **Bottom-left (passive)**: `.joystick` base + `.joystick-thumb` visual overlay driven by `app.on('joystick:left', ...)` (`pointer-events: none`).
  - **Bottom-right (interactive, `pointer-events: auto`)**: Jump button (`Salto` / upward arrow icon, min `56×56px` touch target).
  - **Top-right (interactive, `pointer-events: auto`)**: Compact row of square icon/label buttons (min `44×44px` each): Camera view toggle (F5 equivalent), Music toggle (M equivalent, reflecting enabled/available state), and Pause button (Esc equivalent).
  - **Contextual inspect prompt (`[data-prompt]`)**: Change from a passive label to a real `<button>` (clickable/tappable when visible in touch mode with `pointer-events: auto`, `pointer-events: none` on desktop). Displays `Toca para ver` in touch mode and `Clic para ver` on desktop. Also allow tapping directly on the polaroid? Keeping the prompt as a dedicated button avoids false triggers when the player drags their right thumb to look past a polaroid!
- Update `memories.interaction` `active` callback in `src/main.ts`:
  - `active: () => state.state === 'playing' && (isTouchMode() || document.pointerLockElement === canvas)`
  - Guard `onPointerDown` in `src/memories/interact.ts` so in touch mode a raw `pointerdown` on the canvas doesn't conflict with camera drag (or keep `onPointerDown` mouse-only when `!isPointerLocked` / `event.pointerType === 'mouse'`, while the contextual `Toca para ver` button reliably invokes `openHovered()`). Adding `openHovered(): boolean` (or calling `onClick(hovered)`) keeps both mouse click and touch inspect button clean and deterministic.
- **Alternative considered**: Tap-anywhere-on-canvas to open hovered polaroid. Rejected as primary trigger because `DualGestureSource` uses touch `pointerdown` on the right half for camera look; a dedicated tappable prompt button prevents accidental lightbox popups when turning the camera near the photo wall. (Short taps could be added later if desired, noted as optional.)

### 6. Mobile-first CSS architecture (`src/ui/style.css` + `index.html`)
- Add `viewport-fit=cover` and mobile web app meta tags (`theme-color: #2a1420`, `mobile-web-app-capable`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style: black-translucent`) to `index.html`.
- Add `touch-action: none;` on `canvas` and `overscroll-behavior: none;` on `html, body`.
- Refactor `src/ui/style.css` to be **mobile-first for landscape phones** (`360px`–`430px` tall):
  - Define `--safe-top`, `--safe-right`, `--safe-bottom`, `--safe-left` CSS variables from `env(safe-area-inset-*)`.
  - **Title screen**: Compact flex column centered vertically within `100dvh`; logo sized with `min(62vw, 56vh * 4.5, 420px)` on base (wait: let's measure ratio at apply time or use `width: min(360px, 54vw); max-height: 22vh; object-fit: contain;`) + tighter gap (`clamp(10px, 3vh, 28px)`) and compact button heights (`44px` minimum touch target, slightly narrower gap `8px`, two-column or compact stack so all 4 rows fit easily inside `360px` height!).
  - Progressive enhancement breakpoints:
    - `@media (min-height: 520px) and (min-width: 720px)`: tablets / small laptops (larger logo, bigger spacing/gaps).
    - `@media (min-height: 640px) and (min-width: 1024px)`: full desktop proportions matching the current look.
  - **Settings screen**: Compact vertical padding, `max-height: 100dvh`, buttons fit cleanly at `360px` height.
  - **Photos screen**: Flex column with `height: 100dvh`, `.photos-panel` uses `flex: 1 1 auto; min-height: 0;` so it fills exactly the available vertical space between heading and action buttons without clipping at `360px` height. Thumbnail grid columns start smaller (`minmax(110px, 1fr)`) and grow at wider breakpoints. Caption `<input>` font-size `>= 16px` (`clamp(16px, 2.2vw, 22px)` — `Caveat` at `22px` already satisfies this, explicitly ensure `>= 16px`). `.thumb-remove` enlarged to `34px`–`36px` touch target.
  - **Avatar screen**: Side-by-side landscape layout (`avatar` visible on left, compact `.avatar-panel` on right with `width: min(320px, 44vw)` and compact padding/gaps so it fits inside `360px` height). Enlarges to `min(360px, 100%)` on desktop.
  - **Pause overlay**: Compact title and button stack fitting inside `360px` height.
  - **Lightbox**: Flex column/row layout inside safe-area padding with `.polaroid` constrained by `max-height: calc(100dvh - 76px)` and image `max-height: calc(100dvh - 165px)` so polaroid, pin, caption, date, and counter never overflow vertically on `375px` tall screens. Keep `.nav.prev` / `.nav.next` visible at mobile landscape size as compact `44×44px` circular buttons pinned near the left/right safe edges (instead of hiding them under `640px`), AND add horizontal swipe detection (`pointerdown`/`pointerup` with `>= 45px` X threshold and dominant horizontal delta) on `.lightbox`.
  - **Copy adaptation**: Toggle a `data-input="touch" | "desktop"` attribute on `document.body` (or `root` elements) so CSS/JS cleanly swaps touch vs keyboard labels (`Toca para ver` / `Clic para ver`, `Cerrar` / `Cerrar (Esc)`, avatar hint without `<kbd>F5</kbd>`, controls toast).

## Risks / Trade-offs

- **[Risk] PlayCanvas `DualGestureSource` left/right split uses `window.innerWidth * 0.5`** → Acceptable in landscape where left/right halves are spacious; ensure action buttons sit in the HUD layer above the canvas with `pointer-events: auto` so touches on buttons never reach the canvas listener.
- **[Risk] `DualGestureSource` double-tap jump fires when the user double-taps the right side rapidly** → Keep an eye on accidental jumps during playtesting. Because the contextual inspect button is in the HUD (not the canvas), double-tap on the canvas won't trigger during polaroid inspection. If double-tap feels too sensitive in playtesting, we can disable `doubleTap` forwarding in `controller.ts` in favor of the dedicated Jump button.
- **[Risk] iOS Safari dynamic toolbar height (`100vh` vs `100dvh`)** → Use `100dvh` with `100%` / `100vh` fallback so menus never clip behind Safari's address bar.
- **[Risk] `screen.orientation.lock('landscape')` fails outside fullscreen or on iOS Safari** → Always wrap in `.catch(() => {})` and rely on the CSS + JS portrait rotate-device overlay as the guaranteed cross-browser guard.
- **[Risk] Desktop visual regressions during CSS mobile-first refactor** → Verify both compact mobile landscape (`667×375`, `844×390`), portrait (`390×844`), and desktop (`1280×720`) screenshots across menu screens and gameplay using Playwright/browser tooling during apply verification.
- **[Risk] Touch device with `window.blur` firing during native file picker on `Subir fotos`** → `window.blur` only pauses when `state.state === 'playing'`, so opening the file picker on the menu screen (`state === 'menu'`) is unaffected.
