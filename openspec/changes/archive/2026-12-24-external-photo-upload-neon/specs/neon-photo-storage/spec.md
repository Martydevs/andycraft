# Spec Delta

## Purpose

Secures and encapsulates all client-side communication with Neon Auth and Neon Data API for storing, listing, updating, and deleting photos and their binary blobs directly from the browser without a custom backend server.

## ADDED Requirements

### Requirement: Client-side SDK configuration exposes only public endpoints
The client bundle SHALL read only public endpoint URLs (`VITE_NEON_AUTH_URL` and `VITE_NEON_DATA_API_URL`) and MUST NEVER require, import, or bundle database connection strings, Postgres passwords, service-role keys, or S3 credentials.

#### Scenario: Repository excludes local environment file
- **WHEN** changes are committed to source control
- **THEN** `.env` is ignored by `.gitignore` and `.env.example` lists only the two empty `VITE_NEON_*` keys

#### Scenario: Invalid or missing endpoint URLs fail cleanly
- **WHEN** the client factory is initialized with a missing, empty, or non-HTTPS URL (outside localhost)
- **THEN** initialization returns an explicit unconfigured state rather than issuing malformed requests

### Requirement: Database enforces Row Level Security and least-privilege grants
The Neon Postgres database SHALL enable Row Level Security (RLS) on `public.photos`, `public.photo_blobs`, and `public.schema_migrations` with explicit policies enforcing anonymous read-only access and authenticated-only mutations.

#### Scenario: Anonymous role is strictly read-only
- **WHEN** an unauthenticated request uses the anonymous Data API role
- **THEN** `SELECT` succeeds on `public.photos` and `public.photo_blobs`, while `INSERT`, `UPDATE`, `DELETE`, and RPC upload calls are rejected by Postgres

#### Scenario: Authenticated role can manage photos but not migrations
- **WHEN** a signed-in user makes Data API requests
- **THEN** the user can `SELECT`, `INSERT`, `UPDATE`, and `DELETE` on `public.photos` and `public.photo_blobs` via RLS-allowed paths, and any access to `public.schema_migrations` is denied

#### Scenario: Internal schema_migrations table is unreachable from client SDK
- **WHEN** either `anonymous` or `authenticated` attempts any operation on `public.schema_migrations`
- **THEN** Postgres denies the request due to revoked privileges and enabled RLS with no permissive policies

### Requirement: Public self-signup is disabled in Neon Auth
Neon Auth SHALL NOT allow arbitrary unauthenticated visitors to register new accounts once the authorized user accounts are provisioned, and production origins SHALL be explicitly registered in `trusted_origins`.

#### Scenario: Stranger attempts self-registration
- **WHEN** an unauthenticated client attempts to call sign-up against the Neon Auth endpoint after lockdown
- **THEN** Neon Auth rejects the registration request

### Requirement: Photo uploads are atomic and validated both client-side and database-side
The storage layer SHALL optimize and validate images on the client before upload and persist metadata (`public.photos`) and binary data (`public.photo_blobs`) atomically so partial/orphan rows cannot occur.

#### Scenario: Client-side validation and optimization before upload
- **WHEN** a user uploads a supported image (`image/jpeg`, `image/png`, or `image/webp`)
- **THEN** the client verifies actual file type and size limit, decodes the image honoring EXIF orientation, resizes oversized images to fit within a maximum dimension, re-encodes to WebP (with JPEG fallback) under the database byte limit, and computes the SHA-256 hex digest before calling Neon

#### Scenario: Atomic insert via RPC rejects invalid payloads
- **WHEN** an authenticated client calls the atomic upload RPC with valid metadata and image payload
- **THEN** both `public.photos` and `public.photo_blobs` rows are created in a single transaction; if the total photo count would exceed 24, or `content_type` is not an allowed image MIME type, or `byte_size` exceeds the enforced limit or does not match the blob length, or `sha256` format is invalid, or `title` is empty/too long, the transaction rolls back and no orphan row is created

#### Scenario: Deleting a photo cascades to its blob
- **WHEN** an authenticated client deletes a row from `public.photos`
- **THEN** the corresponding `public.photo_blobs` row is automatically deleted by foreign-key cascade

### Requirement: Client decodes photo payloads safely without XSS or memory leaks
When reading photos from Neon, the client SHALL treat all text fields as plain text, validate image MIME types against an explicit allowlist before constructing object URLs, and revoke created object URLs when photos are removed or destroyed.

#### Scenario: Stored caption contains HTML or script characters
- **WHEN** a photo row contains `<script>` or HTML tags in `title`, `caption`, or `note`
- **THEN** the UI renders the literal text using safe DOM text assignment (`textContent` / canvas `fillText`) and never interprets it as HTML

#### Scenario: Blob MIME type outside allowlist
- **WHEN** a `photo_blobs` record reports a `content_type` outside `image/jpeg`, `image/png`, and `image/webp`
- **THEN** the client refuses to create a renderable image URL for that record and treats it as a failed/placeholder image
