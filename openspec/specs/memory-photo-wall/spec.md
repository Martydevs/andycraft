# memory-photo-wall Specification

## Purpose

Loads persisted photos from Neon onto Andycraft's in-game polaroid photo wall using anonymous access, combining them cleanly with local manifest photos and placeholder cards without ever blocking the game from starting.

## Requirements

### Requirement: In-game photo wall loads persisted Neon photos at startup
The game SHALL fetch stored photo metadata and image blobs from Neon using anonymous read-only queries at startup and display them on the house's photo wall merged after any entries from `public/memories/memories.json`, ordered consistently (`sort_order`, `created_at`).

#### Scenario: Persisted Neon photos appear on the wall and in lightbox
- **WHEN** Neon contains uploaded photos and the player enters the house
- **THEN** the photo wall renders each Neon photo with its stored caption and formatted Spanish date, and clicking a polaroid opens the full photo in the lightbox

#### Scenario: Combined photo wall respects capacity bounds
- **WHEN** the sum of `memories.json` entries and Neon photos exceeds 24 cards
- **THEN** only the first 24 cards are displayed on the wall
- **WHEN** the sum is fewer than 12 cards
- **THEN** the remaining slots up to 12 are filled with pastel placeholder cards

### Requirement: Neon read failures never block game startup
If Neon environment variables are missing, the Data API is unreachable, or a photo blob fails to decode, the game SHALL still boot normally and fall back to `public/memories/memories.json` and pastel placeholder cards.

#### Scenario: Game boots with Neon unconfigured or offline
- **WHEN** `index.html` loads without valid Neon env variables or the Neon request fails/times out
- **THEN** a warning is logged, no unhandled rejection breaks initialization, and the game boots with `memories.json` entries and/or placeholder polaroids

#### Scenario: Individual photo blob fails to decode
- **WHEN** a Neon photo row loads its metadata successfully but its blob fetch or image decoding fails
- **THEN** that polaroid falls back to a pastel placeholder while the remaining photos continue to load normally

### Requirement: Photo blob decoding releases object URLs cleanly
The photo wall SHALL manage memory cleanly when decoding remote `bytea` payloads into textures and lightbox URLs, avoiding duplicate fetches of the same blob during a session and revoking any object URLs if the wall is rebuilt or torn down.

#### Scenario: Single load serves both wall texture and lightbox
- **WHEN** a Neon photo is loaded for the photo wall
- **THEN** its decoded image blob URL is reused when opening that memory in the lightbox without re-downloading the `bytea` payload from Neon
