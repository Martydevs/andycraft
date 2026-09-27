import { Vec3 } from 'playcanvas';

import { B } from './blocks';
import { HOUSE } from './house';
import { createRng, fbm2, hash2 } from './rng';
import type { Rng } from './rng';
import { VoxelGrid } from './voxel-grid';

export const WORLD = {
    size: 96,
    height: 24,
    /** The first air block above the flat meadow; the player's feet rest here. */
    ground: 6,
    seed: 20240214,
    spawn: new Vec3(HOUSE.centerX, 6, 31),
    /** Looking straight down the path towards the house (-Z). */
    spawnYaw: 0
};

/** Where the stone path is at a given z: a gentle sine that lands exactly on the door. */
export const pathX = (z: number) => {
    const t = z - HOUSE.doorZ;
    if (t <= 0) {
        return HOUSE.centerX;
    }
    return HOUSE.centerX + Math.sin(t * 0.23) * 3.4 * Math.min(1, t / 6);
};

export const PATH_Z0 = HOUSE.doorZ + 1;
export const PATH_Z1 = 38;

const distanceToPath = (x: number, z: number) => {
    if (z < PATH_Z0 - 1 || z > PATH_Z1 + 1) {
        return Math.hypot(
            x - pathX(Math.max(PATH_Z0, Math.min(PATH_Z1, z))),
            z - Math.max(PATH_Z0, Math.min(PATH_Z1, z))
        );
    }
    return Math.abs(x + 0.5 - pathX(z + 0.5));
};

const inHouseArea = (x: number, z: number, margin: number) =>
    x >= HOUSE.x0 - margin && x <= HOUSE.x1 + margin && z >= HOUSE.z0 - margin && z <= HOUSE.z1 + margin;

/** Gentle hills only near the edge of the world; the meadow stays flat. */
const heightAt = (x: number, z: number) => {
    const r = Math.max(Math.abs(x), Math.abs(z) * 1.1);
    const edge = Math.max(0, (r - 27) / 18);
    const n = fbm2(x * 0.06 + 3.1, z * 0.06 + 7.7, WORLD.seed, 3);
    return WORLD.ground - 1 + Math.round(edge * edge * (2 + n * 6));
};

export type TerrainInfo = {
    grid: VoxelGrid;
    /** Lantern glass centres for the point lights. */
    lanterns: Vec3[];
};

const FLOWER_WEIGHTS: [number, number][] = [
    [B.Poppy, 0.2],
    [B.Tulip, 0.22],
    [B.Dandelion, 0.14],
    [B.Cornflower, 0.12],
    [B.Daisy, 0.16],
    [B.Allium, 0.1],
    [B.RoseBush, 0.06]
];

const pickFlower = (rng: Rng) => {
    let t = rng.next();
    for (const [id, w] of FLOWER_WEIGHTS) {
        t -= w;
        if (t <= 0) {
            return id;
        }
    }
    return B.Poppy;
};

const placeOak = (grid: VoxelGrid, x: number, z: number, rng: Rng, blossom: boolean) => {
    const base = grid.surfaceY(x, z) + 1;
    const height = 4 + rng.int(3);
    const leaves = blossom ? B.BlossomLeaves : B.OakLeaves;
    for (let y = base; y < base + height; y++) {
        grid.set(x, y, z, B.OakLog);
    }
    const top = base + height - 1;
    for (let dy = -2; dy <= 1; dy++) {
        const radius = dy === 1 ? 1 : dy === -2 ? 2 : 2.5;
        for (let dz = -3; dz <= 3; dz++) {
            for (let dx = -3; dx <= 3; dx++) {
                const d = Math.hypot(dx, dz);
                if (d > radius + 0.3) {
                    continue;
                }
                if (d > radius - 0.4 && rng.chance(0.35)) {
                    continue;
                }
                grid.setIfAir(x + dx, top + dy, z + dz, leaves);
            }
        }
    }
    grid.setIfAir(x, top + 2, z, leaves);
};

/**
 * Builds the meadow: layered ground, edge hills, the winding path with lanterns, flowers that
 * cluster near the path, and a ring of oaks with a few blossom trees close to the house.
 */
