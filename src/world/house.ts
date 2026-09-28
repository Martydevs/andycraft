import { Color, Vec3 } from 'playcanvas';

import { B } from './blocks';
import type { BlockId } from './blocks';
import type { VoxelGrid } from './voxel-grid';

/**
 * The house footprint in block coordinates (inclusive). Walls sit on x0/x1 and z0/z1; the
 * interior is everything strictly inside. +Z is the front (the path side).
 */
export const HOUSE = {
    x0: -5,
    x1: 5,
    z0: -4,
    z1: 4,
    /** Block y of the plank floor; the player walks on floor + 1. */
    floor: 5,
    wallY0: 6,
    wallY1: 10,
    ceiling: 11,
    doorX: 0,
    doorZ: 4,
    centerX: 0.5,
    centerZ: 0.5
};

/** Interior bounds in world units. */
export const HOUSE_INTERIOR = {
    minX: HOUSE.x0 + 1,
    maxX: HOUSE.x1,
    minZ: HOUSE.z0 + 1,
    maxZ: HOUSE.z1,
    minY: HOUSE.floor + 1,
    maxY: HOUSE.ceiling
};

export const isInsideHouse = (p: Vec3) =>
    p.x >= HOUSE_INTERIOR.minX &&
    p.x <= HOUSE_INTERIOR.maxX &&
    p.z >= HOUSE_INTERIOR.minZ &&
    p.z <= HOUSE_INTERIOR.maxZ + 1.2;

export type PointLightDef = {
    position: Vec3;
    color: Color;
    intensity: number;
    range: number;
    /** Flicker amplitude, 0 for steady. */
    flicker: number;
};

export type HouseInfo = {
    lights: PointLightDef[];
    /** The clean wall the polaroids hang on: a rectangle on the plane z = wallZ facing +Z. */
    photoWall: { minX: number; maxX: number; minY: number; maxY: number; z: number };
    /** Where the fairy-light string runs, in world units. */
    fairyLights: { from: Vec3; to: Vec3 };
    furnace: Vec3;
    /** Where the desk stands: on the carpet, at the centre of the room (bottom centre). */
    deskSpot: Vec3;
    ridgeY: number;
};

const ROOF_STEPS = 6;

