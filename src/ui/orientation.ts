type Listener = (isPortrait: boolean) => void;

type LockableScreenOrientation = ScreenOrientation & {
    lock?: (orientation: string) => Promise<void>;
};

export type OrientationGuard = {
    readonly isPortrait: boolean;
    onChange(listener: Listener): () => void;
    /** Best-effort landscape orientation lock; silently ignored when unsupported or rejected. */
    lockLandscape(): void;
};

const TEMPLATE = `
<div class="orientation-guard" data-orientation-guard role="dialog" aria-modal="true" aria-live="polite" aria-label="Gira tu dispositivo">
    <div class="orientation-card">
        <div class="orientation-icon" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="72" height="72" fill="none">
                <rect x="20" y="10" width="24" height="42" rx="4" stroke="#ffc2d4" stroke-width="3" fill="rgba(255, 122, 162, 0.14)" />
                <circle cx="32" cy="46" r="2" fill="#ffc2d4" />
                <path d="M49 22a18 18 0 0 1-3 21" stroke="#ff7aa2" stroke-width="3" stroke-linecap="round" />
                <path d="M51 39l-5 4 1-6" stroke="#ff7aa2" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
        </div>
        <h2 class="orientation-title">Gira tu dispositivo</h2>
        <p class="orientation-sub">Este juego se juega en horizontal.</p>
    </div>
</div>`;

/**
 * Enforces horizontal (landscape) viewing across the entire app by showing a blocking
 * Spanish rotate-device overlay in portrait orientation and exposing change/lock hooks.
 */
export const createOrientationGuard = (): OrientationGuard => {
    document.body.insertAdjacentHTML('beforeend', TEMPLATE);
    const root = document.querySelector<HTMLElement>('[data-orientation-guard]')!;
    const portraitQuery = window.matchMedia('(orientation: portrait)');
    const listeners = new Set<Listener>();

    const checkPortrait = () => {
        if (window.innerWidth > 0 && window.innerHeight > 0) {
            return window.innerHeight > window.innerWidth;
        }
        return portraitQuery.matches;
    };

    let isPortrait = checkPortrait();

    const sync = () => {
        const next = checkPortrait();
        root.classList.toggle('visible', next);
        root.setAttribute('aria-hidden', String(!next));
        if (next === isPortrait) {
            return;
        }
        isPortrait = next;
        for (const listener of listeners) {
            listener(next);
        }
    };

    sync();

    portraitQuery.addEventListener('change', sync);
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('orientationchange', sync, { passive: true });

    return {
        get isPortrait() {
            return isPortrait;
        },
        onChange(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        lockLandscape() {
            const orientation = screen.orientation as LockableScreenOrientation | undefined;
            try {
                const result = orientation?.lock?.('landscape');
                if (result && typeof result.catch === 'function') {
                    result.catch(() => {
                        // unsupported or rejected outside fullscreen (e.g. iOS Safari)
                    });
                }
            } catch {
                // unsupported or rejected outside fullscreen (e.g. iOS Safari)
            }
        }
    };
};
