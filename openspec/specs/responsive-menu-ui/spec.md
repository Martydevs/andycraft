# responsive-menu-ui Specification

## Purpose

Provides a mobile-first, safe-area-aware responsive interface across the title menu, derived menu screens, pause overlay, and memory lightbox so every screen fits and remains comfortably tappable on short landscape phones as well as tablets and desktop monitors.

## Requirements

### Requirement: Viewport and safe-area framing
The interface SHALL cover the full display including notched screen edges and respect safe-area insets for all interactive controls, panels, and HUD chrome.

#### Scenario: Viewing on a notched phone in landscape
- **WHEN** the application is rendered on a landscape device with non-zero safe-area insets
- **THEN** menu buttons, panels, lightbox controls, and corner HUD actions sit inside the safe area and are not obscured by display cutouts or system gesture bars

#### Scenario: Preventing accidental browser pan and zoom on the game canvas
- **WHEN** a user touches and drags on the gameplay canvas
- **THEN** the browser does not scroll, bounce, or trigger pinch-zoom on the page

### Requirement: No vertical clipping on short landscape viewports
The title menu, settings screen, photo upload screen, avatar picker, goodbye screen, pause overlay, and memory lightbox SHALL fit completely within short landscape phone viewports (down to `360px` viewport height) without clipping primary actions or requiring page scroll.

#### Scenario: Title menu on a compact landscape phone
- **WHEN** the title screen is displayed at `667×375` or `844×390`
- **THEN** the logo, edition subtitle, splash text, and all five action buttons (`Jugar`, `Subir fotos`, `Avatar`, `Ajustes`, `Salir`) are completely visible and tappable within the viewport

#### Scenario: Derived menu screens on a compact landscape phone
- **WHEN** the user opens `Ajustes`, `Subir fotos`, `Avatar`, or `Salir` (goodbye) at `667×375` or `844×390`
- **THEN** each screen's heading, panel content, and primary action buttons fit inside the viewport, with internal scrolling limited to the photo thumbnail grid when many photos are uploaded

#### Scenario: Photo upload caption input avoids mobile auto-zoom
- **WHEN** a user taps a photo caption text input on a mobile browser
- **THEN** the browser does not zoom the viewport because the input font size is at least `16px`

### Requirement: Progressive enhancement for larger screens
Base styles SHALL target compact landscape mobile screens first and expand spacing, typography, logo size, and panel dimensions progressively as viewport width and height grow for tablets and desktop monitors.

#### Scenario: Viewing on a desktop viewport
- **WHEN** the application is opened on a desktop viewport (e.g. `1280×720` or larger)
- **THEN** the title logo, buttons, panels, avatar side panel, pause overlay, and memory lightbox retain balanced desktop proportions

### Requirement: Touch-accessible controls and lightbox swipe navigation
Interactive buttons across menus, photo cards, pause overlay, and the memory lightbox SHALL provide comfortable touch targets, and the memory lightbox SHALL support horizontal swipe gestures to navigate between memories on all viewport sizes.

#### Scenario: Swiping through memories in the lightbox
- **WHEN** the user swipes left or right across the lightbox polaroid on a touch device
- **THEN** swiping left advances to the next memory and swiping right returns to the previous memory

#### Scenario: Navigating memories with buttons on landscape mobile
- **WHEN** the memory lightbox is open on a landscape phone viewport
- **THEN** the close button, photo, caption, date, counter, and previous/next controls remain visible, tappable, and non-overlapping
