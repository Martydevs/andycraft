# Proposal

## Why

Andycraft is currently built around desktop assumptions: menus overflow vertically on short landscape phone screens, `game-state.ts` immediately pauses gameplay whenever `requestPointerLock()` fails (making touch devices unplayable), polaroid interaction requires active pointer lock, and there are no on-screen touch controls or orientation guards. Adapting the UI to be mobile-first with landscape-only enforcement and touch gameplay controls makes the game genuinely playable and polished on phones and tablets while preserving the existing desktop experience.

## What Changes

- **Landscape-only orientation enforcement**: Restrict the game to horizontal (landscape) view across menus and gameplay. Show a blocking Spanish rotate-device overlay whenever the viewport is in portrait orientation, pause active gameplay while portrait is active, and attempt `screen.orientation.lock('landscape')` best-effort on supported browsers when entering play or fullscreen.
- **Mobile-first responsive menu and overlay UI**: Refactor `src/ui/style.css` and HTML viewport configuration (`index.html`) from desktop-first (`max-width: 640px`) to mobile-first layouts tuned for short landscape mobile screens (e.g. `667×375`–`932×430`) with progressive enhancement for tablets and desktop. Ensure safe-area inset handling for notched devices, no vertical clipping across the title screen, settings, photos upload, avatar picker, goodbye screen, pause overlay, and polaroid lightbox, adequate touch target sizes, and touch swipe navigation in the lightbox.
- **Touch-ready game state and controls**:
  - Update the game state machine (`src/game-state.ts`) so touch-mode sessions do not require pointer lock and do not auto-pause on pointer-lock refusal.
  - Enable polaroid raycast hover and tap/button inspection (`src/memories/interact.ts`) during touch play without requiring `document.pointerLockElement === canvas`.
  - Expose visible virtual movement joystick feedback (paired with PlayCanvas `FirstPersonController`'s built-in `DualGestureSource`) on the left half of the screen and frame-rate-independent touch-drag look on the right half.
  - Add dedicated on-screen touch HUD controls during play: jump, pause, camera view toggle (replacing `F5`), music toggle (replacing `M`), and a contextual polaroid inspect action when aiming at a memory.
  - Adapt desktop keyboard-only copy (controls toast, avatar picker hint, lightbox close button label) for touch sessions.
- **Zero visual/behavioral regression on desktop**: Keyboard + pointer-lock mouse flow remains unchanged when playing with a mouse/desktop viewport.

## Capabilities

### New Capabilities

- `landscape-orientation`: Enforces horizontal (landscape) viewing across the application with a blocking rotate-device overlay in portrait orientation, automatic pause while portrait is active during play, and best-effort orientation lock where supported.
- `responsive-menu-ui`: Provides a mobile-first, safe-area-aware responsive UI for the title menu, settings, photo uploads, avatar picker, goodbye screen, pause overlay, and memory lightbox, supporting short landscape mobile viewports, touch-sized controls, and lightbox swipe navigation.
- `touch-gameplay-controls`: Enables full gameplay on touch devices without pointer lock, including non-blocking state transitions, virtual movement joystick visualization, frame-rate-independent touch-drag camera look, on-screen action buttons (jump, pause, camera view, music, inspect), and touch-appropriate HUD copy.

### Modified Capabilities

<!-- None. No existing specs exist under openspec/specs/. -->

## Impact

- **Affected files**: `index.html`, `src/ui/style.css`, `src/ui/menu.ts`, `src/ui/hud.ts`, `src/game-state.ts`, `src/player/controller.ts`, `src/memories/interact.ts`, `src/main.ts` (plus small new UI/orientation helper module(s) if introduced during design, e.g. `src/ui/orientation.ts` or `src/ui/touch-controls.ts`, and input-mode detection helper).
- **Dependencies**: No new npm packages required. Reuses PlayCanvas's existing `FirstPersonController` (`DualGestureSource` + `joystick:left` event) and standard Web APIs (`matchMedia`, `screen.orientation`, Pointer/Touch Events).
- **APIs & browser behavior**: Uses `viewport-fit=cover` and CSS `env(safe-area-inset-*)`; uses `touch-action: none` on the gameplay canvas to prevent browser scrolling/zooming during play; respects iOS Safari limitations where `requestPointerLock` and `screen.orientation.lock` are unsupported or rejected.
