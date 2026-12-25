import type { GameState } from '../game-state';
import type { Memory } from '../memories/manifest';
import { CAPTION_MAX } from '../memories/manifest';

import type { InputMode } from './input-mode';

const SWIPE_MIN_X = 45;

export type CaptionStatusState = '' | 'saving' | 'saved' | 'error';

export type ShowMemoryOptions = {
    editable?: boolean;
    preserveInput?: boolean;
};

export type Hud = {
    setState(state: GameState): void;
    setInputMode(mode: InputMode): void;
    /** Heart crosshair and the inspect prompt. */
    setHover(hovering: boolean): void;
    /** Updates the virtual left joystick visual; negative coordinates hide it. */
    setJoystick(bx: number, by: number, sx: number, sy: number): void;
    showMemory(memory: Memory, index: number, total: number, options?: ShowMemoryOptions): void;
    setCaptionSaving(saving: boolean): void;
    setCaptionValue(caption: string, options?: { saved?: boolean }): void;
    setCaptionStatus(text: string, state?: CaptionStatusState, autoClearMs?: number): void;
    isEditingCaption(): boolean;
    setMusic(enabled: boolean, available: boolean): void;
    toast(text: string, ms?: number): void;
    onResume(fn: () => void): void;
    onToMenu(fn: () => void): void;
    onClose(fn: () => void): void;
    onPrev(fn: () => void): void;
    onNext(fn: () => void): void;
    onInspect(fn: () => void): void;
    onJump(fn: () => void): void;
    onPause(fn: () => void): void;
    onCameraToggle(fn: () => void): void;
    onMusicToggle(fn: () => void): void;
    onCaptionSave(fn: (caption: string) => void): void;
    onCaptionEditEnd(fn: () => void): void;
};

const TEMPLATE = `
<div class="hud">
    <div class="crosshair hidden" data-crosshair></div>
    <button type="button" class="prompt" data-prompt>Clic para ver</button>
    <div class="hint hidden" data-hint><kbd>M</kbd> <span data-music>música</span></div>
    <div class="toast" data-toast></div>

    <div class="touch-controls hidden" data-touch-controls>
        <div class="joystick" data-joystick aria-hidden="true">
            <div class="joystick-thumb" data-joystick-thumb></div>
        </div>
        <div class="touch-top-actions">
            <button type="button" class="touch-btn" data-touch-camera aria-label="Cambiar cámara">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M4 7h3l2-2h6l2 2h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z" />
                    <circle cx="12" cy="13" r="3.5" />
                </svg>
            </button>
            <button type="button" class="touch-btn" data-touch-music aria-label="Alternar música">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M9 18V6l11-2v12" />
                    <circle cx="6" cy="18" r="3" />
                    <circle cx="17" cy="16" r="3" />
                </svg>
            </button>
            <button type="button" class="touch-btn" data-touch-pause aria-label="Pausa">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
            </button>
        </div>
        <button type="button" class="touch-btn touch-jump" data-touch-jump aria-label="Saltar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 19V5" />
                <path d="M6 11l6-6 6 6" />
            </svg>
        </button>
    </div>

    <div class="overlay pause hidden-soft" data-pause>
        <h2 class="screen-title">Juego en pausa</h2>
        <nav class="menu-buttons">
            <button class="mc-btn wide" data-resume>Volver al juego</button>
            <button class="mc-btn wide" data-to-menu>Salir al menú</button>
        </nav>
    </div>

    <div class="lightbox hidden-soft" data-lightbox>
        <button class="close" data-close>Cerrar (Esc)</button>
        <button class="nav prev" data-prev aria-label="Anterior">&lt;</button>
        <figure class="polaroid">
            <div class="pin"></div>
            <img alt="" data-photo />
            <figcaption>
                <p class="caption" data-caption></p>
                <div class="caption-editor hidden" data-caption-editor>
                    <input
                        type="text"
                        class="caption-input"
                        data-caption-input
                        aria-label="Texto de la polaroid"
                        placeholder="Escribe un texto…"
                        enterkeyhint="done"
                        autocomplete="off"
                    />
                    <button type="button" class="caption-save-btn hidden" data-caption-save>Guardar</button>
                </div>
                <p class="caption-status hidden" data-caption-status aria-live="polite"></p>
                <p class="date" data-date></p>
            </figcaption>
        </figure>
        <button class="nav next" data-next aria-label="Siguiente">&gt;</button>
        <div class="counter" data-counter></div>
    </div>
</div>`;

