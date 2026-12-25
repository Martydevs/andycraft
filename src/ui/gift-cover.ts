import type { InputMode } from './input-mode';

export type GiftCoverOptions = {
    /** Whether to display immediately on creation (first open or `?gift`). */
    initialOpen: boolean;
    inputMode: InputMode;
};

export type GiftCover = {
    readonly visible: boolean;
    /** Signals that the 3D world and menu behind the present are ready to be revealed. */
    setReady(): void;
    setInputMode(mode: InputMode): void;
    /** Displays the wrapped present cover again (e.g. from Settings -> Ver regalo). */
    show(): void;
    /** Fired as soon as the user unwraps the present (called inside the user gesture when ready). */
    onUnwrap(fn: () => void): void;
};

const UNWRAP_DURATION_MS = 960;

const BURST_SPECS = [
    { dx: '-150px', dy: '-120px', color: '#ffe58f', delay: '0ms' },
    { dx: '-110px', dy: '-155px', color: '#fff8f4', delay: '30ms' },
    { dx: '-55px', dy: '-165px', color: '#ff8fab', delay: '15ms' },
    { dx: '0px', dy: '-175px', color: '#ffe58f', delay: '0ms' },
    { dx: '60px', dy: '-165px', color: '#fff8f4', delay: '25ms' },
    { dx: '120px', dy: '-150px', color: '#ff8fab', delay: '10ms' },
    { dx: '160px', dy: '-110px', color: '#ffe58f', delay: '35ms' },
    { dx: '-175px', dy: '-20px', color: '#fff8f4', delay: '20ms' },
    { dx: '175px', dy: '-20px', color: '#fff8f4', delay: '20ms' },
    { dx: '-145px', dy: '95px', color: '#ffe58f', delay: '40ms' },
    { dx: '-75px', dy: '130px', color: '#ff8fab', delay: '15ms' },
    { dx: '75px', dy: '130px', color: '#ff8fab', delay: '15ms' },
    { dx: '145px', dy: '95px', color: '#ffe58f', delay: '40ms' },
    { dx: '0px', dy: '150px', color: '#fff8f4', delay: '30ms' }
];

const BURST_HTML = BURST_SPECS.map(
    (s) =>
        `<span class="gift-spark" style="--dx:${s.dx};--dy:${s.dy};--spark-color:${s.color};--spark-delay:${s.delay}"></span>`
).join('');

const BOW_SVG = `
<svg class="gift-bow-svg" viewBox="0 0 36 22" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#6e4308" d="M6 3h7v1h2v2h2v1h2V6h2V4h2V3h7v1h2v2h1v5h-1v2h-2v1h-6v1h1v2h2v3h-4v-1h-2v-2h-1v-2h-4v2h-1v2h-2v1H9v-3h2v-2h1v-1H6v-1H4v-2H3V6h1V4h2z"/>
    <path fill="#f7cf63" d="M7 4h5v1h2v2h2v4h-3v1H6v-1H5V6h1V5h1zM24 4h5v1h1v1h1v5h-1v1h-7v-1h-3V7h2V5h2z"/>
    <path fill="#fff0b5" d="M8 5h4v1h2v2h-2V7H8V6H7V5zM24 5h4v1h-1v1h-4v1h-2V6h3z"/>
    <path fill="#d49622" d="M7 9h5v2H7zM24 9h5v2h-5zM15 7h6v6h-6z"/>
    <path fill="#f7cf63" d="M16 8h4v4h-4z"/>
    <path fill="#fff0b5" d="M17 8h2v2h-2z"/>
    <path fill="#f7cf63" d="M13 13h3v3h-1v2h-2v1h-3v-2h2v-2h1zM20 13h3v2h1v2h2v2h-3v-1h-2v-2h-1z"/>
    <path fill="#d49622" d="M14 14h2v2h-1v1h-1zM20 14h2v3h-1v-1h-1z"/>
</svg>`;

const HOLLY_SVG = `
<svg class="gift-tag-holly" viewBox="0 0 24 12" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#1e6b3a" d="M3 5h4v1h2v2H7v1H4V8H2V6h1zM17 5h4v1h1v2h-2v1h-3V8h-2V6h2z"/>
    <path fill="#339957" d="M4 6h3v1H4zM17 6h3v1h-3z"/>
    <path fill="#c92442" d="M10 4h4v4h-4z"/>
    <path fill="#ff5e7a" d="M10 4h2v2h-2z"/>
    <path fill="#8f132a" d="M9 6h2v2H9zM13 6h2v2h-2z"/>
</svg>`;

