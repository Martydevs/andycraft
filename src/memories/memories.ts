import type { AppBase, Entity } from 'playcanvas';

import type { PhotoMetadata } from '../neon/types';

import type { Interaction } from './interact';
import { createInteraction } from './interact';
import type { Memory } from './manifest';
import { CAPTION_MAX, displayCaptionFor, formatDate, mergeMemories } from './manifest';
import type { CachedPhotoBlob, NeonMemoryService } from './neon-memories';
import type { WallRect } from './photo-wall';
import { PhotoWall } from './photo-wall';

type Callbacks = Parameters<typeof createInteraction>[3];

const SYNC_INTERVAL_MS = 30_000;
const SYNC_COOLDOWN_MS = 5_000;

export type MemoriesSyncEvent =
    | { kind: 'metadata'; changedIds: string[] }
    | { kind: 'structure'; previousIds: string[]; added: number; removed: number };

export type CreateMemoriesOptions = {
    neon: NeonMemoryService;
    isEditing?: () => boolean;
    onSync?: (event: MemoriesSyncEvent) => void;
};

export type Memories = {
    readonly list: Memory[];
    readonly wall: PhotoWall;
    readonly interaction: Interaction;
    /** Starts the developing sequence (the first time she walks in). */
    develop(): void;
    /** Rebuilds the wall with the given remote memories after the manifest's memories. */
    rebuild(remote: Memory[]): void;
    /** Persists a caption edit to Neon and immediately redraws the 3D polaroid frame. */
    saveCaption(photoId: string, caption: string): Promise<Memory>;
    /** Polls Neon once and applies metadata or structural updates. */
    syncFromNeon(options?: { force?: boolean }): Promise<void>;
    /** Applies any deferred structural sync once caption editing finishes. */
    flushPendingSync(): void;
    /** Starts automatic background wall syncing (30s visible interval + focus/visibility). */
    startSync(): void;
    /** Stops background syncing, destroys the wall, and revokes all cached blob URLs. */
    destroy(): void;
};

const rowsEqual = (a: PhotoMetadata[], b: PhotoMetadata[]) =>
    a.length === b.length &&
    a.every(
        (row, i) =>
            row.id === b[i].id &&
            row.title === b[i].title &&
            row.caption === b[i].caption &&
            (row.taken_on ?? '') === (b[i].taken_on ?? '') &&
            row.sort_order === b[i].sort_order
    );

const sameStructure = (a: PhotoMetadata[], b: PhotoMetadata[]) =>
    a.length === b.length && a.every((row, i) => row.id === b[i].id);

/**
 * Owns the photo wall, its crosshair interaction, the Neon blob/objectURL cache, in-game caption
 * persistence, and live background wall syncing. Photos load lazily after each structural build.
 */
