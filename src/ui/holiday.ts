const HOLIDAY_STORAGE_KEY = 'andycraft.holidayMode';
const GIFT_OPENED_STORAGE_KEY = 'andycraft.giftOpened';
const GIFT_UNLOCKED_STORAGE_KEY = 'andycraft.giftUnlocked';

type Listener = (enabled: boolean) => void;

export type HolidayState = {
    /** Whether the Christmas home menu theme is active. */
    readonly enabled: boolean;
    /** Whether the first-open gift cover should be displayed on startup. */
    readonly shouldShowGift: boolean;
    /** Whether the gift wrap password has already been unlocked on this device. */
    readonly giftUnlocked: boolean;
    setEnabled(next: boolean): void;
    toggle(): boolean;
    onChange(listener: Listener): () => void;
    /** Records that the recipient has opened the first-open present cover. */
    markGiftOpened(): void;
    /** Permanently records that the user unlocked the gift wrap with the password. */
    markGiftUnlocked(): void;
};

const readBool = (key: string, fallback: boolean): boolean => {
    try {
        const value = window.localStorage.getItem(key);
        if (value === '1') {
            return true;
        }
        if (value === '0') {
            return false;
        }
        return fallback;
    } catch {
        return fallback;
    }
};

const writeBool = (key: string, value: boolean) => {
    try {
        window.localStorage.setItem(key, value ? '1' : '0');
    } catch {
        // private mode or storage disabled: the choice just lasts this session
    }
};

/**
 * Owns the Christmas home menu preference and first-open gift cover flag, persisted in
 * `localStorage` with optional URL parameter overrides (`?gift`, `?lock`, `?holiday=0|1`, `?shot=gift`).
 *
 * @param params - Query parameters from `location.search`.
 * @returns The holiday state controller.
 */
export const createHolidayState = (params: URLSearchParams): HolidayState => {
    const holidayParam = params.get('holiday');
    const overrideHoliday = holidayParam === '1' ? true : holidayParam === '0' ? false : null;
    let enabled = overrideHoliday ?? readBool(HOLIDAY_STORAGE_KEY, true);

    const shot = params.get('shot');
    const giftOpened = readBool(GIFT_OPENED_STORAGE_KEY, false);
    let giftUnlocked = !params.has('lock') && readBool(GIFT_UNLOCKED_STORAGE_KEY, false);
    const shouldShowGift = params.has('gift') || shot === 'gift' || (!giftOpened && !shot);

    const listeners = new Set<Listener>();

    const setEnabled = (next: boolean) => {
        if (next === enabled) {
            return;
        }
        enabled = next;
        writeBool(HOLIDAY_STORAGE_KEY, next);
        for (const listener of listeners) {
            listener(next);
        }
    };

    return {
        get enabled() {
            return enabled;
        },
        get shouldShowGift() {
            return shouldShowGift;
        },
        get giftUnlocked() {
            return giftUnlocked;
        },
        setEnabled,
        toggle() {
            setEnabled(!enabled);
            return enabled;
        },
        onChange(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        markGiftOpened() {
            writeBool(GIFT_OPENED_STORAGE_KEY, true);
        },
        markGiftUnlocked() {
            giftUnlocked = true;
            writeBool(GIFT_UNLOCKED_STORAGE_KEY, true);
        }
    };
};
