# neon-photo-storage Specification

## Purpose

Secures and encapsulates all client-side communication with Neon Auth (anonymous token) and Neon Data API for storing, listing, updating, and deleting photos and their binary blobs directly from the browser without a custom backend server.

## Requirements

### Requirement: Client-side SDK configuration exposes only public endpoints
The client bundle SHALL read only public endpoint URLs (`VITE_NEON_AUTH_URL` and `VITE_NEON_DATA_API_URL`) and MUST NEVER require, import, or bundle database connection strings, Postgres passwords, service-role keys, or S3 credentials.

#### Scenario: Repository excludes local environment file
- **WHEN** changes are committed to source control
- **THEN** `.env` is ignored by `.gitignore` and `.env.example` lists only the two empty `VITE_NEON_*` keys

#### Scenario: Invalid or missing endpoint URLs fail cleanly
- **WHEN** the client factory is initialized with a missing, empty, or non-HTTPS URL (outside localhost)
- **THEN** initialization returns an explicit unconfigured state rather than issuing malformed requests

### Requirement: Database enforces Row Level Security and least-privilege grants
The Neon Postgres database SHALL enable Row Level Security (RLS) on `public.photos`, `public.photo_blobs`, and `public.schema_migrations` with explicit policies allowing public photo management for the private two-person album while locking down internal tables and non-editable columns.

#### Scenario: Internal schema_migrations table is unreachable from client SDK
- **WHEN** either `anonymous` or `authenticated` attempts any operation on `public.schema_migrations`
- **THEN** Postgres denies the request due to revoked privileges and enabled RLS with no permissive policies

#### Scenario: Client roles can manage photos through scoped grants
- **WHEN** the client accesses `public.photos` and `public.photo_blobs` via Neon Data API
- **THEN** `SELECT`, `INSERT`, `DELETE`, `UPDATE` (restricted to `title`, `caption`, `note`, `taken_on`, `sort_order` on `photos`), and `upload_photo` RPC calls are permitted under explicit RLS policies

### Requirement: Public self-signup is disabled in Neon Auth
Neon Auth SHALL disable email/password self-signup (`disable_sign_up: true`) across both `development` and `production` branches while still issuing anonymous JWT tokens for Data API access.

#### Scenario: Visitor attempts self-registration
- **WHEN** a client attempts to call email/password sign-up against the Neon Auth endpoint
- **THEN** Neon Auth rejects the registration request

### Requirement: Photo uploads are atomic and validated both client-side and database-side
The storage layer SHALL optimize and validate images on the client before upload and persist metadata (`public.photos`) and binary data (`public.photo_blobs`) atomically so partial/orphan rows cannot occur.

#### Scenario: Client-side validation and optimization before upload
- **WHEN** a user uploads a supported image (`image/jpeg`, `image/png`, or `image/webp`)
- **THEN** the client verifies actual file type and size limit, decodes the image honoring EXIF orientation, resizes oversized images to fit within a maximum dimension, re-encodes to WebP (with JPEG fallback) under the database byte limit (stripping EXIF metadata), and computes the SHA-256 hex digest before calling Neon

#### Scenario: Atomic insert via RPC rejects invalid payloads
- **WHEN** a client calls the atomic upload RPC with valid metadata and image payload
- **THEN** both `public.photos` and `public.photo_blobs` rows are created in a single transaction; if the total photo count would exceed 24, or `content_type` is not an allowed image MIME type, or `byte_size` exceeds the enforced limit or does not match the blob length, or `sha256` format/digest does not match, or `title` is empty/too long, the transaction rolls back and no orphan row is created

#### Scenario: Deleting a photo cascades to its blob
- **WHEN** a client deletes a row from `public.photos`
- **THEN** the corresponding `public.photo_blobs` row is automatically deleted by foreign-key cascade

### Requirement: Client decodes photo payloads safely without XSS or memory leaks
When reading photos from Neon, the client SHALL treat all text fields as plain text, validate image MIME types against an explicit allowlist before constructing object URLs, and revoke created object URLs when photos are removed or destroyed.

#### Scenario: Stored caption contains HTML or script characters
- **WHEN** a photo row contains `<script>` or HTML tags in `title`, `caption`, or `note`
- **THEN** the UI renders the literal text using safe DOM text assignment (`textContent` / canvas `fillText`) and never interprets it as HTML

#### Scenario: Blob MIME type outside allowlist
- **WHEN** a `photo_blobs` record reports a `content_type` outside `image/jpeg`, `image/png`, and `image/webp`
- **THEN** the client refuses to create a renderable image URL for that record and treats it as a failed/placeholder image
