import type { NeonDatabaseClient } from './client';
import type { PreparedImage } from './image';
import { decodeStoredImageBlob } from './image';
import type { AllowedImageType, PhotoMetadata, PhotoRow } from './types';
import { MAX_PHOTOS, TITLE_MAX } from './types';

const METADATA_COLUMNS = 'id, title, caption, taken_on, sort_order, created_at';

export type PhotoUploadInput = {
    title: string;
    caption: string;
    takenOn: string | null;
    image: PreparedImage;
};

export type PhotoMetadataPatch = {
    title?: string;
    caption?: string;
    takenOn?: string | null;
};

export type DecodedPhotoBlob = {
    blob: Blob;
    contentType: AllowedImageType;
    objectUrl: string;
};

const toMetadata = (
    row: Pick<PhotoRow, 'id' | 'title' | 'caption' | 'taken_on' | 'sort_order' | 'created_at'>
): PhotoMetadata => ({
    id: row.id,
    title: row.title,
    caption: row.caption,
    taken_on: row.taken_on,
    sort_order: row.sort_order,
    created_at: row.created_at
});

/**
 * Lists persisted photo metadata ordered by `sort_order ASC, created_at ASC`.
 * Never selects the binary `photo_blobs.data` column.
 */
export const listPhotoMetadata = async (
    client: NeonDatabaseClient,
    options: { signal?: AbortSignal } = {}
): Promise<PhotoMetadata[]> => {
    let query = client
        .from('photos')
        .select(METADATA_COLUMNS)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(MAX_PHOTOS);

    if (options.signal) {
        query = query.abortSignal(options.signal);
    }

    const { data, error } = await query;
    if (error) {
        throw new Error(error.message || 'No se pudieron cargar las fotos desde Neon.');
    }
    return (data ?? []).map(toMetadata);
};

/**
 * Fetches and decodes one photo's binary blob into a validated `Blob` and object URL.
 * Caller is responsible for revoking `objectUrl` when no longer needed.
 */
export const fetchPhotoBlob = async (
    client: NeonDatabaseClient,
    photoId: string,
    options: { signal?: AbortSignal } = {}
): Promise<DecodedPhotoBlob> => {
    let query = client
        .from('photo_blobs')
        .select('photo_id, content_type, byte_size, sha256, data')
        .eq('photo_id', photoId);

    if (options.signal) {
        query = query.abortSignal(options.signal);
    }

    const { data, error } = await query.single();
    if (error || !data) {
        throw new Error(error?.message || `No se encontró la imagen para ${photoId}.`);
    }

    const { blob, contentType } = decodeStoredImageBlob(data.content_type, data.data, data.byte_size);
    return {
        blob,
        contentType,
        objectUrl: URL.createObjectURL(blob)
    };
};

/** Fetches a photo blob and returns its validated object URL. */
export const fetchPhotoBlobUrl = async (
    client: NeonDatabaseClient,
    photoId: string,
    options: { signal?: AbortSignal } = {}
): Promise<string> => {
    const decoded = await fetchPhotoBlob(client, photoId, options);
    return decoded.objectUrl;
};

/**
 * Uploads a photo and its binary blob atomically via the `public.upload_photo` RPC.
 */
export const uploadPhoto = async (client: NeonDatabaseClient, input: PhotoUploadInput): Promise<PhotoMetadata> => {
    const cleanTitle = input.title.trim().slice(0, TITLE_MAX) || 'Recuerdo';
    const cleanCaption = input.caption.trim();

    const { data, error } = await client.rpc('upload_photo', {
        p_title: cleanTitle,
        p_caption: cleanCaption,
        p_taken_on: input.takenOn || null,
        p_content_type: input.image.contentType,
        p_sha256: input.image.sha256,
        p_data_hex: input.image.hexData
    });

    if (error || !data) {
        throw new Error(error?.message || 'No se pudo guardar la foto en Neon.');
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
        throw new Error('Neon no devolvió la foto creada.');
    }
    return toMetadata(row);
};

/**
 * Updates editable metadata fields on `public.photos`.
 */
export const updatePhotoMetadata = async (
    client: NeonDatabaseClient,
    id: string,
    patch: PhotoMetadataPatch
): Promise<PhotoMetadata> => {
    const update: { title?: string; caption?: string; taken_on?: string | null } = {};
    if (patch.title !== undefined) {
        update.title = patch.title.trim().slice(0, TITLE_MAX) || 'Recuerdo';
    }
    if (patch.caption !== undefined) {
        update.caption = patch.caption.trim();
    }
    if (patch.takenOn !== undefined) {
        update.taken_on = patch.takenOn || null;
    }

    const { data, error } = await client.from('photos').update(update).eq('id', id).select(METADATA_COLUMNS).single();

    if (error || !data) {
        throw new Error(error?.message || 'No se pudieron guardar los cambios.');
    }
    return toMetadata(data);
};

/**
 * Deletes a photo row from `public.photos` (cascades to `public.photo_blobs`).
 */
export const deletePhoto = async (client: NeonDatabaseClient, id: string): Promise<void> => {
    const { error } = await client.from('photos').delete().eq('id', id);
    if (error) {
        throw new Error(error.message || 'No se pudo eliminar la foto.');
    }
};
