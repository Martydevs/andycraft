/**
 * Paints character skins in the standard 64 × 64 box-model layout (an inner layer plus an outer
 * layer drawn slightly larger for hair volume, glasses and coats). Only the layout is shared
 * with the well-known format; every pixel here is painted by code.
 */

export const SKIN_SIZE = 64;

export type Face = 'top' | 'bottom' | 'right' | 'front' | 'left' | 'back';

export const FACES: Face[] = ['top', 'bottom', 'right', 'front', 'left', 'back'];

/** A box's texture origin and size in skin pixels. */
export type PartRect = { u: number; v: number; w: number; h: number; d: number };

export type PartName = 'head' | 'body' | 'armR' | 'armL' | 'legR' | 'legL';

export type SkinLayout = Record<PartName, { inner: PartRect; outer: PartRect }>;

/**
 * Texture layout of every body part. "Right" is the character's right; slim models have
 * three-pixel arms.
 *
 * @param slim - Whether the arms are three pixels wide.
 * @returns The layout.
 */
export const skinLayout = (slim: boolean): SkinLayout => {
    const aw = slim ? 3 : 4;
    const box = (u: number, v: number, w: number, h: number, d: number): PartRect => ({ u, v, w, h, d });
    return {
        head: { inner: box(0, 0, 8, 8, 8), outer: box(32, 0, 8, 8, 8) },
        body: { inner: box(16, 16, 8, 12, 4), outer: box(16, 32, 8, 12, 4) },
        armR: { inner: box(40, 16, aw, 12, 4), outer: box(40, 32, aw, 12, 4) },
        armL: { inner: box(32, 48, aw, 12, 4), outer: box(48, 48, aw, 12, 4) },
        legR: { inner: box(0, 16, 4, 12, 4), outer: box(0, 32, 4, 12, 4) },
        legL: { inner: box(16, 48, 4, 12, 4), outer: box(0, 48, 4, 12, 4) }
    };
};

/**
 * The rectangle of one face inside the skin. Side faces are upright as seen from outside; the
 * top has the front edge at its bottom row, the bottom has it at its top row.
 *
 * @param p - The part.
 * @param face - Which face.
 * @returns x, y, width and height in skin pixels.
 */
export const faceRect = (p: PartRect, face: Face): [number, number, number, number] => {
    switch (face) {
        case 'top':
            return [p.u + p.d, p.v, p.w, p.d];
        case 'bottom':
            return [p.u + p.d + p.w, p.v, p.w, p.d];
        case 'right':
            return [p.u, p.v + p.d, p.d, p.h];
        case 'front':
            return [p.u + p.d, p.v + p.d, p.w, p.h];
        case 'left':
            return [p.u + p.d + p.w, p.v + p.d, p.d, p.h];
        case 'back':
            return [p.u + p.d * 2 + p.w, p.v + p.d, p.w, p.h];
    }
};

export type Rgb = readonly [number, number, number];

/** Where a pixel sits on its face, for painters. */
export type Pixel = {
    face: Face;
    /** Column and row inside the face, from its top-left as drawn in the skin. */
    x: number;
    y: number;
    /** Face size. */
    w: number;
    h: number;
    /**
     * Distance in columns from the front edge on the side faces (0 = touching the front), or
     * -1 on the other faces.
     */
    fromFront: number;
};

/** Returns a colour, or null to leave the pixel as it is (transparent on a fresh layer). */
export type Painter = (px: Pixel) => Rgb | null;

const hash = (x: number, y: number, seed: number) => {
    let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

/** Brightness jitter so flat fabric reads as cloth rather than plastic. */
export const vary = (c: Rgb, amount: number, x: number, y: number, seed = 1): Rgb => {
    const k = 1 + (hash(x, y, seed) - 0.5) * 2 * amount;
    return [c[0] * k, c[1] * k, c[2] * k];
};

export const shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

export const noise = hash;

export class SkinCanvas {
    readonly canvas: HTMLCanvasElement;

    private readonly image: ImageData;

    constructor() {
        this.canvas = document.createElement('canvas');
        this.canvas.width = SKIN_SIZE;
        this.canvas.height = SKIN_SIZE;
        this.image = new ImageData(SKIN_SIZE, SKIN_SIZE);
    }

    set(x: number, y: number, c: Rgb) {
        const i = (y * SKIN_SIZE + x) * 4;
        this.image.data[i] = Math.max(0, Math.min(255, Math.round(c[0])));
        this.image.data[i + 1] = Math.max(0, Math.min(255, Math.round(c[1])));
        this.image.data[i + 2] = Math.max(0, Math.min(255, Math.round(c[2])));
        this.image.data[i + 3] = 255;
    }

    /**
     * Runs a painter over every face of a part.
     *
     * @param part - The part rectangle.
     * @param painter - The per-pixel painter.
     * @param faces - Faces to paint; all by default.
     */
    paint(part: PartRect, painter: Painter, faces: Face[] = FACES) {
        for (const face of faces) {
            const [fx, fy, w, h] = faceRect(part, face);
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const fromFront = face === 'right' ? w - 1 - x : face === 'left' ? x : -1;
                    const c = painter({ face, x, y, w, h, fromFront });
                    if (c) {
                        this.set(fx + x, fy + y, c);
                    }
                }
            }
        }
    }

    /** Uploads the painted pixels to the canvas and returns it. */
    finish() {
        this.canvas.getContext('2d')!.putImageData(this.image, 0, 0);
        return this.canvas;
    }
}
