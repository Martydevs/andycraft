import { createNeonClient } from '../neon/client';
import { fetchPhotoBlob, listPhotoMetadata } from '../neon/photos';

import type { Memory } from './manifest';
import { formatDate } from './manifest';

const METADATA_TIMEOUT_MS = 6000;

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
    const client = createNeonClient({ allowAnonymous: true });
    if (!client) {
        console.warn('[memories] Neon is not configured; using local memories/placeholders');
        return [];
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        const rows = await listPhotoMetadata(client, { signal: controller.signal });
        return rows.map<Memory>((row) => {
            const rawDate = row.taken_on ?? '';
            return {
                url: null,
                caption: row.caption || row.title || 'Un recuerdo',
                date: rawDate,
                dateLabel: formatDate(rawDate),
                photoId: row.id,
                loadBlob: async (signal?: AbortSignal) => {
                    const decoded = await fetchPhotoBlob(client, row.id, { signal });
                    return { blob: decoded.blob, objectUrl: decoded.objectUrl };
                }
            };
        });
    } catch (error) {
        console.warn('[memories] could not load Neon photos, falling back:', error);
        return [];
    } finally {
        window.clearTimeout(timer);
    }
};
