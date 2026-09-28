import type { GraphicsDevice } from 'playcanvas';
import {
    ADDRESS_CLAMP_TO_EDGE,
    BLEND_NORMAL,
    CULLFACE_NONE,
    Color,
    FILTER_NEAREST,
    PIXELFORMAT_SRGBA8,
    StandardMaterial,
    Texture
} from 'playcanvas';

import { createRng, hash2 } from './rng';

/** Tiles per atlas row/column. */
export const ATLAS_TILES = 16;
/** Pixels per tile edge. */
export const TILE_PX = 16;

/** Tile indices. Order is the paint order below; the atlas is 16 × 16 tiles. */
export const TILE = {
    grassTop: 0,
    grassSide: 1,
    dirt: 2,
    stone: 3,
    cobble: 4,
    mossyCobble: 5,
    gravel: 6,
    oakLogSide: 7,
    oakLogTop: 8,
    oakPlanks: 9,
    birchPlanks: 10,
    darkPlanks: 11,
    oakLeaves: 12,
    blossomLeaves: 13,
    glass: 14,
    stoneBricks: 15,
    poppy: 16,
    tulip: 17,
    dandelion: 18,
    cornflower: 19,
    daisy: 20,
    allium: 21,
    roseBush: 22,
    grassTuft: 23,
    lanternSide: 24,
    lanternTop: 25,
    furnaceFront: 26,
    furnaceSide: 27,
    furnaceTop: 28,
    craftingTop: 29,
    craftingSide: 30,
    chestFront: 31,
    chestSide: 32,
    chestTop: 33,
    carpet: 34,
    white: 35,
    cakeSide: 36,
    cakeTop: 37,
    cakeSponge: 38,
    cakeSideRim: 39,
    cakeRim: 40
} as const;

type RGBA = [number, number, number, number];
type Painter = (x: number, y: number, r: number) => RGBA | null;

const rgb = (r: number, g: number, b: number, a = 255): RGBA => [r, g, b, a];
const vary = (c: RGBA, amount: number, r: number): RGBA => {
    const k = 1 + (r - 0.5) * 2 * amount;
    return [c[0] * k, c[1] * k, c[2] * k, c[3]];
};
const mix = (a: RGBA, b: RGBA, t: number): RGBA => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
    a[3] + (b[3] - a[3]) * t
];

const NONE: RGBA = [0, 0, 0, 0];

// palette (sRGB)
const GREEN = rgb(92, 158, 58);
const GREEN_DARK = rgb(58, 112, 40);
const DIRT = rgb(124, 88, 60);
const STONE = rgb(128, 128, 128);
const MORTAR = rgb(82, 80, 78);
const BARK = rgb(102, 78, 48);
const BARK_DARK = rgb(74, 55, 33);
const OAK = rgb(176, 136, 84);
const OAK_DARK = rgb(132, 98, 56);
const BIRCH = rgb(232, 228, 214);
const BIRCH_DARK = rgb(198, 192, 172);
const DARK = rgb(96, 66, 42);
const DARK_DARK = rgb(70, 46, 28);
const LEAF = rgb(56, 122, 40);
const PINK = rgb(244, 168, 196);
const PINK_DEEP = rgb(228, 120, 164);
const STEM = rgb(64, 130, 48);
const FRAME = rgb(46, 40, 34);
const GOLD = rgb(255, 214, 110);
const GOLD_BRIGHT = rgb(255, 242, 190);
const CREAM = rgb(250, 240, 222);
const CREAM_SHADE = rgb(232, 214, 186);
const SPONGE = rgb(226, 178, 96);
const SPONGE_DARK = rgb(196, 146, 72);

/** A vertical stem with a couple of leaves. Shared by all the flower tiles. */
const stem = (x: number, y: number, top: number): RGBA | null => {
    if (y >= top && y <= 15 && (x === 7 || x === 8) && (x === 7 || y > top + 2)) {
        return STEM;
    }
    if (y === 12 && (x === 5 || x === 6)) {
        return STEM;
    }
    if (y === 10 && (x === 9 || x === 10)) {
        return STEM;
    }
    return null;
};

/** Round blob helper for flower heads. */
const blob = (x: number, y: number, cx: number, cy: number, r: number) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

