# touch-gameplay-controls Specification

## Purpose

Enables complete, responsive first-person exploration and polaroid memory interaction on touch devices without requiring pointer lock or a hardware keyboard, while keeping desktop keyboard-and-mouse controls unchanged.

## Requirements

### Requirement: Touch gameplay without pointer lock
On touch-mode sessions, starting, resuming, or closing the memory lightbox SHALL enter the playing state without requiring `document.pointerLockElement`, and SHALL NOT pause automatically when pointer lock is unavailable or refused.

#### Scenario: Starting the game on a touch device
- **WHEN** the user taps `Jugar` on a touch device where pointer lock is unsupported or rejected
- **THEN** the game transitions to the playing state and stays playing without falling back to the pause overlay

#### Scenario: Closing the memory lightbox on a touch device
- **WHEN** the user closes an open memory polaroid on a touch device
- **THEN** the game resumes playing directly without forcing a pause overlay

#### Scenario: Desktop mouse pointer-lock behavior remains intact
- **WHEN** the user plays on a desktop mouse session
- **THEN** starting, resuming, and closing the lightbox continue to request pointer lock, and losing pointer lock or blurring the window pauses the game

### Requirement: Dual-zone touch movement and camera look
During active touch play, dragging on the left half of the canvas SHALL move the player via a virtual joystick with visible ring and thumb feedback, and dragging on the right half of the canvas SHALL rotate the camera smoothly and independently of frame rate.

#### Scenario: Moving with the virtual joystick
- **WHEN** the user touches and drags on the left half of the canvas during play
- **THEN** a visual virtual joystick base and thumb appear at the touch position, track finger movement within its radius, move the player relative to the camera facing direction, and hide when the finger lifts

#### Scenario: Looking around with the right half of the canvas
- **WHEN** the user touches and drags on the right half of the canvas during play
- **THEN** the camera rotates proportionally to finger drag distance with consistent angular speed regardless of frame rate

#### Scenario: Touching action buttons does not interfere with joystick or look
- **WHEN** the user taps or holds an on-screen HUD action button (jump, pause, camera view, music, or inspect)
- **THEN** the button triggers its action without spawning the virtual joystick or rotating the camera

### Requirement: On-screen HUD action buttons for touch play
During active touch play, the HUD SHALL display reachable, safe-area-aware touch controls for jump, pause, camera view toggle, and music toggle.

#### Scenario: Jumping via the touch button
- **WHEN** the user taps the jump button while grounded in touch play
- **THEN** the player jumps using the same physics impulse as pressing Space on desktop

#### Scenario: Pausing, toggling camera view, and toggling music
- **WHEN** the user taps the pause, camera view, or music button during touch play
- **THEN** the game pauses, cycles the camera view (`first` → `behind` → `front`), or toggles music playback respectively, with the music icon/label reflecting enabled and available state

#### Scenario: Touch HUD controls are hidden on desktop mouse sessions
- **WHEN** the game is running in desktop mouse mode
- **THEN** the touch action buttons and virtual joystick elements are hidden

### Requirement: Polaroid memory interaction on touch devices
On touch play sessions, the crosshair raycast SHALL detect hovered polaroids without requiring pointer lock, and the user SHALL be able to open the hovered memory via a dedicated contextual inspect button or tapping the polaroid prompt.

#### Scenario: Looking at a polaroid in touch play
- **WHEN** the player aims the crosshair at a polaroid within interaction range during touch play
- **THEN** the crosshair changes to the heart icon and a tappable Spanish prompt (`Toca para ver`) appears

#### Scenario: Opening a hovered polaroid in touch play
- **WHEN** the user taps the inspect prompt/button while hovering a polaroid
- **THEN** the memory chime plays and the polaroid lightbox opens in the viewing state

### Requirement: Input-mode-appropriate HUD and menu copy
Text hints across the controls toast, avatar screen hint, and lightbox close button SHALL reflect the active input mode without showing irrelevant keyboard shortcuts on touch devices.

#### Scenario: Entering play on a touch device
- **WHEN** the player starts the game for the first time in touch mode
- **THEN** the introductory toast describes touch controls rather than `WASD`, `ratón`, `Espacio`, `F5`, or `Esc`

#### Scenario: Viewing lightbox and avatar hints on a touch device
- **WHEN** the user opens the avatar picker or memory lightbox in touch mode
- **THEN** the avatar hint does not mention `<kbd>F5</kbd>` and the lightbox close button reads `Cerrar` without `(Esc)`
