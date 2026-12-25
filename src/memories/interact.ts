import type { Entity, Mat4 } from 'playcanvas';
import { Vec3 } from 'playcanvas';

import type { PhotoWall } from './photo-wall';

const MAX_DISTANCE = 4.5;

export type Interaction = {
    /** Index of the polaroid under the crosshair, or -1. */
    readonly hovered: number;
    /** Opens the currently hovered polaroid if interaction is active. */
    openHovered(): boolean;
    update(): void;
    destroy(): void;
};

type Callbacks = {
    /** Called when the hovered polaroid changes (index or -1). */
    onHover(index: number): void;
    onClick(index: number): void;
    /** Whether clicks and hover should be processed right now. */
    active(): boolean;
};

/**
 * Casts a ray from the screen centre against each polaroid's rectangle. Plain maths against the
 * card's inverse world matrix: no physics query.
 */
export const createInteraction = (
    camera: Entity,
    canvas: HTMLCanvasElement,
    wall: PhotoWall,
    callbacks: Callbacks
): Interaction => {
    let hovered = -1;
    const inverses: Mat4[] = [];
    const origin = new Vec3();
    const direction = new Vec3();
    const localOrigin = new Vec3();
    const localEnd = new Vec3();
    const end = new Vec3();

    const setHovered = (index: number) => {
        if (index === hovered) {
            return;
        }
        if (hovered >= 0) {
            wall.polaroids[hovered].hovered = false;
        }
        hovered = index;
        if (hovered >= 0) {
            wall.polaroids[hovered].hovered = true;
        }
        callbacks.onHover(hovered);
    };

    const openHovered = () => {
        if (!callbacks.active() || hovered < 0) {
            return false;
        }
        callbacks.onClick(hovered);
        return true;
    };

    const onPointerDown = (event: PointerEvent) => {
        if (event.pointerType !== 'mouse' || event.button !== 0) {
            return;
        }
        openHovered();
    };
    canvas.addEventListener('pointerdown', onPointerDown);

    return {
        get hovered() {
            return hovered;
        },
        openHovered,
        update() {
            if (!callbacks.active()) {
                setHovered(-1);
                return;
            }
            origin.copy(camera.getPosition());
            direction.copy(camera.forward);
            end.copy(origin).addScaled(direction, MAX_DISTANCE);

            let bestIndex = -1;
            let bestT = Infinity;
            wall.polaroids.forEach((polaroid, i) => {
                inverses[i] ??= polaroid.root.getWorldTransform().clone().invert();
                const inv = inverses[i];
                inv.transformPoint(origin, localOrigin);
                inv.transformPoint(end, localEnd);
                const dz = localEnd.z - localOrigin.z;
                if (Math.abs(dz) < 1e-6) {
                    return;
                }
                const t = -localOrigin.z / dz;
                if (t < 0 || t > 1 || t > bestT) {
                    return;
                }
                const x = localOrigin.x + (localEnd.x - localOrigin.x) * t;
                const y = localOrigin.y + (localEnd.y - localOrigin.y) * t;
                if (Math.abs(x) <= polaroid.width / 2 && Math.abs(y) <= polaroid.height / 2) {
                    bestT = t;
                    bestIndex = i;
                }
            });
            setHovered(bestIndex);
        },
        destroy() {
            canvas.removeEventListener('pointerdown', onPointerDown);
        }
    };
};