const cobblePainter =
    (mossy: boolean): Painter =>
    (x, y, r) => {
        // 3 × 3 stones with jittered edges
        const cx = Math.floor(x / 5.4);
        const cy = Math.floor(y / 5.4);
        const edgeX = Math.abs((x + 0.5) % 5.4) < 0.9 || Math.abs((x + 0.5) % 5.4) > 4.6;
        const edgeY = Math.abs((y + 0.5) % 5.4) < 0.9 || Math.abs((y + 0.5) % 5.4) > 4.6;
        if (edgeX || edgeY) {
            return vary(MORTAR, 0.15, r);
        }
        const stoneSeed = hash2(cx, cy, 5);
        let c = vary(STONE, 0.14, stoneSeed);
        if (mossy && hash2(cx, cy, 9) > 0.6) {
            c = mix(c, GREEN_DARK, 0.6);
        }
        return vary(c, 0.08, r);
    };

const planksPainter =
    (light: RGBA, dark: RGBA): Painter =>
    (x, y, r) => {
        const row = Math.floor(y / 4);
        const seam = y % 4 === 3;
        const shift = row % 2 === 0 ? 0 : 8;
        const vertical = (x + shift) % 16 === 0;
        if (seam || vertical) {
            return vary(dark, 0.1, r);
        }
        const grain = hash2(x, y, 3) > 0.85;
        return vary(grain ? mix(light, dark, 0.4) : light, 0.06, r);
    };

const leavesPainter =
    (base: RGBA, highlight: RGBA, holes: number): Painter =>
    (x, y, r) => {
        if (hash2(x, y, 21) < holes) {
            return NONE;
        }
        const c = hash2(x, y, 22) > 0.75 ? highlight : base;
        return vary(c, 0.18, r);
    };

const chestPainter =
    (latch: boolean): Painter =>
    (x, y, r) => {
        const border = x === 0 || x === 15 || y === 0 || y === 15 || y === 6;
        if (latch && y >= 4 && y <= 8 && x >= 6 && x <= 9) {
            return vary(rgb(198, 176, 96), 0.1, r);
        }
        if (border) {
            return vary(BARK_DARK, 0.12, r);
        }
        return vary(hash2(x, y, 33) > 0.8 ? OAK_DARK : rgb(160, 116, 62), 0.07, r);
    };

const furnaceSidePainter: Painter = (x, y, r) => {
    const border = x === 0 || x === 15 || y === 0 || y === 15;
    if (border) {
        return vary(rgb(96, 96, 96), 0.1, r);
    }
    const brick = ((y >> 2) + (x >> 2)) % 2 === 0;
    return vary(brick ? STONE : rgb(112, 112, 112), 0.08, r);
};

