import type { Pixel, Rgb, SkinLayout } from './skin-painter';
import { noise, shade, SKIN_SIZE, SkinCanvas, skinLayout, vary } from './skin-painter';

export type Skin = {
    name: string;
    /** Three-pixel arms. */
    slim: boolean;
    canvas: HTMLCanvasElement;
};

// ---- palette (tweak freely) -----------------------------------------------------------------

const SKIN_TONE: Rgb = [228, 178, 148];
const SKIN_TONE_HIM: Rgb = [222, 170, 138];
const HAIR_CURLY: Rgb = [30, 24, 27];
const HAIR_HIM: Rgb = [38, 28, 24];
const EYES: Rgb = [62, 40, 30];
const LIPS: Rgb = [196, 96, 108];
const BLUSH: Rgb = [238, 152, 150];
const GLASSES: Rgb = [24, 22, 26];
const SCRUB_PINK: Rgb = [236, 120, 160];
const COAT: Rgb = [240, 240, 243];
const PEN: Rgb = [70, 110, 205];
const RED_SHIRT: Rgb = [198, 40, 50];
const LIGHT_JEANS: Rgb = [146, 180, 216];
const BLUE_JEANS: Rgb = [54, 86, 152];
const WHITE_SHIRT: Rgb = [238, 238, 234];
const SHOE_WHITE: Rgb = [242, 242, 244];
const SHOE_BLACK: Rgb = [32, 32, 36];
const SOLE_GREY: Rgb = [150, 150, 158];
const SOLE_WHITE: Rgb = [236, 236, 238];
const EYE_WHITE: Rgb = [246, 246, 246];

type Paint = (s: SkinCanvas, L: SkinLayout) => void;

// ---- head -------------------------------------------------------------------------------------

const face =
    (skin: Rgb, brows: Rgb, opts: { blush: boolean; lips: Rgb }): Paint =>
    (s, L) => {
        s.paint(L.head.inner, ({ face: f, x, y }) => {
            if (f === 'bottom') {
                return shade(skin, 0.88);
            }
            if (f !== 'front') {
                return vary(skin, 0.02, x, y, 3);
            }
            if (y === 3 && (x === 1 || x === 2 || x === 5 || x === 6)) {
                return brows;
            }
            if (y === 4 && (x === 1 || x === 6)) {
                return EYE_WHITE;
            }
            if (y === 4 && (x === 2 || x === 5)) {
                return EYES;
            }
            if (opts.blush && y === 5 && (x === 1 || x === 6)) {
                return BLUSH;
            }
            if (y === 5 && (x === 3 || x === 4)) {
                return shade(skin, 0.93);
            }
            if (y === 6 && (x === 3 || x === 4)) {
                return opts.lips;
            }
            return vary(skin, 0.02, x, y, 4);
        });
    };

/** Three-tone curl texture with a diagonal twist so it reads as ringlets, not noise. */
const curl = (hair: Rgb, x: number, y: number, seed: number): Rgb => {
    const n = noise(x, y, seed);
    if ((x + y * 2) % 4 === 0 || n > 0.82) {
        return shade(hair, 1.9);
    }
    return n < 0.3 ? shade(hair, 0.6) : hair;
};

