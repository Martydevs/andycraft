import type { QualityLevel } from '../scene/quality';
import { QUALITY_LEVELS } from '../scene/quality';
import { TILE } from '../world/atlas-paint';

import { createMenuSnow } from './menu-snow';
import type { InstallBannerMode } from './pwa';
import { pickSplash } from './splashes';
import { atlasTile, drawTitleLogo } from './title-logo';

export type MenuScreen = 'title' | 'avatar' | 'settings' | 'goodbye';

/** Spanish names and one-line descriptions of the graphics presets, in menu order. */
const QUALITY_TEXT: Record<QualityLevel, { name: string; hint: string }> = {
    quality: { name: 'Calidad', hint: 'Sombras suaves, brillo y bordes finos. Para equipos potentes.' },
    balanced: { name: 'Equilibrado', hint: 'Buen aspecto y fluidez. Recomendado para portátiles.' },
    performance: { name: 'Rendimiento', hint: 'Sin sombras ni brillo, a resolución baja. Máxima fluidez.' }
};

export type Menu = {
    readonly screen: MenuScreen;
    /** Shows or hides the whole menu; showing always lands on the title screen. */
    setVisible(visible: boolean): void;
    showScreen(screen: MenuScreen): void;
    setSkin(name: string, index: number, total: number): void;
    onPlay(fn: () => void): void;
    onQuit(fn: () => void): void;
    /** Fired after the title screen is left for another screen, or returned to. */
    onScreen(fn: (screen: MenuScreen) => void): void;
    /** -1 or +1. */
    onSkinStep(fn: (step: number) => void): void;
    /** Horizontal drag on the avatar screen, in pixels. */
    onAvatarDrag(fn: (dx: number) => void): void;
    /** Any button press, for the click sound. */
    onButton(fn: () => void): void;
    /** Reflects the current graphics preset on the settings screen. */
    setQuality(level: QualityLevel): void;
    /** Fired when a graphics preset is chosen. */
    onQuality(fn: (level: QualityLevel) => void): void;
    /** Shows or hides the PWA install banner on the title screen. */
    setInstallBanner(mode: InstallBannerMode): void;
    /** Fired when the user taps the install action in the banner. */
    onInstall(fn: () => void): void;
    /** Fired when the user dismisses the install banner. */
    onInstallDismiss(fn: () => void): void;
    /** Enables or disables the Christmas decorations on the home menu. */
    setHoliday(enabled: boolean): void;
    /** Fired when either the title corner switch or the Ajustes holiday toggle is clicked. */
    onHolidayToggle(fn: () => void): void;
    /** Fired when the user clicks "Ver regalo" in Ajustes to replay the gift cover. */
    onReplayGift(fn: () => void): void;
};

const TREE_ICON_SVG = `
<svg class="holiday-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#140c10" d="M6 0h4v2h1v2h1v2h1v2h1v5h-4v3H6v-3H2V8h1V6h1V4h1V2h1z"/>
    <path fill="#ffe58f" d="M7 1h2v2H7z"/>
    <path fill="#48e587" d="M6 3h4v2H6zM5 5h6v2H5zM4 7h8v2H4zM3 9h10v3H3z"/>
    <path fill="#259954" d="M9 5h2v2H9zM10 7h2v2h-2zM10 9h3v3h-3z"/>
    <path fill="#ff4d6d" d="M6 6h1v1H6zM9 8h1v1H9zM5 10h1v1H5z"/>
    <path fill="#fff6c2" d="M8 10h1v1H8z"/>
    <path fill="#8c542d" d="M7 12h2v3H7z"/>
</svg>`;

const GIFT_ICON_SVG = `
<svg class="holiday-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#ffd166" d="M5 2h2v2H5zM9 2h2v2H9zM7 3h2v2H7z"/>
    <path fill="#c92442" d="M2 5h12v3H2zM3 8h10v6H3z"/>
    <path fill="#ff5e7a" d="M3 5h3v2H3z"/>
    <path fill="#ffd166" d="M7 5h2v9H7z"/>
    <path fill="#fff0b5" d="M7 5h1v9H7z"/>
</svg>`;