export const buildTerrain = (): TerrainInfo => {
    const half = WORLD.size / 2;
    const grid = new VoxelGrid(WORLD.size, WORLD.height, WORLD.size, -half, -half);
    const rng = createRng(WORLD.seed);
    const lanterns: Vec3[] = [];

    // ground layers
    for (let z = grid.minZ; z < grid.maxZ; z++) {
        for (let x = grid.minX; x < grid.maxX; x++) {
            const h = inHouseArea(x, z, 2) ? WORLD.ground - 1 : heightAt(x, z);
            for (let y = 0; y <= h; y++) {
                const id = y === h ? B.Grass : y >= h - 3 ? B.Dirt : B.Stone;
                grid.set(x, y, z, id);
            }
        }
    }

    // the path, with ragged edges and a mix of stones
    for (let z = PATH_Z0; z <= PATH_Z1; z++) {
        const cx = pathX(z + 0.5);
        for (let x = Math.floor(cx) - 3; x <= Math.floor(cx) + 3; x++) {
            const d = Math.abs(x + 0.5 - cx) + (hash2(x, z, 41) - 0.5) * 1.1;
            if (d > 1.7) {
                continue;
            }
            const k = hash2(x, z, 42);
            const id = k < 0.5 ? B.Cobble : k < 0.78 ? B.MossyCobble : B.Gravel;
            grid.set(x, WORLD.ground - 1, z, id);
        }
    }
    // a landing in front of the door
    for (let x = HOUSE.doorX - 1; x <= HOUSE.doorX + 1; x++) {
        grid.set(x, WORLD.ground - 1, HOUSE.doorZ + 1, B.Cobble);
    }

    // fence-post lanterns every ~6 blocks, alternating sides
    let side = 1;
    for (let z = PATH_Z1 - 4; z >= PATH_Z0 + 2; z -= 6) {
        const x = Math.round(pathX(z + 0.5) + side * 2.6 - 0.5);
        const y = grid.surfaceY(x, z) + 1;
        grid.set(x, y, z, B.Fence);
        grid.set(x, y + 1, z, B.Lantern);
        lanterns.push(new Vec3(x + 0.5, y + 1.3, z + 0.5));
        side = -side;
    }

    // trees: a ring around the meadow, kept off the path and away from the house
    const trees: [number, number][] = [];
    const tryTree = (x: number, z: number, blossom: boolean, minSpacing: number) => {
        if (inHouseArea(x, z, 4) || distanceToPath(x, z) < 6.5) {
            return false;
        }
        // keep the first view down the path open
        if (Math.hypot(x - WORLD.spawn.x, z - WORLD.spawn.z) < 12) {
            return false;
        }
        if (Math.abs(x) > half - 5 || Math.abs(z) > half - 5) {
            return false;
        }
        for (const [tx, tz] of trees) {
            if (Math.hypot(tx - x, tz - z) < minSpacing) {
                return false;
            }
        }
        trees.push([x, z]);
        placeOak(grid, x, z, rng, blossom);
        return true;
    };
    for (const [x, z] of [
        [-10, 4],
        [11, -3],
        [10, 9],
        [-10, 13],
        [13, 15]
    ]) {
        tryTree(x, z, true, 4);
    }
    let attempts = 0;
    while (trees.length < 70 && attempts < 4000) {
        attempts++;
        const angle = rng.range(0, Math.PI * 2);
        const radius = rng.range(20, 44);
        const x = Math.round(Math.cos(angle) * radius);
        const z = Math.round(Math.sin(angle) * radius);
        tryTree(x, z, rng.chance(0.08), 5.5);
    }

    // flowers and grass: denser near the path and in noisy patches
    for (let z = grid.minZ + 1; z < grid.maxZ - 1; z++) {
        for (let x = grid.minX + 1; x < grid.maxX - 1; x++) {
            const y = grid.surfaceY(x, z);
            if (grid.get(x, y, z) !== B.Grass || inHouseArea(x, z, 1)) {
                continue;
            }
            const near = Math.max(0, 1 - distanceToPath(x, z) / 9);
            const patch = fbm2(x * 0.11, z * 0.11, WORLD.seed + 99, 2);
            const density = 0.1 + near * 0.45 + (patch > 0.58 ? 0.3 : 0);
            if (!rng.chance(density)) {
                continue;
            }
            const flower = rng.chance(0.42 + near * 0.2);
            let id = flower ? pickFlower(rng) : B.GrassTuft;
            if (id === B.RoseBush && near < 0.4) {
                id = B.Tulip;
            }
            grid.set(x, y + 1, z, id);
        }
    }

    return { grid, lanterns };
};
