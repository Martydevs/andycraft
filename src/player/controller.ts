import type { AppBase } from 'playcanvas';
import { Entity, Vec3 } from 'playcanvas';
import { FirstPersonController } from 'playcanvas/scripts/esm/first-person-controller.mjs';

/** Look sensitivity in degrees per mouse pixel, independent of frame rate. */
const LOOK_DEGREES_PER_PIXEL = 0.07;

/** Look sensitivity in degrees per touch drag pixel, independent of frame rate. */
const LOOK_DEGREES_PER_TOUCH_PIXEL = 0.22;

/** A single mouse event never moves this far; larger deltas are browser spikes. */
const MAX_MOUSE_DELTA = 300;

/**
 * Filters the mouse before the engine controller sees it. Browsers report a huge
 * `movementX/Y` on the first event after pointer lock is (re)acquired (the delta from wherever the
 * cursor was), which would snap the view. Runs in the capture phase so it precedes the
 * controller's own listener on the same canvas.
 */
const installMouseGuard = (canvas: HTMLCanvasElement) => {
    let dropNext = false;
    document.addEventListener('pointerlockchange', () => {
        dropNext = true;
    });
    canvas.addEventListener(
        'pointermove',
        (event) => {
            if (event.pointerType !== 'mouse' || document.pointerLockElement !== canvas) {
                return;
            }
            const spike = Math.abs(event.movementX) > MAX_MOUSE_DELTA || Math.abs(event.movementY) > MAX_MOUSE_DELTA;
            if (dropNext || spike) {
                event.stopImmediatePropagation();
            }
            dropNext = false;
        },
        true
    );
};

/** The camera's resting place inside the capsule, in first person. */
export const EYE_HEIGHT = 0.7;

export type JoystickListener = (bx: number, by: number, sx: number, sy: number) => void;

export type Player = {
    entity: Entity;
    camera: Entity;
    controller: FirstPersonController;
    /** The look direction the controller steers by, in degrees. Returns a shared object. */
    getLook(): { readonly pitch: number; readonly yaw: number };
    setLook(pitch: number, yaw: number): void;
    /**
     * Turns keyboard, mouse and gamepad steering on or off. While off, the controller no longer
     * owns the camera rotation, so the menu camera can move it freely.
     */
    setInputEnabled(enabled: boolean): void;
    /** Subscribes to PlayCanvas's left virtual joystick screen-space coordinates. */
    onJoystickLeft(listener: JoystickListener): () => void;
    /** Triggers the same grounded jump impulse as Space. */
    triggerJump(): void;
    /** Horizontal speed in units per second, read from the rigid body. */
    speed(): number;
    grounded(): boolean;
};

/**
 * Creates the player capsule with a child camera and the engine's first-person controller,
 * tuned to a relaxed stroll rather than a sprint.
 *
 * @param app - The application.
 * @param position - The spawn position (feet on the ground).
 * @param yaw - The initial look direction in degrees (0 faces -Z).
 * @returns The player handle.
 */
export const createPlayer = (app: AppBase, position: Vec3, yaw: number): Player => {
    app.systems.rigidbody!.gravity.set(0, -18, 0);

    const entity = new Entity('player');
    entity.setPosition(position.x, position.y + 0.95, position.z);
    entity.addComponent('collision', { type: 'capsule', radius: 0.4, height: 1.8 });
    entity.addComponent('rigidbody', {
        type: 'dynamic',
        mass: 80,
        friction: 0.6,
        restitution: 0,
        angularFactor: Vec3.ZERO
    });
    app.root.addChild(entity);

    const camera = new Entity('camera');
    camera.addComponent('camera', { fov: 75, nearClip: 0.1, farClip: 160 });
    camera.setLocalPosition(0, EYE_HEIGHT, 0);
    camera.setLocalEulerAngles(0, yaw, 0);
    entity.addChild(camera);

    installMouseGuard(app.graphicsDevice.canvas);

    entity.addComponent('script');
    const controller = entity.script!.create(FirstPersonController, {
        properties: {
            camera,
            jumpForce: 520,
            speedGround: 34,
            sprintMult: 1.35,
            // a drifting gamepad stick must not turn the camera on its own
            gamePadDeadZoneLow: 0.25,
            gamePadDeadZoneHigh: 0.1
        }
    }) as unknown as FirstPersonController;

    // The engine controller multiplies mouse deltas by `lookSens * 60 * dt` and touch drag deltas
    // by `mobileTurnSpeed * dt`, which makes look speed depend on frame time. Rescale both per
    // frame so one pixel of movement is always the same rotation angle.
    const originalUpdate = controller.update!.bind(controller);
    controller.update = (dt: number) => {
        controller.lookSens = dt > 0 ? LOOK_DEGREES_PER_PIXEL / (60 * dt) : 0;
        controller.mobileTurnSpeed = dt > 0 ? LOOK_DEGREES_PER_TOUCH_PIXEL / dt : 0;
        originalUpdate(dt);
    };

    // the controller keeps its own yaw/pitch/grounded/jump state in private fields
    const internals = controller as unknown as { _angles: Vec3; _grounded: boolean; _jumping: boolean };
    const angles = internals._angles;
    // seed the look with the spawn direction
    angles.set(0, yaw, 0);

    const velocity = new Vec3();
    const look = { pitch: 0, yaw: 0 };
    return {
        entity,
        camera,
        controller,
        getLook() {
            look.pitch = angles.x;
            look.yaw = angles.y;
            return look;
        },
        setLook(pitch, lookYaw) {
            angles.set(pitch, lookYaw, 0);
            camera.setLocalEulerAngles(pitch, lookYaw, 0);
        },
        setInputEnabled(enabled) {
            if (enabled === controller.enabled) {
                return;
            }
            if (enabled) {
                // a zero-length step drains the input buffered while disabled (mouse travel,
                // keys typed into text fields) without turning or moving anything; the jump is
                // an impulse rather than dt-scaled, so it is muted for this one step
                const jumpForce = controller.jumpForce;
                controller.jumpForce = 0;
                originalUpdate(0);
                controller.jumpForce = jumpForce;
                internals._jumping = false;
            }
            controller.enabled = enabled;
        },
        onJoystickLeft(listener) {
            app.on('joystick:left', listener);
            return () => app.off('joystick:left', listener);
        },
        triggerJump() {
            if (!controller.enabled || !internals._grounded || internals._jumping) {
                return;
            }
            internals._jumping = true;
            entity.rigidbody!.applyImpulse(0, controller.jumpForce, 0);
        },
        speed() {
            velocity.copy(entity.rigidbody!.linearVelocity);
            return Math.hypot(velocity.x, velocity.z);
        },
        grounded() {
            return internals._grounded;
        }
    };
};