const SANTA_HAT_SVG = `
<svg class="holiday-hat" viewBox="0 0 24 20" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#140c10" d="M9 2h6v1h3v2h2v2h2v4h-1v1h-2v-1h-1v3h1v3H2v-3h1v-3h1V8h1V6h2V4h2z"/>
    <path fill="#c92442" d="M10 3h5v1h2v2h2v2h-2V7h-2v2h-1v4H4v-2h1V8h1V6h2V4h2z"/>
    <path fill="#ef476f" d="M10 4h4v1h2v1h-4v2H9v2H6V8h1V6h2V5h1z"/>
    <path fill="#8f132a" d="M12 7h3v6h-3zM16 6h2v2h-2z"/>
    <path fill="#fff8f4" d="M3 13h15v3H3zM19 8h2v3h-2z"/>
    <path fill="#e3d5dc" d="M3 15h15v1H3zM20 10h1v1h-1z"/>
</svg>`;

const GARLAND_BULBS = [
    { x: 6, y: 12, color: 'red', delay: '0s' },
    { x: 14, y: 17, color: 'gold', delay: '0.45s' },
    { x: 22, y: 19, color: 'green', delay: '0.9s' },
    { x: 30, y: 15, color: 'pink', delay: '0.25s' },
    { x: 38, y: 11, color: 'gold', delay: '0.7s' },
    { x: 46, y: 16, color: 'red', delay: '1.15s' },
    { x: 54, y: 19, color: 'green', delay: '0.35s' },
    { x: 62, y: 16, color: 'gold', delay: '0.8s' },
    { x: 70, y: 11, color: 'pink', delay: '1.25s' },
    { x: 78, y: 16, color: 'red', delay: '0.55s' },
    { x: 86, y: 19, color: 'gold', delay: '1.0s' },
    { x: 94, y: 13, color: 'green', delay: '0.15s' }
];

const GARLAND_HTML = `
<div class="holiday-garland" aria-hidden="true">
    <svg class="garland-wire" viewBox="0 0 100 22" preserveAspectRatio="none">
        <path d="M0 6 Q 19 24 38 9 Q 54 24 70 9 Q 86 24 100 7" fill="none" stroke="#1d4d2c" stroke-width="1.3" vector-effect="non-scaling-stroke"/>
    </svg>
    ${GARLAND_BULBS.map(
        (b) =>
            `<span class="garland-bulb ${b.color}" style="left:${b.x}%;top:${b.y}px;--twinkle-delay:${b.delay}"></span>`
    ).join('')}
</div>`;

