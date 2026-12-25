-- Hardens public.photos, public.photo_blobs, and public.schema_migrations for safe
-- direct client-side access via @neondatabase/neon-js (Neon Auth anonymous token + Data API).
--
-- Security posture (private two-person album with public/no-login upload portal):
--   - public.schema_migrations: zero access for anonymous/authenticated; RLS enabled with no policies.
--   - public.photos & public.photo_blobs: RLS enabled; anonymous and authenticated roles can
--     SELECT, INSERT, UPDATE (metadata columns only on photos), and DELETE.
--   - public.upload_photo(...): SECURITY INVOKER atomic RPC enforcing capacity (<= 24),
--     MIME allowlist, byte_size <= 1 MiB, and server-side SHA-256 verification.

BEGIN;

-- 1. Schema usage for Data API roles
GRANT USAGE ON SCHEMA public TO anonymous, authenticated;

-- 2. Lock down public.schema_migrations completely from client roles
REVOKE ALL ON TABLE public.schema_migrations FROM PUBLIC, anonymous, authenticated;
ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;

-- 3. Reset grants on public.photos and public.photo_blobs to least privilege
REVOKE ALL ON TABLE public.photos FROM PUBLIC, anonymous, authenticated;
REVOKE ALL ON TABLE public.photo_blobs FROM PUBLIC, anonymous, authenticated;

GRANT SELECT, INSERT, DELETE ON TABLE public.photos TO anonymous, authenticated;
GRANT UPDATE (title, caption, note, taken_on, sort_order) ON TABLE public.photos TO anonymous, authenticated;

GRANT SELECT, INSERT, DELETE ON TABLE public.photo_blobs TO anonymous, authenticated;

-- 4. Enable Row Level Security and define explicit policies
ALTER TABLE public.photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_blobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS photos_select_public ON public.photos;
CREATE POLICY photos_select_public
    ON public.photos
    FOR SELECT
    TO anonymous, authenticated
    USING (true);

DROP POLICY IF EXISTS photos_insert_authenticated ON public.photos;
DROP POLICY IF EXISTS photos_insert_public ON public.photos;
CREATE POLICY photos_insert_public
    ON public.photos
    FOR INSERT
    TO anonymous, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS photos_update_authenticated ON public.photos;
DROP POLICY IF EXISTS photos_update_public ON public.photos;
CREATE POLICY photos_update_public
    ON public.photos
    FOR UPDATE
    TO anonymous, authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS photos_delete_authenticated ON public.photos;
DROP POLICY IF EXISTS photos_delete_public ON public.photos;
CREATE POLICY photos_delete_public
    ON public.photos
    FOR DELETE
    TO anonymous, authenticated
    USING (true);

DROP POLICY IF EXISTS photo_blobs_select_public ON public.photo_blobs;
CREATE POLICY photo_blobs_select_public
    ON public.photo_blobs
    FOR SELECT
    TO anonymous, authenticated
    USING (true);

DROP POLICY IF EXISTS photo_blobs_insert_authenticated ON public.photo_blobs;
DROP POLICY IF EXISTS photo_blobs_insert_public ON public.photo_blobs;
CREATE POLICY photo_blobs_insert_public
    ON public.photo_blobs
    FOR INSERT
    TO anonymous, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS photo_blobs_delete_authenticated ON public.photo_blobs;
DROP POLICY IF EXISTS photo_blobs_delete_public ON public.photo_blobs;
CREATE POLICY photo_blobs_delete_public
    ON public.photo_blobs
    FOR DELETE
    TO anonymous, authenticated
    USING (true);

-- 5. Data integrity CHECK constraints
ALTER TABLE public.photos DROP CONSTRAINT IF EXISTS photos_caption_len;
ALTER TABLE public.photos
    ADD CONSTRAINT photos_caption_len CHECK (length(caption) <= 120);

ALTER TABLE public.photos DROP CONSTRAINT IF EXISTS photos_note_len;
ALTER TABLE public.photos
    ADD CONSTRAINT photos_note_len CHECK (length(note) <= 500);

ALTER TABLE public.photo_blobs DROP CONSTRAINT IF EXISTS photo_blobs_content_type_check;
ALTER TABLE public.photo_blobs
    ADD CONSTRAINT photo_blobs_content_type_check
    CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp'));

ALTER TABLE public.photo_blobs DROP CONSTRAINT IF EXISTS photo_blobs_size_check;
ALTER TABLE public.photo_blobs
    ADD CONSTRAINT photo_blobs_size_check
    CHECK (byte_size > 0 AND byte_size <= 1048576 AND byte_size = octet_length(data));

