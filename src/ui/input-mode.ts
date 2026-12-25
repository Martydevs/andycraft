export type InputMode = 'touch' | 'desktop';

type Listener = (mode: InputMode) => void;

export type InputModeController = {
    readonly mode: InputMode;
    readonly isTouch: boolean;
    onChange(listener: Listener): () => void;
};

/**
 * Tracks whether the session is using touch or desktop mouse controls.
 * Starts from `(hover: none) and (pointer: coarse)` and adapts on real pointer events,
 * keeping `data-input` on `document.body` in sync for CSS and copy adaptation.
 */
export const createInputMode = (): InputModeController => {
    const coarseQuery = window.matchMedia('(hover: none) and (pointer: coarse)');
    let mode: InputMode = coarseQuery.matches ? 'touch' : 'desktop';
    const listeners = new Set<Listener>();

    const apply = (next: InputMode) => {
        document.body.dataset.input = next;
        if (next === mode) {
            return;
        }
        mode = next;
        for (const listener of listeners) {
            listener(next);
        }
    };

    document.body.dataset.input = mode;

    coarseQuery.addEventListener('change', (event) => {
        apply(event.matches ? 'touch' : 'desktop');
    });

    window.addEventListener(
        'pointerdown',
        (event) => {
            if (event.pointerType === 'touch') {
                apply('touch');
            } else if (event.pointerType === 'mouse' && !coarseQuery.matches) {
                apply('desktop');
            }
        },
        { passive: true, capture: true }
    );

    return {
        get mode() {
            return mode;
        },
        get isTouch() {
            return mode === 'touch';
        },
        onChange(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        }
    };
};
