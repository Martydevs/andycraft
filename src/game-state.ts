import type { AppBase } from 'playcanvas';

/**
 * The game's control flow:
 *
 * - `intro`: the welcome overlay is up, nothing moves.
 * - `playing`: pointer is locked, the player walks around.
 * - `paused`: pointer lock was lost (Esc, tab blur); the pause overlay is up.
 * - `viewing`: the lightbox is open; pointer is free so she can use the buttons.
 */
export type GameState = 'intro' | 'playing' | 'paused' | 'viewing';

type Listener = (next: GameState, prev: GameState) => void;

export type GameStateMachine = {
    readonly state: GameState;
    on(listener: Listener): () => void;
    /** Intro → playing. Must be called from a user gesture (pointer lock). */
    start(): void;
    /** Paused → playing. Must be called from a user gesture (pointer lock). */
    resume(): void;
    /** Playing → viewing. Releases the pointer so the lightbox is usable. */
    openViewer(): void;
    /** Viewing → playing. Falls back to paused when the browser refuses to re-lock. */
    closeViewer(): void;
};

export const createGameState = (app: AppBase, canvas: HTMLCanvasElement): GameStateMachine => {
    let state: GameState = 'intro';
    const listeners = new Set<Listener>();
    let relockTimer = 0;

    const set = (next: GameState) => {
        if (next === state) {
            return;
        }
        const prev = state;
        state = next;
        // the simulation, particles, timers and physics only advance while playing
        app.timeScale = next === 'playing' ? 1 : 0;
        for (const listener of listeners) {
            listener(next, prev);
        }
    };

    const isLocked = () => document.pointerLockElement === canvas;

    const requestLock = () => {
        if (isLocked()) {
            return;
        }
        // Chrome returns a promise that rejects when the gesture is not accepted; Firefox fires
        // `pointerlockerror` instead. Both paths end in the paused overlay, which asks for a click.
        const result = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (result && typeof result.catch === 'function') {
            result.catch(() => onLockRefused());
        }
        window.clearTimeout(relockTimer);
        relockTimer = window.setTimeout(() => {
            if (!isLocked()) {
                onLockRefused();
            }
        }, 400);
    };

    const onLockRefused = () => {
        if (state === 'playing') {
            set('paused');
        }
    };

    document.addEventListener('pointerlockchange', () => {
        if (isLocked()) {
            // idempotent: entering the lock while already playing changes nothing
            if (state === 'intro' || state === 'paused') {
                set('playing');
            }
        } else if (state === 'playing') {
            set('paused');
        }
    });
    document.addEventListener('pointerlockerror', onLockRefused);

    window.addEventListener('blur', () => {
        if (state === 'playing') {
            document.exitPointerLock();
            set('paused');
        }
    });

    return {
        get state() {
            return state;
        },
        on(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        start() {
            if (state !== 'intro') {
                return;
            }
            set('playing');
            requestLock();
        },
        resume() {
            if (state !== 'paused') {
                return;
            }
            set('playing');
            requestLock();
        },
        openViewer() {
            if (state !== 'playing') {
                return;
            }
            set('viewing');
            if (isLocked()) {
                document.exitPointerLock();
            }
        },
        closeViewer() {
            if (state !== 'viewing') {
                return;
            }
            set('playing');
            requestLock();
        }
    };
};