const curlyHair =
    (hair: Rgb): Paint =>
    (s, L) => {
        s.paint(L.head.inner, ({ face: f, x, y, fromFront }) => {
            const c = curl(hair, x, y, 11);
            switch (f) {
                case 'top':
                case 'back':
                    return c;
                case 'front':
                    return y <= 1 || (y === 2 && (x === 0 || x === 7)) ? c : null;
                case 'bottom':
                    return y >= 6 ? c : null;
                default:
                    return fromFront <= 2 && y >= 3 ? null : c;
            }
        });
        // outer layer: volume, an uneven fringe and curls framing the face
        s.paint(L.head.outer, ({ face: f, x, y, fromFront }) => {
            const c = curl(hair, x, y, 23);
            const ragged = noise(x, y, 31) > 0.55;
            switch (f) {
                case 'top':
                    return c;
                case 'back':
                    return y < 7 || ragged ? c : null;
                case 'front':
                    if (y === 0 || (y === 1 && ragged)) {
                        return c;
                    }
                    return (x === 0 || x === 7) && y <= 5 ? c : null;
                case 'bottom':
                    return y >= 6 && ragged ? c : null;
                default:
                    if (y <= 1 || fromFront >= 2) {
                        return y < 7 || ragged ? c : null;
                    }
                    return null;
            }
        });
        // shoulder-length curls over the upper back
        s.paint(
            L.body.outer,
            ({ x, y }) => (y <= 2 || (y === 3 && noise(x, y, 41) > 0.4) ? curl(hair, x, y, 43) : null),
            ['back']
        );
    };

const roundGlasses: Paint = (s, L) => {
    const RIMS = ['........', '........', '........', '.##..##.', '#..##..#', '.##..##.', '........', '........'];
    s.paint(L.head.outer, ({ face: f, x, y, fromFront }) => {
        if (f === 'front') {
            return RIMS[y][x] === '#' ? GLASSES : null;
        }
        // the temple arms run back over the ears
        if ((f === 'left' || f === 'right') && y === 4 && fromFront <= 3) {
            return GLASSES;
        }
        return null;
    });
};

const shortHair =
    (hair: Rgb): Paint =>
    (s, L) => {
        s.paint(L.head.inner, ({ face: f, x, y, fromFront }) => {
            const c = vary(hair, 0.12, x, y, 51);
            switch (f) {
                case 'top':
                    return c;
                case 'front':
                    return y === 0 || (y === 1 && (x === 0 || x === 7)) ? c : null;
                case 'back':
                    return y <= 5 || (y === 6 && (x === 0 || x === 7)) ? c : null;
                case 'bottom':
                    return y === 7 ? c : null;
                default:
                    return y <= 2 || (y <= 4 && fromFront >= 3) || (y <= 5 && fromFront >= 5) ? c : null;
            }
        });
        s.paint(L.head.outer, ({ face: f, x, y }) => {
            const c = vary(hair, 0.15, x, y, 53);
            if (f === 'top') {
                return noise(x, y, 55) > 0.35 ? c : null;
            }
            if (f === 'front') {
                return y === 0 && x >= 1 && x <= 6 && x % 2 === 1 ? c : null;
            }
            return null;
        });
    };

// ---- clothes ----------------------------------------------------------------------------------

/** A fabric fill with a darker hem on a given row. */
const cloth = (c: Rgb, px: Pixel, seed: number, hemRow = -1) =>
    vary(px.y === hemRow ? shade(c, 0.84) : c, 0.05, px.x + px.face.length * 7, px.y, seed);

const arms = (s: SkinCanvas, L: SkinLayout, sleeve: Rgb, skin: Rgb, sleeveRows: number) => {
    for (const arm of [L.armR.inner, L.armL.inner]) {
        s.paint(arm, (px) => {
            if (px.face === 'top') {
                return cloth(sleeve, px, 61);
            }
            if (px.face === 'bottom') {
                return shade(skin, 0.9);
            }
            return px.y < sleeveRows ? cloth(sleeve, px, 61, sleeveRows - 1) : vary(skin, 0.02, px.x, px.y, 62);
        });
    }
};

const scrubs =
    (pink: Rgb, skin: Rgb): Paint =>
    (s, L) => {
        s.paint(L.body.inner, (px) => {
            const { face: f, x, y } = px;
            if (f === 'front') {
                // V-neck and a chest pocket on her left
                if ((y === 0 && x >= 2 && x <= 5) || (y === 1 && (x === 3 || x === 4))) {
                    return skin;
                }
                if ((y === 1 && (x === 2 || x === 5)) || (y === 2 && (x === 3 || x === 4))) {
                    return shade(pink, 0.8);
                }
                if (y === 4 && (x === 5 || x === 6)) {
                    return shade(pink, 0.84);
                }
            }
            return cloth(pink, px, 71, 8);
        });
        arms(s, L, pink, skin, 4);
        for (const leg of [L.legR.inner, L.legL.inner]) {
            s.paint(leg, (px) => (px.y <= 8 || px.face === 'top' ? cloth(pink, px, 73) : null));
        }
    };

