import type { AppBase } from 'playcanvas';
import { Entity } from 'playcanvas';

import { createRng } from '../world/rng';

import type { Memory } from './manifest';
import { POLAROID_H, POLAROID_W, Polaroid } from './polaroid';

export type WallRect = { minX: number; maxX: number; minY: number; maxY: number; z: number };

const DEVELOP_SECONDS = 3;
const DEVELOP_STAGGER = 0.22;

/**
 * The collage: a seeded, jittered grid of polaroids on the back wall. Photos load lazily after
 * the world is built, and the first time she walks in they "develop" one after another.
 */
export class PhotoWall {
    readonly root: Entity;

    readonly polaroids: Polaroid[] = [];

    private readonly app: AppBase;

    private readonly ownedObjectUrls: string[] = [];

    private readonly abortController = new AbortController();

    private developStart = -1;

    private developTime = 0;

    private destroyed = false;

    constructor(app: AppBase, rect: WallRect, memories: Memory[]) {
        this.app = app;
        this.root = new Entity('photo-wall');
        app.root.addChild(this.root);

        const rng = createRng(777);
        const n = memories.length;
        const wallW = rect.maxX - rect.minX;
        const wallH = rect.maxY - rect.minY;

        // pick the grid whose cells are shaped most like a polaroid (slightly wider, so rows fill
        // the wall), which keeps the gaps even
        const cardRatio = (POLAROID_W / POLAROID_H) * 1.15;
        let best = { cols: 1, rows: n, score: Infinity };
        for (let cols = 1; cols <= n; cols++) {
            const rows = Math.ceil(n / cols);
            const score = Math.abs(Math.log(wallW / cols / (wallH / rows) / cardRatio));
            if (score < best.score) {
                best = { cols, rows, score };
            }
        }
        const { cols, rows } = best;
        const scale = Math.min(wallW / cols / (POLAROID_W * 1.18), wallH / rows / (POLAROID_H * 1.12), 1.15);
        const cellW = wallW / cols;
        const cellH = wallH / rows;

        memories.forEach((memory, i) => {
            const col = i % cols;
            const row = Math.floor(i / cols);
            // centre the last row when it is not full
            const inRow = row === rows - 1 ? n - row * cols : cols;
            const rowOffset = ((cols - inRow) * cellW) / 2;
            const cx = rect.minX + rowOffset + (col + 0.5) * cellW + (rng.next() - 0.5) * cellW * 0.16;
            const cy = rect.maxY - (row + 0.5) * cellH + (rng.next() - 0.5) * cellH * 0.12;
            const tilt = (rng.next() - 0.5) * 12;

            const polaroid = new Polaroid(app.graphicsDevice, memory, i, scale);
            polaroid.root.setPosition(cx, cy, rect.z + 0.01 * (i % 3));
            polaroid.root.setLocalEulerAngles(0, 0, tilt);
            this.root.addChild(polaroid.root);
            this.polaroids.push(polaroid);
        });
    }

    /** Fetches and decodes the photos a couple at a time, smallest GPU footprint first. */
    async loadPhotos() {
        const queue = this.polaroids.filter((p) => p.memory.url || p.memory.loadBlob);
        const worker = async () => {
            for (;;) {
                const polaroid = queue.shift();
                if (!polaroid || this.destroyed) {
                    return;
                }
                let ownedObjectUrl: string | null = null;
                let resolvedObjectUrl: string | null = null;
                try {
                    let blob: Blob;
                    if (polaroid.memory.loadBlob) {
                        const loaded = await polaroid.memory.loadBlob(this.abortController.signal);
                        resolvedObjectUrl = loaded.objectUrl;
                        if (!loaded.managed) {
                            ownedObjectUrl = loaded.objectUrl;
                        }
                        if (this.destroyed) {
                            if (ownedObjectUrl) {
                                URL.revokeObjectURL(ownedObjectUrl);
                            }
                            return;
                        }
                        blob = loaded.blob;
                    } else {
                        const response = await fetch(polaroid.memory.url!, { signal: this.abortController.signal });
                        if (!response.ok) {
                            throw new Error(`HTTP ${response.status}`);
                        }
                        blob = await response.blob();
                    }

                    const bitmap = await createImageBitmap(blob, {
                        resizeWidth: 512,
                        resizeQuality: 'high',
                        imageOrientation: 'from-image'
                    });
                    // the wall may have been rebuilt while this photo decoded
                    if (!this.destroyed) {
                        if (ownedObjectUrl) {
                            this.ownedObjectUrls.push(ownedObjectUrl);
                            ownedObjectUrl = null;
                        }
                        if (resolvedObjectUrl) {
                            polaroid.memory.url = resolvedObjectUrl;
                        }
                        polaroid.setPhoto(this.app.graphicsDevice, bitmap);
                    } else if (ownedObjectUrl) {
                        URL.revokeObjectURL(ownedObjectUrl);
                        ownedObjectUrl = null;
                    }
                    bitmap.close();
                } catch (error) {
                    if (ownedObjectUrl) {
                        URL.revokeObjectURL(ownedObjectUrl);
                    }
                    if (this.destroyed) {
                        return;
                    }
                    const label = polaroid.memory.photoId ?? polaroid.memory.url ?? 'photo';
                    console.warn(`[memories] could not load ${label}:`, error);
                    polaroid.setPlaceholder(this.app.graphicsDevice);
                }
            }
        };
        await Promise.all([worker(), worker()]);
    }

    /** Redraws a single polaroid's 3D frame texture with an updated caption. */
    updateCaption(index: number, caption: string) {
        this.polaroids[index]?.setCaption(this.app.graphicsDevice, caption);
    }

    /** Starts the developing sequence; later calls do nothing. */
    develop() {
        if (this.developStart < 0) {
            this.developStart = 0;
            this.developTime = 0;
        }
    }

    get developing() {
        return this.developStart >= 0 && this.developTime < DEVELOP_SECONDS + DEVELOP_STAGGER * this.polaroids.length;
    }

    update(dt: number) {
        if (this.developStart >= 0) {
            this.developTime += dt;
            this.polaroids.forEach((p, i) => {
                const t = (this.developTime - i * DEVELOP_STAGGER) / DEVELOP_SECONDS;
                const k = Math.max(0, Math.min(1, t));
                p.developed = k * k * (3 - 2 * k);
            });
        }
        for (const p of this.polaroids) {
            p.update(dt);
        }
    }

    /** Frees every card's textures, revokes owned object URLs, and removes the wall from the scene. */
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.abortController.abort();
        const ownedSet = new Set(this.ownedObjectUrls);
        for (const url of this.ownedObjectUrls) {
            URL.revokeObjectURL(url);
        }
        this.ownedObjectUrls.length = 0;
        for (const p of this.polaroids) {
            if (p.memory.loadBlob && p.memory.url && ownedSet.has(p.memory.url)) {
                p.memory.url = null;
            }
            p.destroy();
        }
        this.polaroids.length = 0;
        this.root.destroy();
    }
}