export const buildHouse = (grid: VoxelGrid): HouseInfo => {
    const { x0, x1, z0, z1, floor, wallY0, wallY1, ceiling } = HOUSE;

    // foundation and plank floor
    for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
            const edge = x === x0 || x === x1 || z === z0 || z === z1;
            grid.set(x, floor, z, edge ? B.Cobble : B.OakPlanks);
            for (let y = wallY0; y <= ceiling + ROOF_STEPS; y++) {
                grid.set(x, y, z, B.Air);
            }
        }
    }

    // walls
    for (let y = wallY0; y <= wallY1; y++) {
        for (let z = z0; z <= z1; z++) {
            for (let x = x0; x <= x1; x++) {
                const onX = x === x0 || x === x1;
                const onZ = z === z0 || z === z1;
                if (!onX && !onZ) {
                    continue;
                }
                const corner = onX && onZ;
                let id: BlockId = B.OakPlanks;
                if (corner) {
                    id = B.OakLog;
                } else if (z === z0) {
                    id = B.BirchPlanks;
                } else if (y === wallY0) {
                    id = B.Cobble;
                }
                grid.set(x, y, z, id);
            }
        }
    }

    // windows on the sides and the front, two blocks high
    for (const y of [wallY0 + 1, wallY0 + 2]) {
        for (const z of [z0 + 2, z0 + 3, z1 - 3, z1 - 2]) {
            grid.set(x0, y, z, B.Glass);
            grid.set(x1, y, z, B.Glass);
        }
        for (const x of [x0 + 2, x0 + 3, x1 - 3, x1 - 2]) {
            grid.set(x, y, z1, B.Glass);
        }
    }

    // doorway with log jambs and a lantern above it
    grid.set(HOUSE.doorX, wallY0, z1, B.Air);
    grid.set(HOUSE.doorX, wallY0 + 1, z1, B.Air);
    grid.set(HOUSE.doorX - 1, wallY0, z1, B.OakLog);
    grid.set(HOUSE.doorX - 1, wallY0 + 1, z1, B.OakLog);
    grid.set(HOUSE.doorX + 1, wallY0, z1, B.OakLog);
    grid.set(HOUSE.doorX + 1, wallY0 + 1, z1, B.OakLog);
    grid.set(HOUSE.doorX, wallY1, z1 + 1, B.HangingLantern);

    // stepped gable roof, ridge along X, with eaves
    for (let k = 0; k < ROOF_STEPS; k++) {
        const y = ceiling + k;
        const za = z0 - 1 + k;
        const zb = z1 + 1 - k;
        if (za > zb) {
            break;
        }
        for (let z = za; z <= zb; z++) {
            for (let x = x0 - 1; x <= x1 + 1; x++) {
                const shell = z === za || z === zb || k === 0;
                grid.set(x, y, z, shell ? B.DarkPlanks : B.OakPlanks);
            }
        }
    }
    const ridgeY = ceiling + Math.min(ROOF_STEPS, Math.floor((z1 - z0 + 2) / 2)) + 1;

    // interior props
    const inY = floor + 1;
    grid.set(x0 + 1, inY, z0 + 4, B.Furnace, 1);
    grid.set(x0 + 1, inY, z0 + 6, B.CraftingTable, 1);
    grid.set(x1 - 1, inY, z0 + 2, B.Chest, 3);
    grid.set(x1 - 1, inY, z0 + 3, B.Chest, 3);
    for (let z = z0 + 3; z <= z0 + 5; z++) {
        for (let x = x0 + 4; x <= x1 - 3; x++) {
            grid.set(x, inY, z, B.Carpet);
        }
    }
    grid.set(x0 + 3, wallY1, z0 + 4, B.HangingLantern);
    grid.set(x1 - 3, wallY1, z0 + 4, B.HangingLantern);

    const furnace = new Vec3(x0 + 1.5, inY + 0.5, z0 + 4.5);
    const lights: PointLightDef[] = [
        {
            position: new Vec3(x0 + 2.2, inY + 0.55, z0 + 4.5),
            color: new Color(1, 0.6, 0.3),
            intensity: 3.2,
            range: 7,
            flicker: 0.35
        },
        {
            position: new Vec3(x0 + 3.5, wallY1 + 0.4, z0 + 4.5),
            color: new Color(1, 0.86, 0.66),
            intensity: 1.5,
            range: 9,
            flicker: 0.06
        },
        {
            position: new Vec3(x1 - 2.5, wallY1 + 0.4, z0 + 4.5),
            color: new Color(1, 0.86, 0.66),
            intensity: 1.5,
            range: 9,
            flicker: 0.06
        },
        {
            // a soft wash so the polaroids read clearly
            position: new Vec3(HOUSE.centerX, wallY1 - 0.2, z0 + 2.6),
            color: new Color(1, 0.9, 0.82),
            intensity: 0.7,
            range: 7,
            flicker: 0
        },
        {
            position: new Vec3(HOUSE.doorX + 0.5, wallY1 + 0.3, z1 + 1.5),
            color: new Color(1, 0.86, 0.66),
            intensity: 1.8,
            range: 7,
            flicker: 0.06
        }
    ];

    return {
        lights,
        // the carpet is one sixteenth thick
        deskSpot: new Vec3(HOUSE.centerX, inY + 1 / 16, HOUSE.centerZ),
        photoWall: {
            minX: x0 + 1.35,
            maxX: x1 - 0.35,
            minY: inY + 0.35,
            maxY: ceiling - 0.55,
            z: z0 + 1 + 0.02
        },
        fairyLights: {
            from: new Vec3(x0 + 1.1, ceiling - 0.25, z0 + 1.18),
            to: new Vec3(x1 - 0.1, ceiling - 0.25, z0 + 1.18)
        },
        furnace,
        ridgeY
    };
};
