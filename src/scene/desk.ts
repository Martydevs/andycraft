import type { AppBase } from 'playcanvas';
import { Entity, Vec3 } from 'playcanvas';

import { B } from '../world/blocks';
import type { MeshMaterials } from '../world/mesher';
import { meshGrid } from '../world/mesher';
import { VoxelGrid } from '../world/voxel-grid';

/** Voxels per block; the desk is meshed at this fraction of a block. */
const DIV = 8;
/** Desk size in voxels: three blocks wide, two deep, just under one block tall. */
const SIZE_X = 3 * DIV;
const SIZE_Z = 2 * DIV;
const HEIGHT = 7;
/** Legs are 2 × 2 voxels, set one voxel in from the edge. */
const LEG = 2;
const INSET = 1;

export type Desk = {
    entity: Entity;
    /** Centre of the top surface, in world units: where things go on the desk. */
    top: Vec3;
};

/**
 * A medium dark-wood desk: a thick top with a lip over four square legs, meshed from a small
 * voxel grid with the world's plank tile at world texel density (`tileSpan`). One draw call and
 * one static box so she walks around it.
 *
 * @param app - The application.
 * @param materials - The shared block materials.
 * @param base - World position of the bottom centre of the desk.
 * @returns The desk handle.
 */
export const createDesk = (app: AppBase, materials: MeshMaterials, base: Vec3): Desk => {
    const grid = new VoxelGrid(SIZE_X, HEIGHT, SIZE_Z, 0, 0);
    const isLeg = (x: number, z: number) => {
        const nearX = x < INSET + LEG || x >= SIZE_X - INSET - LEG;
        const nearZ = z < INSET + LEG || z >= SIZE_Z - INSET - LEG;
        return x >= INSET && x < SIZE_X - INSET && z >= INSET && z < SIZE_Z - INSET && nearX && nearZ;
    };
    for (let z = 0; z < SIZE_Z; z++) {
        for (let x = 0; x < SIZE_X; x++) {
            const inset = x >= INSET && x < SIZE_X - INSET && z >= INSET && z < SIZE_Z - INSET;
            for (let y = 0; y < HEIGHT; y++) {
                // the top two layers span the whole footprint, the lip below is set in, the legs
                // carry the rest
                const solid = y >= HEIGHT - 2 || (y === HEIGHT - 3 && inset) || isLeg(x, z);
                if (solid) {
                    grid.set(x, y, z, B.DarkPlanks);
                }
            }
        }
    }

    const scale = 1 / DIV;
    const width = SIZE_X * scale;
    const depth = SIZE_Z * scale;
    const height = HEIGHT * scale;

    const desk = new Entity('desk');
    desk.setPosition(base.x, base.y + height / 2, base.z);
    desk.addComponent('collision', { type: 'box', halfExtents: new Vec3(width / 2, height / 2, depth / 2) });
    desk.addComponent('rigidbody', { type: 'static', friction: 0.8, restitution: 0 });

    const { root } = meshGrid(grid, app.graphicsDevice, materials, { castShadows: false, tileSpan: DIV });
    root.name = 'desk-mesh';
    root.setLocalScale(scale, scale, scale);
    root.setLocalPosition(-width / 2, -height / 2, -depth / 2);
    desk.addChild(root);
    app.root.addChild(desk);

    return { entity: desk, top: new Vec3(base.x, base.y + height, base.z) };
};
