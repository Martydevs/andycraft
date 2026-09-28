import type { AppBase } from 'playcanvas';
import { Entity, Vec3 } from 'playcanvas';

import { B } from '../world/blocks';
import type { MeshMaterials } from '../world/mesher';
import { meshGrid } from '../world/mesher';
import { VoxelGrid } from '../world/voxel-grid';

/** Voxels across the cake; each voxel is `1 / SCALE_DIV` of a block. */
const SIZE = 7;
const LAYERS = 4;
const SCALE_DIV = 8;
/** Footprint radius in voxels: the corners are trimmed so the cake reads as round. */
const RADIUS = 3.5;
/** The missing slice, as a wedge of angles (degrees, from +X towards +Z) around the centre. */
const SLICE = { from: 10, to: 80 };

/** Cake height in world units. */
export const CAKE_HEIGHT = LAYERS / SCALE_DIV;

const inFootprint = (x: number, z: number) => {
    const dx = x + 0.5 - SIZE / 2;
    const dz = z + 0.5 - SIZE / 2;
    return dx * dx + dz * dz <= RADIUS * RADIUS;
};

const inSlice = (x: number, z: number) => {
    const dx = x + 0.5 - SIZE / 2;
    const dz = z + 0.5 - SIZE / 2;
    if (Math.abs(dx) < 0.51 && Math.abs(dz) < 0.51) {
        // the tip of the wedge is the centre voxel
        return true;
    }
    const angle = (Math.atan2(dz, dx) * 180) / Math.PI;
    return angle >= SLICE.from && angle <= SLICE.to;
};

/**
 * A small cream cake with one slice already cut out, meshed from a tiny voxel grid with the
 * world's own atlas materials: a buttercream shell with a piped rim over a golden layered
 * sponge that shows on the cut faces. One draw call plus a static box so she cannot walk
 * through it.
 *
 * @param app - The application.
 * @param materials - The shared block materials.
 * @param base - World position of the bottom centre of the cake.
 * @param yaw - Turn in degrees, to face the cut slice towards the viewer.
 * @returns The cake entity.
 */
export const createBirthdayCake = (app: AppBase, materials: MeshMaterials, base: Vec3, yaw = 0): Entity => {
    const grid = new VoxelGrid(SIZE, LAYERS, SIZE, 0, 0);
    const present = (x: number, z: number) => inFootprint(x, z) && !inSlice(x, z);
    const shell = (x: number, z: number) =>
        !inFootprint(x + 1, z) || !inFootprint(x - 1, z) || !inFootprint(x, z + 1) || !inFootprint(x, z - 1);

    for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
            if (!present(x, z)) {
                continue;
            }
            const outer = shell(x, z);
            for (let y = 0; y < LAYERS; y++) {
                const top = y === LAYERS - 1;
                grid.set(x, y, z, top ? (outer ? B.CakeRim : B.CakeCream) : outer ? B.CakeCream : B.CakeSponge);
            }
        }
    }

    const scale = 1 / SCALE_DIV;
    const height = LAYERS * scale;
    const half = (SIZE * scale) / 2;

    const cake = new Entity('birthday-cake');
    cake.setPosition(base.x, base.y + height / 2, base.z);
    cake.setEulerAngles(0, yaw, 0);
    cake.addComponent('collision', { type: 'box', halfExtents: new Vec3(half, height / 2, half) });
    cake.addComponent('rigidbody', { type: 'static', friction: 0.8, restitution: 0 });

    const { root } = meshGrid(grid, app.graphicsDevice, materials, { castShadows: false });
    root.name = 'birthday-cake-mesh';
    root.setLocalScale(scale, scale, scale);
    root.setLocalPosition(-half, -height / 2, -half);
    cake.addChild(root);

    app.root.addChild(cake);
    return cake;
};