export const createMemories = (
    app: AppBase,
    rect: WallRect,
    manifest: Memory[],
    initialRemoteRows: PhotoMetadata[],
    camera: Entity,
    canvas: HTMLCanvasElement,
    callbacks: Callbacks,
    options: CreateMemoriesOptions
): Memories => {
    const { neon } = options;
    const blobCache = new Map<string, CachedPhotoBlob>();
    let activePhotoIds = new Set<string>();
    let lastRows: PhotoMetadata[] = [...initialRemoteRows];
    let list: Memory[] = [];
    let wall: PhotoWall | null = null;
    let interaction: Interaction | null = null;
    let developed = false;
    let destroyed = false;

    let mutationVersion = 0;
    let savingCount = 0;
    let syncing = false;
    let pendingSync = false;
    let lastSyncAttempt = 0;

    let syncStarted = false;
    let syncTimer = 0;

    const revokeUnusedBlobs = () => {
        for (const [id, cached] of blobCache) {
            if (!activePhotoIds.has(id)) {
                URL.revokeObjectURL(cached.objectUrl);
                blobCache.delete(id);
            }
        }
    };

    const rowToMemory = (row: PhotoMetadata): Memory => {
        const rawDate = row.taken_on ?? '';
        const cached = blobCache.get(row.id);
        return {
            url: cached?.objectUrl ?? null,
            caption: displayCaptionFor(row.caption, row.title),
            date: rawDate,
            dateLabel: formatDate(rawDate),
            photoId: row.id,
            photoCaption: row.caption,
            photoTitle: row.title,
            loadBlob: async (signal?: AbortSignal) => {
                const hit = blobCache.get(row.id);
                if (hit) {
                    return { blob: hit.blob, objectUrl: hit.objectUrl, managed: true };
                }
                const loaded = await neon.fetchBlob(row.id, signal);
                if (destroyed || !activePhotoIds.has(row.id)) {
                    URL.revokeObjectURL(loaded.objectUrl);
                    throw new DOMException('Aborted', 'AbortError');
                }
                const existing = blobCache.get(row.id);
                if (existing) {
                    URL.revokeObjectURL(loaded.objectUrl);
                    return { blob: existing.blob, objectUrl: existing.objectUrl, managed: true };
                }
                blobCache.set(row.id, loaded);
                return { blob: loaded.blob, objectUrl: loaded.objectUrl, managed: true };
            }
        };
    };

    const build = (remoteMemories: Memory[]) => {
        interaction?.destroy();
        wall?.destroy();
        list = mergeMemories(manifest, remoteMemories);
        activePhotoIds = new Set(list.flatMap((memory) => (memory.photoId ? [memory.photoId] : [])));
        revokeUnusedBlobs();
        wall = new PhotoWall(app, rect, list);
        interaction = createInteraction(camera, canvas, wall, callbacks);
        if (developed) {
            // she has already seen them develop; show the new wall finished
            wall.develop();
            wall.update(60);
        }
        void wall.loadPhotos();
    };
    build(lastRows.map(rowToMemory));

    const applyRows = (nextRows: PhotoMetadata[]) => {
        if (rowsEqual(lastRows, nextRows)) {
            return;
        }
        if (sameStructure(lastRows, nextRows)) {
            const changedIds: string[] = [];
            nextRows.forEach((row, i) => {
                const prev = lastRows[i];
                const changed =
                    prev.title !== row.title ||
                    prev.caption !== row.caption ||
                    (prev.taken_on ?? '') !== (row.taken_on ?? '') ||
                    prev.sort_order !== row.sort_order;
                if (!changed) {
                    return;
                }
                const listIndex = list.findIndex((memory) => memory.photoId === row.id);
                if (listIndex >= 0) {
                    const memory = list[listIndex];
                    const nextDisplay = displayCaptionFor(row.caption, row.title);
                    const captionChanged = memory.caption !== nextDisplay;
                    memory.photoCaption = row.caption;
                    memory.photoTitle = row.title;
                    memory.caption = nextDisplay;
                    memory.date = row.taken_on ?? '';
                    memory.dateLabel = formatDate(memory.date);
                    if (captionChanged) {
                        wall!.updateCaption(listIndex, nextDisplay);
                    }
                }
                changedIds.push(row.id);
            });
            lastRows = nextRows;
            if (changedIds.length > 0) {
                options.onSync?.({ kind: 'metadata', changedIds });
            }
            return;
        }

        if (options.isEditing?.()) {
            pendingSync = true;
            return;
        }

        const previousIds = lastRows.map((row) => row.id);
        const prevIdSet = new Set(previousIds);
        const nextIdSet = new Set(nextRows.map((row) => row.id));
        const added = nextRows.filter((row) => !prevIdSet.has(row.id)).length;
        const removed = lastRows.filter((row) => !nextIdSet.has(row.id)).length;
        lastRows = nextRows;
        build(nextRows.map(rowToMemory));
        options.onSync?.({ kind: 'structure', previousIds, added, removed });
    };

    const syncFromNeon = async ({ force = false }: { force?: boolean } = {}) => {
        if (destroyed || !neon.configured) {
            return;
        }
        if (savingCount > 0 || syncing) {
            if (force) {
                pendingSync = true;
            }
            return;
        }
        const now = Date.now();
        if (!force && now - lastSyncAttempt < SYNC_COOLDOWN_MS) {
            return;
        }
        if (force) {
            pendingSync = false;
        }
        syncing = true;
        lastSyncAttempt = now;
        const startVersion = mutationVersion;
        try {
            const rows = await neon.fetchMetadata();
            if (destroyed || !rows || mutationVersion !== startVersion) {
                return;
            }
            applyRows(rows);
        } finally {
            syncing = false;
            if (!destroyed && pendingSync && savingCount === 0 && !options.isEditing?.()) {
                void syncFromNeon({ force: true });
            }
        }
    };

    const flushPendingSync = () => {
        if (destroyed || !pendingSync || savingCount > 0 || options.isEditing?.()) {
            return;
        }
        void syncFromNeon({ force: true });
    };

    const saveCaption = async (photoId: string, caption: string): Promise<Memory> => {
        const clean = caption.trim().slice(0, CAPTION_MAX);
        savingCount++;
        mutationVersion++;
        try {
            const updated = await neon.saveCaption(photoId, clean);
            mutationVersion++;
            const rowIndex = lastRows.findIndex((row) => row.id === photoId);
            if (rowIndex >= 0) {
                lastRows = lastRows.map((row, i) => (i === rowIndex ? updated : row));
            }
            const listIndex = list.findIndex((memory) => memory.photoId === photoId);
            if (listIndex >= 0) {
                const memory = list[listIndex];
                memory.photoCaption = updated.caption;
                memory.photoTitle = updated.title;
                memory.caption = displayCaptionFor(updated.caption, updated.title);
                memory.date = updated.taken_on ?? '';
                memory.dateLabel = formatDate(memory.date);
                wall!.updateCaption(listIndex, memory.caption);
                return memory;
            }
            return rowToMemory(updated);
        } finally {
            savingCount--;
            if (!destroyed && savingCount === 0 && pendingSync && !options.isEditing?.()) {
                void syncFromNeon({ force: true });
            }
        }
    };

    const onVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
            void syncFromNeon();
        }
    };

    const onWindowFocus = () => {
        void syncFromNeon();
    };

    const startSync = () => {
        if (destroyed || syncStarted || !neon.configured) {
            return;
        }
        syncStarted = true;
        lastSyncAttempt = Date.now();
        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('focus', onWindowFocus);
        syncTimer = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                void syncFromNeon();
            }
        }, SYNC_INTERVAL_MS);
    };

    const destroy = () => {
        if (destroyed) {
            return;
        }
        destroyed = true;
        if (syncStarted) {
            syncStarted = false;
            window.clearInterval(syncTimer);
            document.removeEventListener('visibilitychange', onVisibilityChange);
            window.removeEventListener('focus', onWindowFocus);
        }
        interaction?.destroy();
        interaction = null;
        wall?.destroy();
        wall = null;
        for (const cached of blobCache.values()) {
            URL.revokeObjectURL(cached.objectUrl);
        }
        blobCache.clear();
        activePhotoIds.clear();
    };

    return {
        get list() {
            return list;
        },
        get wall() {
            return wall!;
        },
        get interaction() {
            return interaction!;
        },
        develop() {
            developed = true;
            wall!.develop();
        },
        rebuild: build,
        saveCaption,
        syncFromNeon,
        flushPendingSync,
        startSync,
        destroy
    };
};