const PAINTERS: Record<number, Painter> = {
    [TILE.grassTop]: (x, y, r) => vary(hash2(x, y, 1) > 0.82 ? GREEN_DARK : GREEN, 0.12, r),
    [TILE.grassSide]: (x, y, r) => {
        const edge = 3 + Math.floor(hash2(x, 0, 2) * 3);
        if (y < edge) {
            return vary(y === edge - 1 ? GREEN_DARK : GREEN, 0.12, r);
        }
        return vary(hash2(x, y, 4) > 0.85 ? BARK_DARK : DIRT, 0.14, r);
    },
    [TILE.dirt]: (x, y, r) => vary(hash2(x, y, 4) > 0.85 ? BARK_DARK : DIRT, 0.14, r),
    [TILE.stone]: (x, y, r) => vary(hash2(x, y, 6) > 0.9 ? rgb(100, 100, 100) : STONE, 0.1, r),
    [TILE.cobble]: cobblePainter(false),
    [TILE.mossyCobble]: cobblePainter(true),
    [TILE.gravel]: (x, y, r) => {
        const k = hash2(x, y, 7);
        const c = k > 0.8 ? rgb(166, 160, 154) : k < 0.2 ? rgb(92, 88, 84) : rgb(134, 128, 122);
        return vary(c, 0.08, r);
    },
    [TILE.oakLogSide]: (x, y, r) => {
        const stripe = hash2(x, 0, 8) > 0.5 ? BARK_DARK : BARK;
        const knot = hash2(x, y, 9) > 0.93;
        return vary(knot ? BARK_DARK : stripe, 0.1, r);
    },
    [TILE.oakLogTop]: (x, y, r) => {
        const d = Math.sqrt((x - 7.5) ** 2 + (y - 7.5) ** 2);
        if (d > 6.6) {
            return vary(BARK_DARK, 0.1, r);
        }
        const ring = Math.floor(d * 1.3) % 2 === 0;
        return vary(ring ? rgb(196, 160, 104) : OAK_DARK, 0.06, r);
    },
    [TILE.oakPlanks]: planksPainter(OAK, OAK_DARK),
    [TILE.birchPlanks]: planksPainter(BIRCH, BIRCH_DARK),
    [TILE.darkPlanks]: planksPainter(DARK, DARK_DARK),
    [TILE.oakLeaves]: leavesPainter(LEAF, rgb(96, 168, 64), 0.22),
    [TILE.blossomLeaves]: leavesPainter(PINK, rgb(255, 224, 236), 0.2),
    [TILE.glass]: (x, y) => {
        const border = x === 0 || x === 15 || y === 0 || y === 15;
        if (border) {
            return rgb(214, 238, 244, 255);
        }
        if (x + y === 12 || x + y === 13 || x + y === 22) {
            return rgb(240, 250, 255, 130);
        }
        return rgb(200, 232, 240, 70);
    },
    [TILE.stoneBricks]: (x, y, r) => {
        const row = Math.floor(y / 4);
        const shift = row % 2 === 0 ? 0 : 4;
        const mortar = y % 4 === 3 || (x + shift) % 8 === 7;
        return vary(mortar ? MORTAR : STONE, 0.1, r);
    },
    [TILE.poppy]: (x, y) => {
        if (blob(x, y, 7.5, 5, 3.2)) {
            return blob(x, y, 7.5, 5, 1) ? rgb(30, 20, 20) : rgb(206, 38, 46);
        }
        return stem(x, y, 7);
    },
    [TILE.tulip]: (x, y) => {
        if (y >= 3 && y <= 7 && x >= 5 && x <= 10 && !(y === 3 && (x === 5 || x === 10))) {
            return (x === 6 || x === 9) && y < 6 ? PINK_DEEP : PINK;
        }
        return stem(x, y, 8);
    },
    [TILE.dandelion]: (x, y) => {
        if (blob(x, y, 7.5, 5, 2.4)) {
            return blob(x, y, 7.5, 5, 1.2) ? rgb(255, 232, 120) : rgb(248, 206, 44);
        }
        return stem(x, y, 7);
    },
    [TILE.cornflower]: (x, y) => {
        const d = Math.abs(x - 7.5) + Math.abs(y - 5);
        if (d <= 3.5 && !(d > 2.5 && (x + y) % 2 === 0)) {
            return d < 1.2 ? rgb(40, 40, 120) : rgb(78, 96, 226);
        }
        return stem(x, y, 8);
    },
    [TILE.daisy]: (x, y) => {
        if (blob(x, y, 7.5, 5, 1.4)) {
            return rgb(250, 208, 60);
        }
        if (blob(x, y, 7.5, 5, 3.6) && (x + y) % 2 === 0) {
            return rgb(248, 248, 240);
        }
        return stem(x, y, 8);
    },
    [TILE.allium]: (x, y, r) => {
        if (blob(x, y, 7.5, 4.5, 3.6)) {
            return vary(hash2(x, y, 11) > 0.5 ? rgb(196, 128, 236) : rgb(160, 96, 210), 0.1, r);
        }
        return stem(x, y, 8);
    },
    [TILE.roseBush]: (x, y, r) => {
        if (y < 2 || hash2(x, y, 12) < 0.18) {
            return NONE;
        }
        const k = hash2(x, y, 13);
        if (k > 0.86) {
            return rgb(214, 44, 70);
        }
        if (k > 0.8) {
            return PINK_DEEP;
        }
        return vary(k > 0.5 ? LEAF : GREEN_DARK, 0.15, r);
    },
    [TILE.grassTuft]: (x, y, r) => {
        const blade = (x + Math.floor(y / 3)) % 3 === 0;
        const height = 4 + Math.floor(hash2(x, 0, 14) * 8);
        if (blade && y >= 16 - height) {
            return vary(y > 12 ? GREEN_DARK : GREEN, 0.15, r);
        }
        return NONE;
    },
    [TILE.lanternSide]: (x, y) => {
        const frame = x === 0 || x === 15 || y === 0 || y === 15 || y === 3 || y === 12;
        if (frame) {
            return FRAME;
        }
        if (y < 3 || y > 12) {
            return rgb(62, 54, 46);
        }
        const bright = (x >= 6 && x <= 9) || (y >= 6 && y <= 9);
        return bright ? GOLD_BRIGHT : GOLD;
    },
    [TILE.lanternTop]: (x, y) => {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        return d < 2 ? FRAME : d < 5 ? rgb(62, 54, 46) : FRAME;
    },
    [TILE.furnaceFront]: (x, y, r) => {
        const border = x === 0 || x === 15 || y === 0 || y === 15;
        if (border) {
            return vary(rgb(96, 96, 96), 0.1, r);
        }
        if (y >= 9 && y <= 13 && x >= 4 && x <= 11) {
            // the fire box
            const k = hash2(x, y, 15);
            if (y === 13 || x === 4 || x === 11) {
                return rgb(30, 24, 20);
            }
            return k > 0.55 ? rgb(255, 224, 96) : rgb(255, 132, 30);
        }
        if (y >= 3 && y <= 5 && x >= 4 && x <= 11) {
            return rgb(52, 52, 52);
        }
        const brick = ((y >> 2) + (x >> 2)) % 2 === 0;
        return vary(brick ? STONE : rgb(112, 112, 112), 0.08, r);
    },
    [TILE.furnaceSide]: furnaceSidePainter,
    [TILE.furnaceTop]: (x, y, r) => {
        const inner = x >= 3 && x <= 12 && y >= 3 && y <= 12;
        return vary(inner ? rgb(104, 104, 104) : STONE, 0.08, r);
    },
    [TILE.craftingTop]: (x, y, r) => {
        const grid =
            (x >= 2 && x <= 13 && y >= 2 && y <= 13 && (x === 2 || x === 13 || y === 2 || y === 13)) ||
            x === 6 ||
            x === 9 ||
            y === 6 ||
            y === 9;
        if (grid && x >= 2 && x <= 13 && y >= 2 && y <= 13) {
            return vary(BARK_DARK, 0.1, r);
        }
        return vary(OAK, 0.08, r);
    },
    [TILE.craftingSide]: (x, y, r) => {
        const base = planksPainter(OAK, OAK_DARK)(x, y, r)!;
        // a saw and a hammer silhouette
        if (y >= 4 && y <= 10 && x >= 2 && x <= 6 && (x === 4 || y === 4 || y === 5)) {
            return rgb(150, 150, 150);
        }
        if (y >= 4 && y <= 11 && x >= 9 && x <= 13 && (x === 11 || y === 10)) {
            return y === 10 ? rgb(150, 150, 150) : BARK_DARK;
        }
        return base;
    },
    [TILE.chestFront]: chestPainter(true),
    [TILE.chestSide]: chestPainter(false),
    [TILE.chestTop]: chestPainter(false),
    [TILE.carpet]: (x, y, r) => {
        const weave = (x + y) % 4 === 0;
        const c = weave ? rgb(214, 108, 150) : rgb(236, 138, 176);
        return vary(c, 0.05, r);
    },
    [TILE.white]: () => rgb(255, 255, 255),
    // the birthday cake: a smooth buttercream shell over a golden sponge (see scene/birthday-cake.ts)
    [TILE.cakeSide]: (_x, y, r) => vary(y === 15 ? CREAM_SHADE : CREAM, 0.02, r),
    [TILE.cakeTop]: (_x, _y, r) => vary(CREAM, 0.02, r),
    [TILE.cakeSponge]: (x, y, r) => {
        // the cut face: airy sponge with a cream filling line through the middle
        if (y === 7 || y === 8) {
            return vary(CREAM, 0.02, r);
        }
        const crumb = hash2(x >> 1, y >> 1, 21) > 0.7;
        return vary(crumb ? SPONGE_DARK : SPONGE, 0.05, r);
    },
    // the top layer's outer ring: a piped pink-and-white ridge along the top edge of the side and
    // one pink rosette on each top face
    [TILE.cakeSideRim]: (x, y, r) => {
        if (y <= 2) {
            return vary((x >> 2) % 2 === 0 ? PINK : rgb(255, 255, 255), 0.03, r);
        }
        return vary(y === 15 ? CREAM_SHADE : CREAM, 0.02, r);
    },
    [TILE.cakeRim]: (x, y, r) => {
        const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
        if (d < 4.5) {
            return vary(d < 2 ? PINK : PINK_DEEP, 0.03, r);
        }
        return vary(CREAM, 0.02, r);
    }
};

