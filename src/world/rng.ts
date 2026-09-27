/**
 * Small deterministic random utilities so the world layout is identical on every visit.
 */

export type Rng = {
    /** Uniform in [0, 1). */
    next(): number;
    /** Uniform in [min, max). */
    range(min: number, max: number): number;
    /** Integer in [0, n). */
    int(n: number): number;
    chance(probability: number): boolean;
    pick<T>(items: readonly T[]): T;
};

/** Mulberry32: tiny, fast and good enough for scenery. */
export const createRng = (seed: number): Rng => {
    let a = seed >>> 0;
    const next = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
        next,
        range: (min, max) => min + next() * (max - min),
        int: (n) => Math.floor(next() * n),
        chance: (p) => next() < p,
        pick: (items) => items[Math.floor(next() * items.length)]
    };
};

/** Integer lattice hash in [0, 1). */
export const hash2 = (x: number, y: number, seed: number) => {
    let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
};

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Smooth value noise in [0, 1). */
export const valueNoise2 = (x: number, y: number, seed: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = smooth(x - x0);
    const ty = smooth(y - y0);
    const a = hash2(x0, y0, seed);
    const b = hash2(x0 + 1, y0, seed);
    const c = hash2(x0, y0 + 1, seed);
    const d = hash2(x0 + 1, y0 + 1, seed);
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
};

/** Fractal value noise in [0, 1). */
export const fbm2 = (x: number, y: number, seed: number, octaves = 3) => {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
        sum += valueNoise2(x * freq, y * freq, seed + i * 17) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2;
    }
    return sum / norm;
};
