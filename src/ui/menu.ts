import type { MemoryStore } from '../memories/uploads';
import { CAPTION_MAX } from '../memories/uploads';
import type { QualityLevel } from '../scene/quality';
import { QUALITY_LEVELS } from '../scene/quality';
import { TILE } from '../world/atlas';

import type { InstallBannerMode } from './pwa';
import { pickSplash } from './splashes';
import { atlasTile, drawTitleLogo } from './title-logo';

export type MenuScreen = 'title' | 'photos' | 'avatar' | 'settings' | 'goodbye';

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
    /** Fired when leaving the photos screen after something changed. */
    onPhotosChanged(fn: () => void): void;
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
};

const TEMPLATE = `
<div class="menu" data-menu>
    <div class="menu-shade" data-shade></div>

    <section class="screen title-screen" data-screen="title">
        <div class="logo" data-logo>
            <div class="edition">Romantic Edition</div>
            <div class="splash" data-splash></div>
        </div>
        <nav class="menu-buttons">
            <button class="mc-btn wide" data-action="play">Jugar</button>
            <button class="mc-btn wide" data-action="photos">Subir fotos</button>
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
        </div>
        <button class="mc-btn wide" data-action="back">Listo</button>
    </section>

    <section class="screen photos-screen" data-screen="photos">
        <h2 class="screen-title">Subir fotos</h2>
        <div class="mc-panel photos-panel" data-drop>
            <div class="thumbs" data-thumbs></div>
            <p class="photos-empty" data-empty>Aún no hay fotos. Añádelas o arrástralas aquí.</p>
        </div>
        <p class="photos-note" data-note></p>
        <div class="mc-row">
            <button class="mc-btn" data-action="add-photos">Añadir fotos…</button>
            <button class="mc-btn" data-action="back">Listo</button>
        </div>
        <input type="file" accept="image/*" multiple hidden data-file />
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
 * The title screen over the live world, plus its sub-screens: photo uploads, the avatar picker
 * and the goodbye screen. Plain DOM; it only emits intents and never touches the game state.
 *
 * @param store - Where uploaded photos go.
 * @returns The menu handle.
 */
export const createMenu = (store: MemoryStore): Menu => {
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
    const thumbs = q('[data-thumbs]');
    const empty = q('[data-empty]');
    const note = q('[data-note]');
    const fileInput = q<HTMLInputElement>('[data-file]');
    const skinName = q('[data-skin-name]');
    const skinCount = q('[data-skin-count]');
    const installBanner = q('[data-install-banner]');
    const installSub = q('[data-install-sub]');
    const installCta = q('[data-install-cta]');

    const handlers = {
        play: [] as (() => void)[],
        quit: [] as (() => void)[],
        screen: [] as ((s: MenuScreen) => void)[],
        skinStep: [] as ((s: number) => void)[],
        drag: [] as ((dx: number) => void)[],
        photos: [] as (() => void)[],
        button: [] as (() => void)[],
        quality: [] as ((level: QualityLevel) => void)[],
        install: [] as (() => void)[],
        installDismiss: [] as (() => void)[]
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
    let photosDirty = false;
    let lastSplash = '';

    const renderThumbs = () => {
        thumbs.replaceChildren(
            ...store.items.map((item) => {
                const card = document.createElement('figure');
                card.className = 'thumb';
                const img = document.createElement('img');
                img.src = item.url;
                img.alt = item.name;
                const caption = document.createElement('input');
                caption.type = 'text';
                caption.maxLength = CAPTION_MAX;
                caption.placeholder = 'Escribe un texto…';
                caption.value = item.caption;
                caption.addEventListener('input', () => {
                    store.setCaption(item.id, caption.value);
                    photosDirty = true;
                });
                const remove = document.createElement('button');
                remove.className = 'thumb-remove';
                remove.textContent = '×';
                remove.setAttribute('aria-label', 'Quitar foto');
                remove.addEventListener('click', () => {
                    store.remove(item.id);
                    photosDirty = true;
                    renderThumbs();
                });
                card.append(img, caption, remove);
                return card;
            })
        );
        empty.classList.toggle('hidden', store.items.length > 0);
        note.textContent =
            `${store.items.length} subidas · caben ${store.remaining} más · ` + 'se quedan solo durante esta sesión';
    };

    const addFiles = (files: Iterable<File>) => {
        if (store.add(files) > 0) {
            photosDirty = true;
        }
        renderThumbs();
    };

    const showScreen = (next: MenuScreen) => {
        if (screen === 'photos' && next !== 'photos' && photosDirty) {
            photosDirty = false;
            handlers.photos.forEach((fn) => fn());
        }
        screen = next;
        screens.forEach((el, key) => el.classList.toggle('active', key === next));
        root.dataset.screen = next;
        if (next === 'title') {
            lastSplash = pickSplash(new Date(), lastSplash);
            splash.textContent = lastSplash;
            splash.style.setProperty('--len', String(lastSplash.length));
        }
        if (next === 'photos') {
            renderThumbs();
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
            case 'photos':
                showScreen('photos');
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
            case 'add-photos':
                fileInput.click();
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
        }
    });

    fileInput.addEventListener('change', () => {
        if (fileInput.files) {
            addFiles(fileInput.files);
        }
        fileInput.value = '';
    });

    const drop = screens.get('photos')!;
    drop.addEventListener('dragover', (event) => {
        event.preventDefault();
        drop.classList.add('dragging');
    });
    drop.addEventListener('dragleave', (event) => {
        if (event.target === drop) {
            drop.classList.remove('dragging');
        }
    });
    drop.addEventListener('drop', (event) => {
        event.preventDefault();
        drop.classList.remove('dragging');
        if (event.dataTransfer?.files) {
            addFiles(event.dataTransfer.files);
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
            root.classList.toggle('hidden-soft', !visible);
            if (visible) {
                showScreen('title');
            }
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
        onPhotosChanged: (fn) => handlers.photos.push(fn),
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
        onInstallDismiss: (fn) => handlers.installDismiss.push(fn)
    };
};