ALTER TABLE public.photo_blobs DROP CONSTRAINT IF EXISTS photo_blobs_sha256_check;
ALTER TABLE public.photo_blobs
    ADD CONSTRAINT photo_blobs_sha256_check
    CHECK (sha256 ~ '^[0-9a-f]{64}$');

-- 6. Atomic SECURITY INVOKER RPC for inserting photo metadata + binary blob together
CREATE OR REPLACE FUNCTION public.upload_photo(
    p_title text,
    p_caption text DEFAULT '',
    p_taken_on date DEFAULT NULL,
    p_content_type text DEFAULT NULL,
    p_sha256 text DEFAULT NULL,
    p_data_hex text DEFAULT NULL
)
RETURNS public.photos
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_catalog
AS $$
DECLARE
    v_title text;
    v_caption text;
    v_sha256 text;
    v_hex text;
    v_bytes bytea;
    v_size integer;
    v_count integer;
    v_sort_order integer;
    v_photo public.photos;
BEGIN
    v_title := btrim(coalesce(p_title, ''));
    IF length(v_title) < 1 OR length(v_title) > 120 THEN
        RAISE EXCEPTION 'Photo title must be between 1 and 120 characters' USING ERRCODE = '22023';
    END IF;

    v_caption := btrim(coalesce(p_caption, ''));
    IF length(v_caption) > 120 THEN
        RAISE EXCEPTION 'Photo caption exceeds maximum length' USING ERRCODE = '22023';
    END IF;

    IF p_content_type IS NULL OR p_content_type NOT IN ('image/jpeg', 'image/png', 'image/webp') THEN
        RAISE EXCEPTION 'Unsupported image content type' USING ERRCODE = '22023';
    END IF;

    v_sha256 := lower(btrim(coalesce(p_sha256, '')));
    IF v_sha256 !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'Invalid SHA-256 digest format' USING ERRCODE = '22023';
    END IF;

    IF p_data_hex IS NULL OR length(p_data_hex) = 0 THEN
        RAISE EXCEPTION 'Photo binary payload is required' USING ERRCODE = '22023';
    END IF;

    v_hex := CASE
        WHEN left(p_data_hex, 2) = '\x' THEN substr(p_data_hex, 3)
        ELSE p_data_hex
    END;

    IF length(v_hex) = 0 OR length(v_hex) > 2097152 OR (length(v_hex) % 2) <> 0 THEN
        RAISE EXCEPTION 'Invalid or oversized photo payload' USING ERRCODE = '22023';
    END IF;

    v_bytes := decode(v_hex, 'hex');
    v_size := octet_length(v_bytes);
    IF v_size <= 0 OR v_size > 1048576 THEN
        RAISE EXCEPTION 'Photo exceeds maximum size of 1048576 bytes' USING ERRCODE = '22023';
    END IF;

    IF encode(sha256(v_bytes), 'hex') <> v_sha256 THEN
        RAISE EXCEPTION 'Photo SHA-256 checksum mismatch' USING ERRCODE = '22023';
    END IF;

    -- Serialize capacity check across concurrent uploads so total rows never exceed 24.
    PERFORM pg_advisory_xact_lock(hashtext('public.photos:upload_capacity'));

    SELECT count(*), coalesce(max(sort_order) + 1, 0)
    INTO v_count, v_sort_order
    FROM public.photos;

    IF v_count >= 24 THEN
        RAISE EXCEPTION 'Photo limit reached (maximum 24 photos)' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.photos (title, caption, taken_on, sort_order)
    VALUES (v_title, v_caption, p_taken_on, v_sort_order)
    RETURNING * INTO v_photo;

    INSERT INTO public.photo_blobs (photo_id, content_type, byte_size, sha256, data)
    VALUES (v_photo.id, p_content_type, v_size, v_sha256, v_bytes);

    RETURN v_photo;
END;
$$;

REVOKE ALL ON FUNCTION public.upload_photo(text, text, date, text, text, text) FROM PUBLIC, anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.upload_photo(text, text, date, text, text, text) TO anonymous, authenticated;

-- 7. Record migration application
INSERT INTO public.schema_migrations (name)
SELECT '002_harden_client_access.sql'
WHERE NOT EXISTS (
    SELECT 1 FROM public.schema_migrations WHERE name = '002_harden_client_access.sql'
);

COMMIT;