const TEMPLATE = `
<div class="menu" data-menu data-holiday="on">
    <div class="menu-shade" data-shade></div>
    <canvas class="holiday-snow" data-holiday-snow aria-hidden="true"></canvas>
    ${GARLAND_HTML}

    <section class="screen title-screen" data-screen="title">
        <button
            type="button"
            class="mc-btn holiday-toggle"
            data-action="toggle-holiday"
            data-holiday-toggle
            role="switch"
            aria-checked="true"
            aria-label="Modo Navidad"
        >
            ${TREE_ICON_SVG}
            <span class="holiday-toggle-label" data-holiday-toggle-label>Navidad: Sí</span>
            <span class="holiday-toggle-short" data-holiday-toggle-short>Sí</span>
        </button>

        <div class="logo" data-logo>
            ${SANTA_HAT_SVG}
            <div class="edition">
                <span class="holiday-holly" aria-hidden="true">✦</span>
                Romantic Edition
                <span class="holiday-holly" aria-hidden="true">✦</span>
            </div>
            <div class="splash" data-splash></div>
        </div>
        <nav class="menu-buttons">
            <button class="mc-btn wide" data-action="play">Jugar</button>
            <a
                class="mc-btn wide menu-link"
                href="./upload.html"
                target="_blank"
                rel="noopener noreferrer"
                data-action="upload-link"
            >Subir fotos</a>
            <div class="mc-row">
                <button class="mc-btn" data-action="avatar">Avatar</button>
                <button class="mc-btn" data-action="settings">Ajustes</button>
            </div>
            <button class="mc-btn wide" data-action="quit">Salir</button>
        </nav>
        <aside class="mc-panel install-banner hidden" data-install-banner role="region" aria-label="Instalar aplicación">
            <div class="install-icon" aria-hidden="true"></div>
            <div class="install-copy">
                <span class="install-title">Instala Andycraft</span>
                <span class="install-sub" data-install-sub>Juega a pantalla completa</span>
            </div>
            <button type="button" class="mc-btn install-cta" data-action="install-pwa" data-install-cta>Instalar</button>
            <button type="button" class="install-dismiss" data-action="dismiss-pwa" aria-label="Cerrar aviso">×</button>
        </aside>
    </section>

    <section class="screen settings-screen" data-screen="settings">
        <h2 class="screen-title">Ajustes</h2>
        <div class="mc-panel settings-panel">
            <p class="settings-label">Gráficos</p>
            <div class="quality-options" data-quality-options></div>
            <p class="settings-hint" data-quality-hint></p>
            <div class="settings-divider" aria-hidden="true"></div>
            <p class="settings-label">Navidad</p>
            <div class="settings-holiday-row">
                <button
                    type="button"
                    class="mc-btn settings-holiday-btn"
                    data-action="toggle-holiday"
                    data-settings-holiday
                    role="switch"
                    aria-checked="true"
                >
                    ${TREE_ICON_SVG}
                    <span data-settings-holiday-label>Navidad: Sí</span>
                </button>
                <button type="button" class="mc-btn settings-gift-btn" data-action="replay-gift">
                    ${GIFT_ICON_SVG}
                    <span>Ver regalo</span>
                </button>
            </div>
        </div>
        <button class="mc-btn wide" data-action="back">Listo</button>
    </section>

    <section class="screen avatar-screen" data-screen="avatar">
        <div class="avatar-drag" data-drag></div>
        <div class="mc-panel avatar-panel">
            <h2 class="screen-title">Avatar</h2>
            <div class="skin-picker">
                <button class="mc-btn square" data-action="prev-skin" aria-label="Anterior">&lt;</button>
                <div class="skin-name" data-skin-name></div>
                <button class="mc-btn square" data-action="next-skin" aria-label="Siguiente">&gt;</button>
            </div>
            <p class="skin-count" data-skin-count></p>
            <p class="avatar-hint">
                Arrastra para girar<span class="desktop-only"> · <kbd>F5</kbd> en el juego para verte</span>
            </p>
            <button class="mc-btn wide" data-action="back">Listo</button>
        </div>
    </section>

    <section class="screen goodbye-screen" data-screen="goodbye">
        <h2 class="goodbye-title">¡Gracias por jugar! <span class="heart">❤</span></h2>
        <p class="goodbye-sub">Ya puedes cerrar esta pestaña.</p>
        <button class="mc-btn wide" data-action="back">Volver al menú</button>
    </section>
</div>`;

/**
 * The title screen over the live world, plus its sub-screens: the avatar picker, settings and
 * the goodbye screen. Plain DOM; it only emits intents and never touches the game state.
 *
 * @returns The menu handle.
 */