/** Draws the whole atlas into a canvas. Exported for debugging. */
export const paintAtlas = (): HTMLCanvasElement => {
    const size = ATLAS_TILES * TILE_PX;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(size, size);
    const rng = createRng(1234);
    for (const [key, painter] of Object.entries(PAINTERS)) {
        const index = Number(key);
        const ox = (index % ATLAS_TILES) * TILE_PX;
        const oy = Math.floor(index / ATLAS_TILES) * TILE_PX;
        for (let y = 0; y < TILE_PX; y++) {
            for (let x = 0; x < TILE_PX; x++) {
                const c = painter(x, y, rng.next()) ?? NONE;
                const i = ((oy + y) * size + ox + x) * 4;
                image.data[i] = Math.max(0, Math.min(255, Math.round(c[0])));
                image.data[i + 1] = Math.max(0, Math.min(255, Math.round(c[1])));
                image.data[i + 2] = Math.max(0, Math.min(255, Math.round(c[2])));
                image.data[i + 3] = Math.max(0, Math.min(255, Math.round(c[3])));
            }
        }
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
};

export const createAtlasTexture = (device: GraphicsDevice) => {
    const canvas = paintAtlas();
    const texture = new Texture(device, {
        name: 'block-atlas',
        width: canvas.width,
        height: canvas.height,
        format: PIXELFORMAT_SRGBA8,
        // crisp pixel art: nearest filtering, no mipmaps
        minFilter: FILTER_NEAREST,
        magFilter: FILTER_NEAREST,
        mipmaps: false,
        addressU: ADDRESS_CLAMP_TO_EDGE,
        addressV: ADDRESS_CLAMP_TO_EDGE
    });
    texture.setSource(canvas);
    return texture;
};

export type BlockMaterials = {
    texture: Texture;
    opaque: StandardMaterial;
    cutout: StandardMaterial;
    glass: StandardMaterial;
    glow: StandardMaterial;
    all: StandardMaterial[];
};

/** The four materials every block in the world shares. */
export const createBlockMaterials = (device: GraphicsDevice): BlockMaterials => {
    const texture = createAtlasTexture(device);

    const base = (name: string) => {
        const m = new StandardMaterial();
        m.name = name;
        m.diffuseMap = texture;
        m.diffuseVertexColor = true;
        m.diffuseVertexColorChannel = 'rgb';
        m.useMetalness = false;
        m.gloss = 0.25;
        m.specular = new Color(0.04, 0.04, 0.04);
        return m;
    };

    const opaque = base('blocks-opaque');

    const cutout = base('blocks-cutout');
    cutout.opacityMap = texture;
    cutout.opacityMapChannel = 'a';
    cutout.alphaTest = 0.5;
    cutout.cull = CULLFACE_NONE;
    cutout.twoSidedLighting = true;

    const glass = base('blocks-glass');
    glass.opacityMap = texture;
    glass.opacityMapChannel = 'a';
    glass.blendType = BLEND_NORMAL;
    glass.gloss = 0.8;
    glass.specular = new Color(0.2, 0.2, 0.2);

    const glow = base('blocks-glow');
    glow.emissiveMap = texture;
    glow.emissive = new Color(1, 0.86, 0.6);
    glow.emissiveIntensity = 3.2;

    const all = [opaque, cutout, glass, glow];
    for (const m of all) {
        m.update();
    }
    return { texture, opaque, cutout, glass, glow, all };
};
