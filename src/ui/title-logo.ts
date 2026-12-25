import { paintAtlas, ATLAS_TILES, TILE, TILE_PX } from '../world/atlas-paint';

import { GLYPH_H, GLYPH_W, PIXEL_FONT } from './pixel-font';

/** Canvas pixels per glyph pixel. */
const CELL = 12;
/** Canvas pixels per stone texel, so each glyph pixel shows 4 × 4 texels. */
const TEXEL = 3;
/** Depth of the carved-stone extrusion below the letter faces. */
const DEPTH = 6;
/** Dark outline around the whole shape. */
const OUTLINE = 3;
const PAD = OUTLINE + 1;

let atlasCanvas: HTMLCanvasElement | null = null;

/**
 * One tile of the block atlas on its own canvas, scaled up with hard pixel edges.
 *
 * @param index - The tile index (see `TILE`).
 * @param scale - Canvas pixels per texel.
 * @returns The tile canvas.
 */
export const atlasTile = (index: number, scale = 1) => {
    atlasCanvas ??= paintAtlas();
    const tile = document.createElement('canvas');
    tile.width = TILE_PX * scale;
    tile.height = TILE_PX * scale;
    const ctx = tile.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
        atlasCanvas,
        (index % ATLAS_TILES) * TILE_PX,
        Math.floor(index / ATLAS_TILES) * TILE_PX,
        TILE_PX,
        TILE_PX,
        0,
        0,
        tile.width,
        tile.height
    );
    return tile;
};

/**
 * Draws the title as carved stone letters: the 5 × 7 pixel font filled with the atlas cobble
 * texture, bevelled edges, a dark extrusion underneath and a black outline. Returned as a
 * canvas the menu scales up with `image-rendering: pixelated`.
 *
 * @param text - Upper-case title text.
 * @returns The logo canvas.
 */
export const drawTitleLogo = (text: string) => {
    const cols = text.length * (GLYPH_W + 1) - 1;
    const lit = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= cols || y >= GLYPH_H) {
            return false;
        }
        const glyph = PIXEL_FONT[text[Math.floor(x / (GLYPH_W + 1))]] ?? PIXEL_FONT[' '];
        const gx = x % (GLYPH_W + 1);
        return gx < GLYPH_W && glyph[y][gx] === '#';
    };
    const cells: [number, number][] = [];
    for (let y = 0; y < GLYPH_H; y++) {
        for (let x = 0; x < cols; x++) {
            if (lit(x, y)) {
                cells.push([x, y]);
            }
        }
    }

    const width = cols * CELL + PAD * 2;
    const height = GLYPH_H * CELL + DEPTH + PAD * 2;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    // one cobble tile from the block atlas, scaled up into a repeating pattern
    const stone = ctx.createPattern(atlasTile(TILE.cobble, TEXEL), 'repeat')!;

    const px = (x: number) => PAD + x * CELL;
    const py = (y: number) => PAD + y * CELL;

    // outline, covering faces and extrusion
    ctx.fillStyle = '#140c10';
    for (const [x, y] of cells) {
        ctx.fillRect(px(x) - OUTLINE, py(y) - OUTLINE, CELL + OUTLINE * 2, CELL + DEPTH + OUTLINE * 2);
    }

    // extrusion, darker the deeper it goes
    for (let d = DEPTH; d >= 1; d--) {
        const shade = Math.round(58 - (d / DEPTH) * 26);
        ctx.fillStyle = `rgb(${shade + 6}, ${shade}, ${shade + 2})`;
        for (const [x, y] of cells) {
            ctx.fillRect(px(x), py(y) + d, CELL, CELL);
        }
    }

    // stone faces on their own layer so the light gradient only touches them
    const faces = document.createElement('canvas');
    faces.width = width;
    faces.height = height;
    const f = faces.getContext('2d')!;
    f.imageSmoothingEnabled = false;
    f.fillStyle = stone;
    for (const [x, y] of cells) {
        f.fillRect(px(x), py(y), CELL, CELL);
    }
    for (const [x, y] of cells) {
        f.fillStyle = 'rgba(255, 250, 240, 0.32)';
        if (!lit(x, y - 1)) {
            f.fillRect(px(x), py(y), CELL, TEXEL);
        }
        if (!lit(x - 1, y)) {
            f.fillRect(px(x), py(y), TEXEL, CELL);
        }
        f.fillStyle = 'rgba(20, 10, 14, 0.35)';
        if (!lit(x, y + 1)) {
            f.fillRect(px(x), py(y) + CELL - TEXEL, CELL, TEXEL);
        }
        if (!lit(x + 1, y)) {
            f.fillRect(px(x) + CELL - TEXEL, py(y), TEXEL, CELL);
        }
    }
    const light = f.createLinearGradient(0, PAD, 0, PAD + GLYPH_H * CELL);
    light.addColorStop(0, 'rgba(255, 236, 222, 0.28)');
    light.addColorStop(0.55, 'rgba(255, 236, 222, 0)');
    light.addColorStop(1, 'rgba(40, 16, 28, 0.3)');
    f.globalCompositeOperation = 'source-atop';
    f.fillStyle = light;
    f.fillRect(0, 0, width, height);

    ctx.drawImage(faces, 0, 0);
    return canvas;
};
