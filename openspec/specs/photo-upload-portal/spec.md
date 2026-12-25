# photo-upload-portal Specification

## Purpose

Provides a dedicated Minecraft-themed web page outside the 3D game where Andrea and André can directly upload photos with polaroid captions and dates, edit existing metadata, and remove memories stored persistently in Neon.

## Requirements

### Requirement: Title menu links to the external upload page
The game title menu's "Subir fotos" action SHALL open the external upload web page (`upload.html`) in a new browser tab with `rel="noopener noreferrer"` and MUST NOT open the retired in-menu session-only photos screen.

#### Scenario: Clicking Subir fotos from the title menu
- **WHEN** a user clicks "Subir fotos" on the game's title menu
- **THEN** the browser opens `upload.html` in a new tab with safe opener isolation (`noopener`, `noreferrer`) while the game remains intact on its tab

#### Scenario: In-menu photos screen is removed
- **WHEN** the title menu is rendered
- **THEN** there is no in-menu session-only photo upload screen or hidden file input inside the game menu DOM

### Requirement: Upload page reuses the game's Minecraft-themed visual identity
The external upload page SHALL render in Spanish using the same visual identity as the game menu — including the stone-textured beveled buttons, carved stone `ANDYCRAFT` logo, pixel UI font (`VT323`), handwritten caption font (`Caveat`), polaroid thumbnail cards, dark translucent panels, and sunset-pink/cream color palette — and SHALL be usable on both desktop and mobile viewports without initializing the 3D game engine.

#### Scenario: Visual parity and responsive layout
- **WHEN** a user opens `upload.html` on a desktop or mobile browser
- **THEN** the page displays the Andycraft stone logo, stone-textured buttons, dark translucent panels, and pink/cream palette in Spanish with vertical scrolling enabled and no PlayCanvas canvas or WebGL context initialized

#### Scenario: Return link back to the game
- **WHEN** a user views the upload page
- **THEN** a clear Minecraft-styled button/link navigates back to the game (`index.html`)

### Requirement: Upload page opens directly into gallery management for the private album
Because the site is shared privately between two people, the external upload page SHALL load stored photos from Neon directly using an anonymous token and display the upload dropzone, polaroid gallery, and remaining-slot counter without requiring a login form.

#### Scenario: Opening upload page displays gallery manager
- **WHEN** a user opens `upload.html` with valid Neon configuration
- **THEN** the page fetches stored photos from Neon and displays the upload dropzone, remaining-slot counter (`X / 24`), and polaroid gallery

### Requirement: Users can upload photos with metadata
The upload page SHALL allow users to add image files via a file picker or drag-and-drop, enforce the remaining slot capacity up to the 24-card photo wall limit, show upload progress and per-file error feedback, and persist each valid photo with a title, optional caption, and date derived from file metadata (or today if unavailable).

#### Scenario: Uploading valid images via picker or drag-and-drop
- **WHEN** a user selects or drops one or more valid image files (JPEG, PNG, or WebP) within the remaining capacity
- **THEN** each image is validated, optimized, uploaded to Neon, and appended to the polaroid gallery with the remaining slot counter updated

#### Scenario: Rejecting unsupported files or oversized batches
- **WHEN** a user selects a non-image file, an unsupported MIME type (e.g., SVG/GIF/HTML), or more files than remaining capacity
- **THEN** rejected files are skipped and the page displays a Spanish notice explaining why they were not uploaded while still accepting valid files within capacity

#### Scenario: Upload failure leaves gallery consistent
- **WHEN** uploading a file fails due to network error or server rejection
- **THEN** the failed file is not left as a phantom card in the gallery and a Spanish error message is shown

### Requirement: Users can edit photo captions/dates and delete photos
The upload page SHALL let users edit a photo's caption (up to 40 characters to fit the polaroid frame) and date, and delete photos with an explicit confirmation step.

#### Scenario: Editing a polaroid caption
- **WHEN** a user edits a photo's caption and commits the change (blur or Enter)
- **THEN** the updated caption is persisted in Neon and visible confirmation is shown; on failure, the previous value is restored with an error message

#### Scenario: Deleting a photo requires confirmation
- **WHEN** a user clicks the remove control on a polaroid card and confirms deletion
- **THEN** the photo record and its image blob are removed from Neon, the card disappears from the gallery, and the remaining slot counter increases by one

#### Scenario: Cancelling deletion keeps the photo
- **WHEN** a user clicks the remove control and cancels the confirmation
- **THEN** no deletion request is sent and the photo remains intact

### Requirement: Upload page reports missing configuration gracefully
When Neon environment variables are missing or malformed, the upload page SHALL display a clear Spanish configuration error message instead of throwing an unhandled error or hanging on a blank screen.

#### Scenario: Missing Neon env configuration
- **WHEN** `upload.html` is loaded without valid Neon Auth or Data API URLs
- **THEN** the page displays a visible Spanish error panel indicating storage is not configured