const TEMPLATE = `
<div class="gift-cover hidden" data-gift-cover role="dialog" aria-modal="true" aria-label="Regalo de Navidad de André para Andrea" aria-hidden="true">
    <div class="gift-half left" aria-hidden="true">
        <div class="gift-paper"></div>
        <div class="gift-ribbon-h"></div>
        <div class="gift-ribbon-v"></div>
    </div>
    <div class="gift-half right" aria-hidden="true">
        <div class="gift-paper"></div>
        <div class="gift-ribbon-h"></div>
        <div class="gift-ribbon-v"></div>
    </div>
    <div class="gift-burst" aria-hidden="true">${BURST_HTML}</div>
    <button type="button" class="gift-center" data-gift-trigger aria-label="Abrir regalo de André para Andrea">
        <div class="gift-bow" aria-hidden="true">${BOW_SVG}</div>
        <div class="gift-string" aria-hidden="true"></div>
        <div class="gift-tag">
            <span class="gift-eyelet" aria-hidden="true"></span>
            <div class="gift-tag-inner">
                ${HOLLY_SVG}
                <p class="gift-tag-line from">de André,</p>
                <p class="gift-tag-line to">para Andrea</p>
            </div>
        </div>
        <span class="gift-cta" data-gift-cta>Clic para abrir tu regalo</span>
    </button>
</div>`;

/**
 * Full-screen holiday present cover shown on first open (and replayable from Ajustes).
 * Mounted early in startup so the 3D world loads behind the wrapping paper with no flash.
 *
 * @param options - Initial visibility and input mode.
 * @returns The gift cover controller.
 */
export const createGiftCover = (options: GiftCoverOptions): GiftCover => {
    document.body.insertAdjacentHTML('beforeend', TEMPLATE);
    const root = document.querySelector<HTMLElement>('[data-gift-cover]')!;
    const trigger = root.querySelector<HTMLButtonElement>('[data-gift-trigger]')!;
    const cta = root.querySelector<HTMLElement>('[data-gift-cta]')!;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    let visible = false;
    let opening = false;
    let ready = false;
    let pendingOpen = false;
    let inputMode: InputMode = options.inputMode;
    let hideTimer = 0;

    const unwrapListeners: (() => void)[] = [];

    const updateCtaText = () => {
        if (pendingOpen) {
            cta.textContent = 'Preparando tu regalo...';
            return;
        }
        cta.textContent = inputMode === 'touch' ? 'Toca para abrir tu regalo' : 'Clic para abrir tu regalo';
    };

    const finishHide = () => {
        window.clearTimeout(hideTimer);
        visible = false;
        opening = false;
        pendingOpen = false;
        root.classList.remove('opening', 'entering');
        root.classList.add('hidden');
        root.setAttribute('aria-hidden', 'true');
        updateCtaText();
    };

    const beginUnwrap = () => {
        if (!visible || opening) {
            return;
        }
        if (!ready) {
            pendingOpen = true;
            updateCtaText();
            return;
        }
        opening = true;
        pendingOpen = false;
        for (const fn of unwrapListeners) {
            fn();
        }
        root.classList.add('opening');
        const duration = reducedMotion.matches ? 260 : UNWRAP_DURATION_MS;
        window.clearTimeout(hideTimer);
        hideTimer = window.setTimeout(finishHide, duration);
    };

    const show = (instant: boolean) => {
        window.clearTimeout(hideTimer);
        visible = true;
        opening = false;
        pendingOpen = false;
        updateCtaText();
        root.classList.remove('hidden', 'opening');
        root.setAttribute('aria-hidden', 'false');
        if (!instant) {
            root.classList.add('entering');
            // trigger transition from opacity 0 -> 1 on next frame
            void root.offsetWidth;
            root.classList.remove('entering');
        }
        trigger.focus({ preventScroll: true });
    };

    root.addEventListener('click', () => {
        beginUnwrap();
    });

    window.addEventListener('keydown', (event) => {
        if (!visible || opening) {
            return;
        }
        if (event.code === 'Enter' || event.code === 'Space') {
            event.preventDefault();
            beginUnwrap();
        }
    });

    updateCtaText();
    if (options.initialOpen) {
        show(true);
    }

    return {
        get visible() {
            return visible;
        },
        setReady() {
            ready = true;
            if (pendingOpen && visible && !opening) {
                beginUnwrap();
            }
        },
        setInputMode(mode) {
            inputMode = mode;
            updateCtaText();
        },
        show() {
            show(false);
        },
        onUnwrap(fn) {
            unwrapListeners.push(fn);
        }
    };
};