const PLACEHOLDER_IMG =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 4 3'%3E%3Crect width='4' height='3' fill='%23f9c5d5'/%3E%3C/svg%3E";

/** Plain DOM overlays, driven entirely by the game state. */
export const createHud = (): Hud => {
    document.body.insertAdjacentHTML('beforeend', TEMPLATE);
    const q = <T extends HTMLElement>(selector: string) => document.querySelector<T>(`.hud ${selector}`)!;

    const crosshair = q('[data-crosshair]');
    const prompt = q<HTMLButtonElement>('[data-prompt]');
    const hint = q('[data-hint]');
    const musicLabel = q('[data-music]');
    const toastEl = q('[data-toast]');
    const touchControls = q('[data-touch-controls]');
    const joystick = q('[data-joystick]');
    const joystickThumb = q('[data-joystick-thumb]');
    const touchCameraBtn = q<HTMLButtonElement>('[data-touch-camera]');
    const touchMusicBtn = q<HTMLButtonElement>('[data-touch-music]');
    const touchPauseBtn = q<HTMLButtonElement>('[data-touch-pause]');
    const touchJumpBtn = q<HTMLButtonElement>('[data-touch-jump]');
    const pause = q('[data-pause]');
    const lightbox = q('[data-lightbox]');
    const closeBtn = q<HTMLButtonElement>('[data-close]');
    const photo = q<HTMLImageElement>('[data-photo]');
    const caption = q('[data-caption]');
    const captionEditor = q('[data-caption-editor]');
    const captionInput = q<HTMLInputElement>('[data-caption-input]');
    const captionSaveBtn = q<HTMLButtonElement>('[data-caption-save]');
    const captionStatus = q('[data-caption-status]');
    const date = q('[data-date]');
    const counter = q('[data-counter]');

    captionInput.maxLength = CAPTION_MAX;

    const handlers = {
        resume: [] as (() => void)[],
        toMenu: [] as (() => void)[],
        close: [] as (() => void)[],
        prev: [] as (() => void)[],
        next: [] as (() => void)[],
        inspect: [] as (() => void)[],
        jump: [] as (() => void)[],
        pause: [] as (() => void)[],
        cameraToggle: [] as (() => void)[],
        musicToggle: [] as (() => void)[],
        captionEditEnd: [] as (() => void)[]
    };
    const captionSaveHandlers: ((nextCaption: string) => void)[] = [];
    const fire = (key: keyof typeof handlers) => handlers[key].forEach((fn) => fn());

    const normalizeCaption = (raw: string) => raw.trim().slice(0, CAPTION_MAX);

    let editable = false;
    let savedCaption = '';
    let savingCaption = false;
    let cancelOnBlur = false;
    let committedBeforeBlur = false;
    let captionStatusTimer = 0;

    const syncSaveVisibility = () => {
        const dirty = normalizeCaption(captionInput.value) !== savedCaption;
        captionSaveBtn.classList.toggle('hidden', !editable || savingCaption || !dirty);
    };

    const setCaptionStatus = (text: string, state: CaptionStatusState = '', autoClearMs?: number) => {
        window.clearTimeout(captionStatusTimer);
        captionStatus.textContent = text;
        captionStatus.classList.remove('saving', 'saved', 'error');
        if (state) {
            captionStatus.classList.add(state);
        }
        if (autoClearMs && text) {
            captionStatusTimer = window.setTimeout(() => {
                captionStatus.textContent = '';
                captionStatus.classList.remove('saving', 'saved', 'error');
            }, autoClearMs);
        }
    };

    const commitCaption = () => {
        if (!editable || savingCaption) {
            return;
        }
        const next = normalizeCaption(captionInput.value);
        captionInput.value = next;
        if (next === savedCaption) {
            syncSaveVisibility();
            return;
        }
        captionSaveBtn.classList.add('hidden');
        for (const fn of captionSaveHandlers) {
            fn(next);
        }
    };

    captionInput.addEventListener('input', () => {
        syncSaveVisibility();
        if (captionStatus.classList.contains('saved') || captionStatus.classList.contains('error')) {
            setCaptionStatus('');
        }
    });

    captionInput.addEventListener('keydown', (event) => {
        if (event.code === 'Escape' || event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            cancelOnBlur = true;
            captionInput.value = savedCaption;
            syncSaveVisibility();
            setCaptionStatus('');
            captionInput.blur();
            return;
        }
        if (event.code === 'Enter' || event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            committedBeforeBlur = true;
            commitCaption();
            captionInput.blur();
        }
    });

    captionInput.addEventListener('blur', () => {
        if (cancelOnBlur) {
            cancelOnBlur = false;
        } else if (!committedBeforeBlur) {
            commitCaption();
        }
        committedBeforeBlur = false;
        fire('captionEditEnd');
    });

    captionSaveBtn.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
    });

    captionSaveBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        committedBeforeBlur = true;
        commitCaption();
        if (document.activeElement === captionInput) {
            captionInput.blur();
        } else {
            committedBeforeBlur = false;
            fire('captionEditEnd');
        }
    });

    const setJoystick = (bx: number, by: number, sx: number, sy: number) => {
        if (bx < 0 || by < 0) {
            joystick.classList.remove('active');
            return;
        }
        joystick.classList.add('active');
        joystick.style.left = `${bx}px`;
        joystick.style.top = `${by}px`;
        joystickThumb.style.transform = `translate3d(${sx - bx}px, ${sy - by}px, 0)`;
    };

    const stopPointer = (event: PointerEvent) => {
        event.stopPropagation();
    };

    prompt.addEventListener('pointerdown', stopPointer);
    prompt.addEventListener('click', () => {
        if (prompt.classList.contains('visible')) {
            fire('inspect');
        }
    });

    touchCameraBtn.addEventListener('pointerdown', stopPointer);
    touchCameraBtn.addEventListener('click', () => fire('cameraToggle'));

    touchMusicBtn.addEventListener('pointerdown', stopPointer);
    touchMusicBtn.addEventListener('click', () => fire('musicToggle'));

    touchPauseBtn.addEventListener('pointerdown', stopPointer);
    touchPauseBtn.addEventListener('click', () => fire('pause'));

    touchJumpBtn.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        fire('jump');
    });

    q('[data-resume]').addEventListener('click', () => fire('resume'));
    q('[data-to-menu]').addEventListener('click', () => fire('toMenu'));
    closeBtn.addEventListener('click', () => fire('close'));
    q('[data-prev]').addEventListener('click', () => fire('prev'));
    q('[data-next]').addEventListener('click', () => fire('next'));

    let swipeId: number | null = null;
    let swipeStartX = 0;
    let swipeStartY = 0;
    let suppressBackdropClick = false;
    let pointerDownInEditor = false;

    lightbox.addEventListener('pointerdown', (event) => {
        const target = event.target as HTMLElement;
        pointerDownInEditor = Boolean(target.closest('[data-caption-editor]'));
        if (pointerDownInEditor || target.closest('button')) {
            return;
        }
        swipeId = event.pointerId;
        swipeStartX = event.clientX;
        swipeStartY = event.clientY;
    });
    lightbox.addEventListener('pointerup', (event) => {
        if (event.pointerId !== swipeId) {
            return;
        }
        swipeId = null;
        const dx = event.clientX - swipeStartX;
        const dy = event.clientY - swipeStartY;
        if (Math.abs(dx) >= SWIPE_MIN_X && Math.abs(dx) > Math.abs(dy) * 1.2) {
            suppressBackdropClick = true;
            window.setTimeout(() => {
                suppressBackdropClick = false;
            }, 0);
            fire(dx < 0 ? 'next' : 'prev');
        }
    });
    lightbox.addEventListener('pointercancel', () => {
        swipeId = null;
    });

    lightbox.addEventListener('click', (event) => {
        const startedInEditor = pointerDownInEditor;
        pointerDownInEditor = false;
        if (suppressBackdropClick || startedInEditor) {
            return;
        }
        if (event.target === lightbox) {
            fire('close');
        }
    });

    let toastTimer = 0;

    return {
        setState(state) {
            pause.classList.toggle('hidden-soft', state !== 'paused');
            lightbox.classList.toggle('hidden-soft', state !== 'viewing');
            crosshair.classList.toggle('hidden', state !== 'playing');
            touchControls.classList.toggle('hidden', state !== 'playing');
            hint.classList.toggle('hidden', state === 'menu');
            if (state !== 'playing') {
                prompt.classList.remove('visible');
                setJoystick(-1, -1, -1, -1);
            }
            if (state !== 'viewing' && document.activeElement === captionInput) {
                captionInput.blur();
            }
        },
        setInputMode(mode) {
            const touch = mode === 'touch';
            prompt.textContent = touch ? 'Toca para ver' : 'Clic para ver';
            closeBtn.textContent = touch ? 'Cerrar' : 'Cerrar (Esc)';
        },
        setHover(hovering) {
            crosshair.classList.toggle('heart', hovering);
            prompt.classList.toggle('visible', hovering);
        },
        setJoystick,
        showMemory(memory, index, total, options) {
            photo.src = memory.url ?? PLACEHOLDER_IMG;
            photo.classList.toggle('placeholder', !memory.url);
            photo.alt = memory.caption;
            date.textContent = memory.dateLabel;
            date.classList.toggle('hidden', !memory.dateLabel);
            counter.textContent = `${index + 1} / ${total}`;

            const nextEditable = Boolean(options?.editable && memory.photoId);
            const nextSaved = normalizeCaption(memory.photoCaption ?? '');
            const keepInput = Boolean(
                options?.preserveInput && nextEditable && document.activeElement === captionInput
            );

            editable = nextEditable;
            savedCaption = nextSaved;
            caption.textContent = memory.caption;
            caption.classList.toggle('hidden', editable);
            captionEditor.classList.toggle('hidden', !editable);
            captionStatus.classList.toggle('hidden', !editable);

            if (keepInput) {
                syncSaveVisibility();
                return;
            }

            savingCaption = false;
            captionInput.disabled = false;
            captionInput.value = editable ? savedCaption : '';
            setCaptionStatus('');
            syncSaveVisibility();
        },
        setCaptionSaving(saving) {
            savingCaption = saving;
            captionInput.disabled = saving;
            syncSaveVisibility();
        },
        setCaptionValue(nextCaption, options) {
            const clean = normalizeCaption(nextCaption);
            if (options?.saved !== false) {
                savedCaption = clean;
            }
            captionInput.value = clean;
            syncSaveVisibility();
        },
        setCaptionStatus,
        isEditingCaption: () => document.activeElement === captionInput,
        setMusic(enabled, available) {
            musicLabel.textContent = available ? (enabled ? 'música' : 'música apagada') : 'sin música';
            musicLabel.classList.toggle('muted', !enabled || !available);
            touchMusicBtn.classList.toggle('muted', !enabled || !available);
            touchMusicBtn.setAttribute('aria-pressed', String(enabled && available));
            touchMusicBtn.setAttribute(
                'aria-label',
                available ? (enabled ? 'Apagar música' : 'Encender música') : 'Sin música'
            );
        },
        toast(text, ms = 2200) {
            toastEl.textContent = text;
            toastEl.classList.add('visible');
            window.clearTimeout(toastTimer);
            toastTimer = window.setTimeout(() => toastEl.classList.remove('visible'), ms);
        },
        onResume: (fn) => handlers.resume.push(fn),
        onToMenu: (fn) => handlers.toMenu.push(fn),
        onClose: (fn) => handlers.close.push(fn),
        onPrev: (fn) => handlers.prev.push(fn),
        onNext: (fn) => handlers.next.push(fn),
        onInspect: (fn) => handlers.inspect.push(fn),
        onJump: (fn) => handlers.jump.push(fn),
        onPause: (fn) => handlers.pause.push(fn),
        onCameraToggle: (fn) => handlers.cameraToggle.push(fn),
        onMusicToggle: (fn) => handlers.musicToggle.push(fn),
        onCaptionSave: (fn) => captionSaveHandlers.push(fn),
        onCaptionEditEnd: (fn) => handlers.captionEditEnd.push(fn)
    };
};