const shirt =
    (color: Rgb, skin: Rgb): Paint =>
    (s, L) => {
        s.paint(L.body.inner, (px) => {
            const { face: f, x, y } = px;
            if (y >= 10 && f !== 'top') {
                return null; // the jeans waist
            }
            if (f === 'front' && y === 0 && (x === 3 || x === 4)) {
                return skin;
            }
            if (f === 'front' && y === 0 && (x === 2 || x === 5)) {
                return shade(color, 0.85);
            }
            return cloth(color, px, 81, 9);
        });
        arms(s, L, color, skin, 4);
    };

const jeans =
    (color: Rgb, shoeRow: number): Paint =>
    (s, L) => {
        s.paint(L.body.inner, (px) => (px.y >= 10 ? cloth(px.y === 10 ? shade(color, 0.78) : color, px, 91) : null), [
            'front',
            'back',
            'left',
            'right'
        ]);
        s.paint(L.body.inner, (px) => cloth(color, px, 91), ['bottom']);
        const legs = [
            { part: L.legR.inner, inner: 3 },
            { part: L.legL.inner, inner: 0 }
        ];
        for (const { part, inner } of legs) {
            s.paint(part, (px) => {
                if (px.face === 'top') {
                    return cloth(color, px, 93);
                }
                if (px.face === 'bottom' || px.y >= shoeRow) {
                    return null;
                }
                const seam =
                    ((px.face === 'left' || px.face === 'right') && px.fromFront === 1) ||
                    (px.face === 'front' && px.x === inner);
                return cloth(seam ? shade(color, 0.88) : color, px, 93, shoeRow - 1);
            });
        }
    };

const shoes =
    (fromRow: number, upper: Rgb, sole: Rgb, accent?: Rgb): Paint =>
    (s, L) => {
        for (const leg of [L.legR.inner, L.legL.inner]) {
            s.paint(leg, ({ face: f, x, y, fromFront }) => {
                if (f === 'bottom') {
                    return shade(sole, 0.85);
                }
                if (f === 'top' || y < fromRow) {
                    return null;
                }
                if (y === 11) {
                    return sole;
                }
                if (accent && y === 10 && (f === 'left' || f === 'right') && fromFront >= 1 && fromFront <= 2) {
                    return accent;
                }
                if (accent && y === 10 && f === 'back' && (x === 1 || x === 2)) {
                    return accent;
                }
                if (f === 'front' && y === fromRow && (x === 1 || x === 2)) {
                    return shade(upper, upper[0] > 128 ? 0.82 : 1.6); // laces
                }
                return vary(upper, 0.03, x, y, 101);
            });
        }
    };

const labCoat: Paint = (s, L) => {
    const white = (px: Pixel, hemRow = -1) => cloth(COAT, px, 111, hemRow);
    s.paint(L.body.outer, (px) => {
        const { face: f, x, y } = px;
        if (f === 'bottom') {
            return null;
        }
        if (f === 'front') {
            if (x === 3 || x === 4) {
                return null; // open down the front
            }
            if ((x === 2 || x === 5) && y <= 3) {
                return shade(COAT, 0.84); // lapels
            }
            if (x === 6 && y === 2) {
                return PEN;
            }
            if (y === 3 && (x === 6 || x === 7)) {
                return shade(COAT, 0.86); // chest pocket
            }
            if (y === 8 && (x <= 1 || x >= 6)) {
                return shade(COAT, 0.86); // hip pockets
            }
        }
        return white(px);
    });
    for (const arm of [L.armR.outer, L.armL.outer]) {
        s.paint(arm, (px) => (px.face === 'bottom' || px.y === 11 ? null : white(px, 10)));
    }
    // the coat's skirt, split at the front where it hangs open
    const skirts = [
        { part: L.legR.outer, open: (x: number) => x >= 2 },
        { part: L.legL.outer, open: (x: number) => x <= 1 }
    ];
    for (const { part, open } of skirts) {
        s.paint(part, (px) => {
            if (px.face === 'top' || px.face === 'bottom' || px.y > 4) {
                return null;
            }
            if (px.face === 'front' && open(px.x)) {
                return null;
            }
            return white(px, 4);
        });
    }
};