export const createMenu = (): Menu => {
    document.body.insertAdjacentHTML('beforeend', TEMPLATE);
    const root = document.querySelector<HTMLElement>('[data-menu]')!;
    const q = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;

    // the buttons (here and on the pause screen) are faced with the world's own stone
    document.documentElement.style.setProperty('--btn-stone', `url(${atlasTile(TILE.stone).toDataURL()})`);

    const logo = drawTitleLogo('ANDYCRAFT');
    logo.className = 'logo-art';
    logo.setAttribute('role', 'img');
    logo.setAttribute('aria-label', 'Andycraft');
    q('[data-logo]').prepend(logo);

    const screens = new Map<MenuScreen, HTMLElement>();
    root.querySelectorAll<HTMLElement>('[data-screen]').forEach((el) => {
        screens.set(el.dataset.screen as MenuScreen, el);
    });
    const splash = q('[data-splash]');
    const skinName = q('[data-skin-name]');
    const skinCount = q('[data-skin-count]');
    const installBanner = q('[data-install-banner]');
    const installSub = q('[data-install-sub]');
    const installCta = q('[data-install-cta]');
    const holidayToggle = q<HTMLButtonElement>('[data-holiday-toggle]');
    const holidayToggleLabel = q('[data-holiday-toggle-label]');
    const holidayToggleShort = q('[data-holiday-toggle-short]');
    const settingsHolidayBtn = q<HTMLButtonElement>('[data-settings-holiday]');
    const settingsHolidayLabel = q('[data-settings-holiday-label]');
    const snow = createMenuSnow(q<HTMLCanvasElement>('[data-holiday-snow]'));

    const handlers = {
        play: [] as (() => void)[],
        quit: [] as (() => void)[],
        screen: [] as ((s: MenuScreen) => void)[],
        skinStep: [] as ((s: number) => void)[],
        drag: [] as ((dx: number) => void)[],
        button: [] as (() => void)[],
        quality: [] as ((level: QualityLevel) => void)[],
        install: [] as (() => void)[],
        installDismiss: [] as (() => void)[],
        holidayToggle: [] as (() => void)[],
        replayGift: [] as (() => void)[]
    };

    // the graphics presets: one stone button each, the current one lit up
    const qualityOptions = q('[data-quality-options]');
    const qualityHint = q('[data-quality-hint]');
    let quality: QualityLevel = 'quality';
    qualityOptions.replaceChildren(
        ...QUALITY_LEVELS.map((level) => {
            const button = document.createElement('button');
            button.className = 'mc-btn wide quality-option';
            button.dataset.action = 'quality';
            button.dataset.level = level;
            button.setAttribute('role', 'radio');
            button.textContent = QUALITY_TEXT[level].name;
            return button;
        })
    );
    const renderQuality = () => {
        qualityOptions.querySelectorAll<HTMLElement>('[data-level]').forEach((button) => {
            const active = button.dataset.level === quality;
            button.classList.toggle('selected', active);
            button.setAttribute('aria-checked', String(active));
        });
        qualityHint.textContent = QUALITY_TEXT[quality].hint;
    };
    renderQuality();

    let screen: MenuScreen = 'title';
    let lastSplash = '';
    let menuVisible = true;
    let holidayEnabled = true;

    const refreshSplash = () => {
        lastSplash = pickSplash(new Date(), lastSplash, holidayEnabled);
        splash.textContent = lastSplash;
        splash.style.setProperty('--len', String(lastSplash.length));
    };

    const syncSnow = () => {
        snow.setActive(menuVisible && holidayEnabled);
    };

    const renderHoliday = () => {
        root.dataset.holiday = holidayEnabled ? 'on' : 'off';
        const stateText = holidayEnabled ? 'Navidad: Sí' : 'Navidad: No';
        holidayToggle.classList.toggle('active', holidayEnabled);
        holidayToggle.setAttribute('aria-checked', String(holidayEnabled));
        holidayToggleLabel.textContent = stateText;
        holidayToggleShort.textContent = holidayEnabled ? 'Sí' : 'No';
        settingsHolidayBtn.classList.toggle('selected', holidayEnabled);
        settingsHolidayBtn.setAttribute('aria-checked', String(holidayEnabled));
        settingsHolidayLabel.textContent = stateText;
        syncSnow();
    };
    renderHoliday();

    const showScreen = (next: MenuScreen) => {
        screen = next;
        screens.forEach((el, key) => el.classList.toggle('active', key === next));
        root.dataset.screen = next;
        if (next === 'title') {
            refreshSplash();
        }
        handlers.screen.forEach((fn) => fn(next));
    };

    root.addEventListener('click', (event) => {
        const button = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
        if (!button) {
            return;
        }
        handlers.button.forEach((fn) => fn());
        switch (button.dataset.action) {
            case 'play':
                handlers.play.forEach((fn) => fn());
                break;
            case 'upload-link':
                // External link opens `./upload.html` natively in a new tab.
                break;
            case 'avatar':
                showScreen('avatar');
                break;
            case 'settings':
                showScreen('settings');
                break;
            case 'quality': {
                const level = button.dataset.level as QualityLevel;
                if (level !== quality) {
                    quality = level;
                    renderQuality();
                    handlers.quality.forEach((fn) => fn(level));
                }
                break;
            }
            case 'quit':
                handlers.quit.forEach((fn) => fn());
                break;
            case 'prev-skin':
                handlers.skinStep.forEach((fn) => fn(-1));
                break;
            case 'next-skin':
                handlers.skinStep.forEach((fn) => fn(1));
                break;
            case 'back':
                showScreen('title');
                break;
            case 'install-pwa':
                handlers.install.forEach((fn) => fn());
                break;
            case 'dismiss-pwa':
                handlers.installDismiss.forEach((fn) => fn());
                break;
            case 'toggle-holiday':
                handlers.holidayToggle.forEach((fn) => fn());
                break;
            case 'replay-gift':
                handlers.replayGift.forEach((fn) => fn());
                break;
        }
    });

    // drag anywhere left of the panel to turn the avatar
    const drag = q('[data-drag]');
    let dragX: number | null = null;
    drag.addEventListener('pointerdown', (event) => {
        dragX = event.clientX;
        drag.setPointerCapture(event.pointerId);
    });
    drag.addEventListener('pointermove', (event) => {
        if (dragX === null) {
            return;
        }
        const dx = event.clientX - dragX;
        dragX = event.clientX;
        handlers.drag.forEach((fn) => fn(dx));
    });
    const endDrag = () => {
        dragX = null;
    };
    drag.addEventListener('pointerup', endDrag);
    drag.addEventListener('pointercancel', endDrag);

    window.addEventListener('keydown', (event) => {
        if (root.classList.contains('hidden-soft') || event.code !== 'Escape') {
            return;
        }
        if (screen !== 'title') {
            showScreen('title');
        }
    });

    showScreen('title');

    return {
        get screen() {
            return screen;
        },
        setVisible(visible) {
            menuVisible = visible;
            root.classList.toggle('hidden-soft', !visible);
            if (visible) {
                showScreen('title');
            }
            syncSnow();
        },
        showScreen,
        setSkin(name, index, total) {
            skinName.textContent = name;
            skinCount.textContent = `${index + 1} / ${total}`;
        },
        onPlay: (fn) => handlers.play.push(fn),
        onQuit: (fn) => handlers.quit.push(fn),
        onScreen: (fn) => handlers.screen.push(fn),
        onSkinStep: (fn) => handlers.skinStep.push(fn),
        onAvatarDrag: (fn) => handlers.drag.push(fn),
        onButton: (fn) => handlers.button.push(fn),
        setQuality(level) {
            quality = level;
            renderQuality();
        },
        onQuality: (fn) => handlers.quality.push(fn),
        setInstallBanner(mode) {
            installBanner.classList.toggle('hidden', mode === 'hidden');
            installBanner.dataset.mode = mode;
            installCta.classList.toggle('hidden', mode !== 'prompt');
            installSub.textContent =
                mode === 'ios' ? 'Toca Compartir y «Añadir a inicio»' : 'Juega a pantalla completa';
        },
        onInstall: (fn) => handlers.install.push(fn),
        onInstallDismiss: (fn) => handlers.installDismiss.push(fn),
        setHoliday(enabled) {
            if (enabled === holidayEnabled) {
                return;
            }
            holidayEnabled = enabled;
            renderHoliday();
            if (screen === 'title') {
                refreshSplash();
            }
        },
        onHolidayToggle: (fn) => handlers.holidayToggle.push(fn),
        onReplayGift: (fn) => handlers.replayGift.push(fn)
    };
};
