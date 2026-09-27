import type { AppBase, Entity } from 'playcanvas';
import { Color, StandardMaterial, Vec3 } from 'playcanvas';

import { B } from '../world/blocks';
import { meshGrid } from '../world/mesher';
import { VoxelGrid } from '../world/voxel-grid';

/** 5 × 7 bitmap glyphs, top row first. */
const FONT: Record<string, string[]> = {
    T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
    A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
    O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
    D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
    R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....']
};

const GLYPH_W = 5;
const GLYPH_H = 7;
const GAP = 1;
const LINE_GAP = 2;

export type LoveSign = {
    entity: Entity;
    /** World-space centre of the letters, for the heart particles. */
    center: Vec3;
    width: number;
    update(dt: number): void;
};

/**
 * "TE AMO / ANDREA" as voxel letters in a single draw call, emissive so the bloom makes them
 * glow, floating above the roof with a slow bob and a breathing pulse.
 *
 * @param app - The application.
 * @param center - Where the sign's centre floats.
 * @param scale - Block size of one letter pixel, in world units.
 * @returns The sign handle.
 */
export const createLoveSign = (app: AppBase, center: Vec3, scale = 0.42): LoveSign => {
    const lines = ['TE AMO', 'ANDREA'];
    const width = Math.max(...lines.map((l) => l.length)) * (GLYPH_W + GAP) - GAP;
    const height = lines.length * GLYPH_H + (lines.length - 1) * LINE_GAP;

    const grid = new VoxelGrid(width, height, 1, 0, 0);
    lines.forEach((line, row) => {
        const lineWidth = line.length * (GLYPH_W + GAP) - GAP;
        const x0 = Math.floor((width - lineWidth) / 2);
        // rows count down from the top line
        const yTop = height - 1 - row * (GLYPH_H + LINE_GAP);
        [...line].forEach((ch, i) => {
            const glyph = FONT[ch] ?? FONT[' '];
            for (let gy = 0; gy < GLYPH_H; gy++) {
                for (let gx = 0; gx < GLYPH_W; gx++) {
                    if (glyph[gy][gx] === '#') {
                        grid.set(x0 + i * (GLYPH_W + GAP) + gx, yTop - gy, 0, B.Sign);
                    }
                }
            }
        });
    });

    const material = new StandardMaterial();
    material.name = 'love-sign';
    material.diffuse = new Color(0.95, 0.4, 0.55);
    material.diffuseVertexColor = true;
    material.diffuseVertexColorChannel = 'rgb';
    material.emissive = new Color(1, 0.45, 0.62);
    material.emissiveIntensity = 4.5;
    material.useMetalness = false;
    material.update();

    const { root } = meshGrid(
        grid,
        app.graphicsDevice,
        { opaque: material, cutout: material, glass: material, glow: material },
        { castShadows: false }
    );
    root.name = 'love-sign';
    root.setLocalScale(scale, scale, scale);
    const base = new Vec3(center.x - (width * scale) / 2, center.y - (height * scale) / 2, center.z - scale / 2);
    root.setPosition(base);
    app.root.addChild(root);

    let time = 0;
    return {
        entity: root,
        center: center.clone(),
        width: width * scale,
        update(dt) {
            time += dt;
            root.setPosition(base.x, base.y + Math.sin(time * 0.9) * 0.28, base.z);
            material.emissiveIntensity = 4.5 + Math.sin(time * 1.5) * 1.2;
            material.update();
        }
    };
};
