import type { NeonDatabaseClient } from '../neon/client';
import { createNeonClient } from '../neon/client';
import { fetchPhotoBlob, listPhotoMetadata, updatePhotoMetadata } from '../neon/photos';
import type { PhotoMetadata } from '../neon/types';

import type { Memory } from './manifest';
import { CAPTION_MAX, displayCaptionFor, formatDate } from './manifest';

const METADATA_TIMEOUT_MS = 6000;

export type CachedPhotoBlob = {
    blob: Blob;
    objectUrl: string;
};

export type NeonMemoryService = {
    readonly configured: boolean;
    fetchMetadata(timeoutMs?: number): Promise<PhotoMetadata[] | null>;
    fetchBlob(photoId: string, signal?: AbortSignal): Promise<CachedPhotoBlob>;
    saveCaption(photoId: string, caption: string): Promise<PhotoMetadata>;
};

/**
 * Creates a reusable Neon memories service backed by a single anonymous-capable client instance.
 * Missing configuration, network failures, or timeouts log a warning and degrade gracefully so
 * game startup and background wall sync never throw unhandled rejections.
 */
export const createNeonMemoryService = (): NeonMemoryService => {
    const client: NeonDatabaseClient | null = createNeonClient({ allowAnonymous: true });
    let warnedUnconfigured = false;

    const fetchMetadata = async (timeoutMs = METADATA_TIMEOUT_MS): Promise<PhotoMetadata[] | null> => {
        if (!client) {
            if (!warnedUnconfigured) {
                warnedUnconfigured = true;
                console.warn('[memories] Neon is not configured; using local memories/placeholders');
            }
            return null;
        }

        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await listPhotoMetadata(client, { signal: controller.signal });
        } catch (error) {
            console.warn('[memories] could not load Neon photos, falling back:', error);
            return null;
        } finally {
            window.clearTimeout(timer);
        }
    };

    const fetchBlob = async (photoId: string, signal?: AbortSignal): Promise<CachedPhotoBlob> => {
        if (!client) {
            throw new Error('Neon no está configurado.');
        }
        const decoded = await fetchPhotoBlob(client, photoId, { signal });
        return { blob: decoded.blob, objectUrl: decoded.objectUrl };
    };

    const saveCaption = async (photoId: string, caption: string): Promise<PhotoMetadata> => {
        if (!client) {
            throw new Error('Neon no está configurado.');
        }
        const clean = caption.trim().slice(0, CAPTION_MAX);
        return updatePhotoMetadata(client, photoId, { caption: clean });
    };

    return {
        configured: client !== null,
        fetchMetadata,
        fetchBlob,
        saveCaption
    };
};

/**
 * Fetches persisted photo metadata from Neon using anonymous read-only access.
 * Each returned `Memory` carries a lazy `loadBlob` callback so `PhotoWall.loadPhotos()` can
 * download each binary payload once (at concurrency 2) and reuse the resulting object URL for
 * both the wall texture and the lightbox.
 *
 * Missing configuration, network failures, or timeouts log a warning and resolve to `[]` so
 * game startup is never blocked.
 */
export const loadNeonMemories = async (timeoutMs = METADATA_TIMEOUT_MS): Promise<Memory[]> => {
    const service = createNeonMemoryService();
    const rows = await service.fetchMetadata(timeoutMs);
    if (!rows) {
        return [];
    }
    return rows.map<Memory>((row) => {
        const rawDate = row.taken_on ?? '';
        return {
            url: null,
            caption: displayCaptionFor(row.caption, row.title),
            date: rawDate,
            dateLabel: formatDate(rawDate),
            photoId: row.id,
            photoCaption: row.caption,
            photoTitle: row.title,
            loadBlob: (signal?: AbortSignal) => service.fetchBlob(row.id, signal)
        };
    });
};
