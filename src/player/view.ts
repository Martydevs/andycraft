import type { AppBase, Entity } from 'playcanvas';
import { Vec3 } from 'playcanvas';

import type { Avatar } from './avatar';
import type { Player } from './controller';
import { EYE_HEIGHT } from './controller';

export type ViewMode = 'first' | 'behind' | 'front';

const ORDER: ViewMode[] = ['first', 'behind', 'front'];

/** How far the third-person camera sits from the eyes. */
const BOOM = 4;
/** Gap kept between the camera and whatever it would clip into. */
const MARGIN = 0.25;

const hitScratch = new Vec3();

/**
 * Shortens a camera ray so it stops just before the world geometry, ignoring the player's own
 * capsule.
 *
 * @param app - The application.
 * @param ignore - The entity whose collider is skipped.
 * @param from - Where the ray starts (the point the camera looks at).
 * @param to - Where the camera would like to be; moved in place when blocked.
 * @returns The (possibly shortened) camera position, `to` itself.
 */
export const pullInFromWalls = (app: AppBase, ignore: Entity, from: Vec3, to: Vec3) => {
    const hits = app.systems.rigidbody!.raycastAll(from, to, { sort: true });
    const hit = hits.find((h) => h.entity !== ignore);
    if (hit) {
        const full = from.distance(to);
        const reach = Math.max(0.2, from.distance(hit.point) - MARGIN);
        hitScratch.sub2(to, from).mulScalar(reach / full);
        to.add2(from, hitScratch);
    }
    return to;
};

export type Views = {
    readonly mode: ViewMode;
    /** First person → behind → in front, like the usual F5 key. */
    cycle(): ViewMode;
    /** Places the camera for the current mode; call after the controller has turned it. */
    update(dt: number): void;
};

/**
 * First- and third-person views of the player. The engine controller keeps rotating the camera
 * entity; this only moves it back along its own view axis (or in front, turned around) and
 * shows the avatar when it would be seen.
 *
 * @param app - The application.
 * @param player - The player.
 * @param avatar - The player's avatar, hidden in first person.
 * @returns The view handle.
 */
export const createViews = (app: AppBase, player: Player, avatar: Avatar): Views => {
    let mode: ViewMode = 'first';
    let distance = 0;
    const eye = new Vec3();
    const target = new Vec3();
    const direction = new Vec3();

    return {
        get mode() {
            return mode;
        },
        cycle() {
            mode = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length];
            return mode;
        },
        update(dt) {
            const camera = player.camera;
            avatar.root.enabled = mode !== 'first';
            if (mode === 'first') {
                distance = 0;
                camera.setLocalPosition(0, EYE_HEIGHT, 0);
                return;
            }
            eye.copy(player.entity.getPosition());
            eye.y += EYE_HEIGHT;
            direction.copy(camera.forward);
            if (mode === 'front') {
                const { pitch, yaw } = player.getLook();
                camera.setLocalEulerAngles(-pitch, yaw + 180, 0);
            } else {
                direction.mulScalar(-1);
            }
            target.copy(eye).addScaled(direction, BOOM);
            pullInFromWalls(app, player.entity, eye, target);
            // swing out gently, but snap in so a wall never comes between us
            const wanted = eye.distance(target);
            distance = wanted < distance ? wanted : distance + (wanted - distance) * Math.min(1, dt * 6);
            camera.setPosition(
                eye.x + direction.x * distance,
                eye.y + direction.y * distance,
                eye.z + direction.z * distance
            );
        }
    };
};
