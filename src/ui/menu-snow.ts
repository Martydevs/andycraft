type Flake = {
    x: number;
    y: number;
    size: number;
    speed: number;
    drift: number;
    phase: number;
    alpha: number;
};

export type MenuSnow = {
    /** Starts or stops the snowfall loop; stopping clears the canvas immediately. */
    setActive(active: boolean): void;
};

const FLAKE_COUNT = 54;
const MAX_DPR = 1.5;

const createFlake = (width: number, height: number, randomY: boolean): Flake => ({
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -6 - Math.random() * 24,
    size: Math.random() < 0.35 ? 4 : Math.random() < 0.7 ? 3 : 2,
    speed: 18 + Math.random() * 28,
    drift: 8 + Math.random() * 14,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.42 + Math.random() * 0.48
});

/**
 * Lightweight 2D pixel-snowfall overlay for the home menu. Completely halts its animation loop
 * when inactive or when reduced motion is preferred, so it costs nothing during gameplay or when
 * holiday mode is turned off.
 *
 * @param canvas - The menu overlay canvas element.
 * @returns The snow controller.
 */
export const createMenuSnow = (canvas: HTMLCanvasElement): MenuSnow => {
    const ctx = canvas.getContext('2d');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = false;
    let rafId = 0;
    let lastTime = 0;
    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];

    const resize = () => {
        if (!ctx) {
            return;
        }
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        width = Math.max(1, window.innerWidth);
        height = Math.max(1, window.innerHeight);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;
        if (flakes.length === 0) {
            flakes = Array.from({ length: FLAKE_COUNT }, () => createFlake(width, height, true));
        } else {
            for (const flake of flakes) {
                flake.x = Math.min(flake.x, width);
                flake.y = Math.min(flake.y, height);
            }
        }
    };

    const clear = () => {
        if (ctx) {
            ctx.clearRect(0, 0, width, height);
        }
    };

    const stop = () => {
        if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
        }
        clear();
    };

    const tick = (now: number) => {
        if (!active || !ctx) {
            rafId = 0;
            return;
        }
        const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 1 / 60;
        lastTime = now;

        ctx.clearRect(0, 0, width, height);
        const t = now * 0.001;
        for (const flake of flakes) {
            flake.y += flake.speed * dt;
            flake.x += Math.sin(t * 0.9 + flake.phase) * flake.drift * dt;
            if (flake.y > height + 8) {
                flake.y = -6;
                flake.x = Math.random() * width;
            } else if (flake.x < -8) {
                flake.x = width + 4;
            } else if (flake.x > width + 8) {
                flake.x = -4;
            }
            ctx.fillStyle = `rgba(255, 248, 244, ${flake.alpha.toFixed(2)})`;
            ctx.fillRect(Math.round(flake.x), Math.round(flake.y), flake.size, flake.size);
        }

        rafId = window.requestAnimationFrame(tick);
    };

    const sync = () => {
        if (active && !reducedMotion.matches) {
            resize();
            if (!rafId) {
                lastTime = 0;
                rafId = window.requestAnimationFrame(tick);
            }
        } else {
            stop();
        }
    };

    window.addEventListener('resize', () => {
        if (active && !reducedMotion.matches) {
            resize();
        }
    });
    reducedMotion.addEventListener('change', sync);

    return {
        setActive(next) {
            if (next === active) {
                return;
            }
            active = next;
            sync();
        }
    };
};