// ---- presets ----------------------------------------------------------------------------------

const build = (name: string, slim: boolean, pieces: Paint[]): Skin => {
    const s = new SkinCanvas();
    const layout = skinLayout(slim);
    for (const piece of pieces) {
        piece(s, layout);
    }
    return { name, slim, canvas: s.finish() };
};

const doctorHead = [face(SKIN_TONE, HAIR_CURLY, { blush: true, lips: LIPS }), curlyHair(HAIR_CURLY), roundGlasses];

/** The four built-in skins, painted fresh on each call. */
export const presetSkins = (): Skin[] => [
    build('Andrea formal', true, [
        ...doctorHead,
        scrubs(SCRUB_PINK, SKIN_TONE),
        shoes(9, SHOE_WHITE, SOLE_GREY, SCRUB_PINK),
        labCoat,
        curlyHair(HAIR_CURLY), // hair over the coat collar
        roundGlasses
    ]),
    build('Andrea de turno', true, [
        ...doctorHead,
        scrubs(SCRUB_PINK, SKIN_TONE),
        shoes(9, SHOE_WHITE, SOLE_GREY, SCRUB_PINK)
    ]),
    build('Andrea casual', true, [
        ...doctorHead,
        shirt(RED_SHIRT, SKIN_TONE),
        jeans(LIGHT_JEANS, 10),
        shoes(10, SHOE_WHITE, SOLE_WHITE)
    ]),
    build('André', false, [
        face(SKIN_TONE_HIM, HAIR_HIM, { blush: false, lips: shade(SKIN_TONE_HIM, 0.8) }),
        shortHair(HAIR_HIM),
        shirt(WHITE_SHIRT, SKIN_TONE_HIM),
        jeans(BLUE_JEANS, 10),
        shoes(10, SHOE_BLACK, SOLE_WHITE)
    ])
];

type SkinEntry = { file?: string; name?: string; slim?: boolean };

const loadImage = (url: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`could not load ${url}`));
        img.src = url;
    });

/**
 * The presets followed by any 64 × 64 PNG skins listed in `public/skins/skins.json`
 * (`[{ "file": "x.png", "name": "…", "slim": true }]`). Missing or broken entries are skipped.
 */
export const loadSkins = async (): Promise<Skin[]> => {
    const skins = presetSkins();
    try {
        const response = await fetch('/skins/skins.json', { cache: 'no-cache' });
        if (!response.ok) {
            return skins;
        }
        const entries = (await response.json()) as unknown;
        if (!Array.isArray(entries)) {
            return skins;
        }
        for (const entry of entries as SkinEntry[]) {
            if (!entry?.file) {
                continue;
            }
            try {
                const img = await loadImage(`/skins/${encodeURIComponent(entry.file)}`);
                if (img.width !== SKIN_SIZE || img.height !== SKIN_SIZE) {
                    console.warn(`[skins] ${entry.file} must be 64 × 64`);
                    continue;
                }
                const canvas = document.createElement('canvas');
                canvas.width = SKIN_SIZE;
                canvas.height = SKIN_SIZE;
                canvas.getContext('2d')!.drawImage(img, 0, 0);
                skins.push({ name: entry.name ?? entry.file, slim: !!entry.slim, canvas });
            } catch (error) {
                console.warn('[skins]', error);
            }
        }
    } catch {
        // no manifest: presets only
    }
    return skins;
};
