import type { GameState } from '../game-state';
import type { Memory } from '../memories/manifest';

export type Hud = {
    setState(state: GameState): void;
    /** Heart crosshair and the "Clic para ver" prompt. */
    setHover(hovering: boolean): void;
    showMemory(memory: Memory, index: number, total: number): void;
    setMusic(enabled: boolean, available: boolean): void;
    toast(text: string, ms?: number): void;
    onResume(fn: () => void): void;
    onToMenu(fn: () => void): void;
    onClose(fn: () => void): void;
    onPrev(fn: () => void): void;
    onNext(fn: () => void): void;
};

const TEMPLATE = `
<div class="hud">
    <div class="crosshair hidden" data-crosshair></div>
    <div class="prompt" data-prompt>Clic para ver</div>
    <div class="hint hidden" data-hint><kbd>M</kbd> <span data-music>música</span></div>
    <div class="toast" data-toast></div>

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
    const prompt = q('[data-prompt]');
    const hint = q('[data-hint]');
    const musicLabel = q('[data-music]');
    const toastEl = q('[data-toast]');
    const pause = q('[data-pause]');
    const lightbox = q('[data-lightbox]');
    const photo = q<HTMLImageElement>('[data-photo]');
    const caption = q('[data-caption]');
    const date = q('[data-date]');
    const counter = q('[data-counter]');

    const handlers = {
        resume: [] as (() => void)[],
        toMenu: [] as (() => void)[],
        close: [] as (() => void)[],
        prev: [] as (() => void)[],
        next: [] as (() => void)[]
    };
    const fire = (key: keyof typeof handlers) => handlers[key].forEach((fn) => fn());

    q('[data-resume]').addEventListener('click', () => fire('resume'));
    q('[data-to-menu]').addEventListener('click', () => fire('toMenu'));
    q('[data-close]').addEventListener('click', () => fire('close'));
    q('[data-prev]').addEventListener('click', () => fire('prev'));
    q('[data-next]').addEventListener('click', () => fire('next'));
    lightbox.addEventListener('click', (event) => {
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
            hint.classList.toggle('hidden', state === 'menu');
            if (state !== 'playing') {
                prompt.classList.remove('visible');
            }
        },
        setHover(hovering) {
            crosshair.classList.toggle('heart', hovering);
            prompt.classList.toggle('visible', hovering);
        },
        showMemory(memory, index, total) {
            photo.src = memory.url ?? PLACEHOLDER_IMG;
            photo.classList.toggle('placeholder', !memory.url);
            photo.alt = memory.caption;
            caption.textContent = memory.caption;
            date.textContent = memory.dateLabel;
            date.classList.toggle('hidden', !memory.dateLabel);
            counter.textContent = `${index + 1} / ${total}`;
        },
        setMusic(enabled, available) {
            musicLabel.textContent = available ? (enabled ? 'música' : 'música apagada') : 'sin música';
            musicLabel.classList.toggle('muted', !enabled || !available);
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
        onNext: (fn) => handlers.next.push(fn)
    };
};
