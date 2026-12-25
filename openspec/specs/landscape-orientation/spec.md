# landscape-orientation Specification

## Purpose

Restricts the game to horizontal (landscape) viewing across all menu and gameplay states so the world, menus, and touch controls remain properly framed and usable.

## Requirements

### Requirement: Blocking rotate-device overlay in portrait orientation
The application SHALL display a full-screen blocking overlay in Spanish whenever the viewport is in portrait orientation (`height > width`), instructing the user to rotate their device horizontally to play.

#### Scenario: Opening the game in portrait orientation
- **WHEN** a user loads the application on a viewport in portrait orientation
- **THEN** the rotate-device overlay covers the entire viewport above both the menu and the HUD, and underlying menu or gameplay controls cannot be interacted with

#### Scenario: Rotating from portrait to landscape
- **WHEN** the user rotates the device (or resizes the viewport) from portrait to landscape orientation
- **THEN** the rotate-device overlay disappears and the currently active menu or overlay becomes interactive again

### Requirement: Automatic gameplay pause on portrait rotation
The system SHALL pause active gameplay whenever the viewport enters portrait orientation so the player cannot move or fall while the view is blocked.

#### Scenario: Rotating to portrait during active play
- **WHEN** the game is in the playing state and the viewport transitions from landscape to portrait
- **THEN** the game transitions to the paused state and displays the rotate-device overlay above the pause overlay

#### Scenario: Returning to landscape after portrait pause
- **WHEN** the user rotates back to landscape after being paused by portrait orientation
- **THEN** the rotate-device overlay closes and the game remains in the paused state until the user explicitly chooses to resume

### Requirement: Best-effort native landscape orientation lock
The system SHALL attempt to request landscape screen orientation lock when supported by the browser upon starting play from a user gesture, and SHALL fail silently without blocking gameplay when unsupported or rejected.

#### Scenario: Browser supports orientation lock in fullscreen
- **WHEN** the user starts playing on a device that supports `screen.orientation.lock('landscape')`
- **THEN** the system attempts the lock without throwing an error

#### Scenario: Browser does not support or rejects orientation lock
- **WHEN** the user starts playing on a browser where `screen.orientation.lock` is unavailable or rejects (such as iOS Safari or a non-fullscreen tab)
- **THEN** gameplay proceeds normally in landscape, and the portrait rotate-device overlay remains the fallback guard
