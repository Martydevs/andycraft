import type { AppBase, Entity } from 'playcanvas';
import { Mat4, Quat, Vec3 } from 'playcanvas';

import { pullInFromWalls } from '../player/view';

export type MenuShot = 'orbit' | 'avatar';

export type MenuCameraOptions = {
    /** The point the title orbit circles. */
    center: Vec3;
    /** What the orbit looks at. */
    lookAt: Vec3;
    radius: number;
    /** Height of the orbit above `center`. */
    height: number;
    /** Seconds per lap. */
    lap: number;
    /** Turns the orbit camera away from the centre (degrees, + is left) so the house sits beside the buttons. */
    yawOffset: number;
    /** The avatar's feet in world space, for the close-up. */
    avatarFeet(): Vec3;
    /** The entity whose collider the close-up ignores when checking walls. */
    ignore: Entity;
};

export type MenuCamera = {
    readonly active: boolean;
    setShot(shot: MenuShot): void;
    /** Takes over the camera from wherever it is now and eases into the current shot. */
    enter(): void;
    /** Jumps straight to the current shot, e.g. on the first frame. */
    snap(): void;
    /**
     * Hands the camera back: over `seconds` it blends from the menu pose to wherever the game
     * places it each frame.
     */
    leave(seconds?: number): void;
    /** Call from `app.on('update')`, after the gameplay camera has been placed. */
    update(dt: number): void;
};

const up = Vec3.UP;
const lookMatrix = new Mat4();
const offsetRot = new Quat();

const lookRotation = (from: Vec3, to: Vec3, out: Quat) => {
    lookMatrix.setLookAt(from, to, up);
    return out.setFromMat4(lookMatrix);
};

/**
 * Drives the gameplay camera while the title screen is up: a slow orbit around the house for
 * the title, a close-up of the avatar for the skin picker, and a blend back into the player's
 * eyes when the game starts. The camera entity keeps its CameraFrame, so the sunset grade,
 * fog and bloom look exactly as in play.
 *
 * @param app - The application.
 * @param camera - The gameplay camera entity.
 * @param options - Shot settings.
 * @returns The menu camera.
 */
export const createMenuCamera = (app: AppBase, camera: Entity, options: MenuCameraOptions): MenuCamera => {
    let active = true;
    let shot: MenuShot = 'orbit';
    let angle = 0.6;
    let time = 0;

    const pos = new Vec3();
    const rot = new Quat();
    const wantPos = new Vec3();
    const wantRot = new Quat();
    const lookTarget = new Vec3();

    let leaving = -1;
    let leaveSeconds = 1;
    const leaveFromPos = new Vec3();
    const leaveFromRot = new Quat();
    const blendRot = new Quat();

    const desired = () => {
        if (shot === 'orbit') {
            wantPos.set(
                options.center.x + Math.sin(angle) * options.radius,
                options.center.y + options.height + Math.sin(time * 0.25) * 0.6,
                options.center.z + Math.cos(angle) * options.radius
            );
            lookRotation(wantPos, options.lookAt, wantRot);
            wantRot.mul2(offsetRot.setFromEulerAngles(0, options.yawOffset, 0), wantRot);
            return;
        }
        // a close-up from the stone path (+Z, clear of flowers) with the house behind her, the
        // avatar left of centre to leave room for the panel
        const feet = options.avatarFeet();
        lookTarget.set(feet.x + 0.85, feet.y + 0.9, feet.z);
        wantPos.set(feet.x + 1.3, feet.y + 1.95, feet.z + 2.5);
        pullInFromWalls(app, options.ignore, lookTarget, wantPos);
        lookRotation(wantPos, lookTarget, wantRot);
    };

    const apply = () => {
        camera.setPosition(pos);
        camera.setRotation(rot);
    };

    return {
        get active() {
            return active;
        },
        setShot(next) {
            shot = next;
        },
        enter() {
            active = true;
            leaving = -1;
            pos.copy(camera.getPosition());
            rot.copy(camera.getRotation());
        },
        snap() {
            desired();
            pos.copy(wantPos);
            rot.copy(wantRot);
            apply();
        },
        leave(seconds = 1.1) {
            leaving = 0;
            leaveSeconds = seconds;
            leaveFromPos.copy(pos);
            leaveFromRot.copy(rot);
        },
        update(dt) {
            if (!active) {
                return;
            }
            if (leaving >= 0) {
                leaving += dt / leaveSeconds;
                if (leaving >= 1) {
                    active = false;
                    leaving = -1;
                    return;
                }
                // the gameplay camera has already been placed this frame: blend from our pose to it
                const k = leaving * leaving * (3 - 2 * leaving);
                pos.lerp(leaveFromPos, camera.getPosition(), k);
                blendRot.slerp(leaveFromRot, camera.getRotation(), k);
                camera.setPosition(pos);
                camera.setRotation(blendRot);
                return;
            }
            time += dt;
            angle += (dt / options.lap) * Math.PI * 2;
            desired();
            const k = 1 - Math.exp(-dt * 2.2);
            pos.lerp(pos, wantPos, k);
            rot.slerp(rot, wantRot, k);
            apply();
        }
    };
};
