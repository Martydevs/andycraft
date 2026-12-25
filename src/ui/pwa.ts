const DISMISS_STORAGE_KEY = 'andycraft:pwa-install-dismissed';

type BeforeInstallPromptEvent = Event & {
    readonly platforms: string[];
    readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    prompt(): Promise<void>;
};

type StandaloneNavigator = Navigator & {
    standalone?: boolean;
};

export type InstallBannerMode = 'hidden' | 'prompt' | 'ios';

type Listener = (mode: InstallBannerMode) => void;

export type PwaController = {
    readonly mode: InstallBannerMode;
    readonly isInstalled: boolean;
    onChange(listener: Listener): () => void;
    /** Triggers the native browser install dialog when available. */
    install(): Promise<'accepted' | 'dismissed' | 'unavailable'>;
    /** Hides the install banner and persists the dismissal across sessions. */
    dismiss(): void;
};

const readDismissed = () => {
    try {
        return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
};

const writeDismissed = () => {
    try {
        window.localStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
        // storage disabled (private browsing)
    }
};

const detectStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (navigator as StandaloneNavigator).standalone === true;

const detectIosSafari = () => {
    const ua = navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isOtherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return isIos && !isOtherBrowser;
};

const registerServiceWorker = () => {
    if (!('serviceWorker' in navigator)) {
        return;
    }
    const isSecure =
        location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!isSecure) {
        return;
    }
    const register = () => {
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
            // service worker registration is best-effort
        });
    };
    if (document.readyState === 'complete') {
        register();
    } else {
        window.addEventListener('load', register, { once: true });
    }
};

/**
 * Registers the service worker and manages PWA installability state:
 * captures `beforeinstallprompt` on Chromium browsers, falls back to an iOS Safari
 * add-to-home-screen hint, and stays hidden once installed or dismissed.
 */
export const createPwa = (): PwaController => {
    registerServiceWorker();

    const listeners = new Set<Listener>();
    let dismissed = readDismissed();
    let installed = detectStandalone();
    let deferredPrompt: BeforeInstallPromptEvent | null = null;
    let mode: InstallBannerMode = !installed && !dismissed && detectIosSafari() ? 'ios' : 'hidden';

    const setMode = (next: InstallBannerMode) => {
        if (next === mode) {
            return;
        }
        mode = next;
        for (const listener of listeners) {
            listener(next);
        }
    };

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    standaloneQuery.addEventListener('change', (event) => {
        if (event.matches) {
            installed = true;
            deferredPrompt = null;
            setMode('hidden');
        }
    });

    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        deferredPrompt = event as BeforeInstallPromptEvent;
        if (!installed && !dismissed) {
            setMode('prompt');
        }
    });

    window.addEventListener('appinstalled', () => {
        installed = true;
        deferredPrompt = null;
        setMode('hidden');
    });

    return {
        get mode() {
            return mode;
        },
        get isInstalled() {
            return installed;
        },
        onChange(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        async install() {
            if (!deferredPrompt) {
                return 'unavailable';
            }
            const promptEvent = deferredPrompt;
            deferredPrompt = null;
            try {
                await promptEvent.prompt();
                const { outcome } = await promptEvent.userChoice;
                if (outcome === 'accepted') {
                    installed = true;
                }
                setMode('hidden');
                return outcome;
            } catch {
                setMode('hidden');
                return 'unavailable';
            }
        },
        dismiss() {
            dismissed = true;
            writeDismissed();
            setMode('hidden');
        }
    };
};
