import type { AppBase, Entity } from 'playcanvas';

import type { Interaction } from './interact';
import { createInteraction } from './interact';
import type { Memory } from './manifest';
import { mergeMemories } from './manifest';
import type { WallRect } from './photo-wall';
import { PhotoWall } from './photo-wall';

type Callbacks = Parameters<typeof createInteraction>[3];

export type Memories = {
    readonly list: Memory[];
    readonly wall: PhotoWall;
    readonly interaction: Interaction;
    /** Starts the developing sequence (the first time she walks in). */
    develop(): void;
    /** Rebuilds the wall with the given uploads after the manifest's memories. */
    rebuild(uploads: Memory[]): void;
};

/**
 * Owns the photo wall and its crosshair interaction, so both can be rebuilt when photos are
 * added from the menu. Photos load lazily after each build.
 *
 * @param app - The application.
 * @param rect - Where the collage goes.
 * @param manifest - The memories from `memories.json`.
 * @param camera - The camera the crosshair ray starts from.
 * @param canvas - The canvas that receives clicks.
 * @param callbacks - Hover and click handling.
 * @returns The memories controller.
 */
export const createMemories = (
    app: AppBase,
    rect: WallRect,
    manifest: Memory[],
    camera: Entity,
    canvas: HTMLCanvasElement,
    callbacks: Callbacks
): Memories => {
    let list: Memory[] = [];
    let wall: PhotoWall | null = null;
    let interaction: Interaction | null = null;
    let developed = false;

    const build = (uploads: Memory[]) => {
        interaction?.destroy();
        wall?.destroy();
        list = mergeMemories(manifest, uploads);
        wall = new PhotoWall(app, rect, list);
        interaction = createInteraction(camera, canvas, wall, callbacks);
        if (developed) {
            // she has already seen them develop; show the new wall finished
            wall.develop();
            wall.update(60);
        }
        void wall.loadPhotos();
    };
    build([]);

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
        rebuild: build
    };
};
