import { Entity, Vec3 } from 'playcanvas';

import { blockDef } from './blocks';
import type { VoxelGrid } from './voxel-grid';

export type Box = { x: number; y: number; z: number; sx: number; sy: number; sz: number };

/**
 * Greedy-merges every solid block into as few axis-aligned boxes as possible: rows along X first,
 * then slabs along Z, then stacks along Y.
 */
export const mergeSolidBoxes = (grid: VoxelGrid): Box[] => {
    const { sizeX, sizeY, sizeZ } = grid;
    const solid = new Uint8Array(sizeX * sizeY * sizeZ);
    for (let i = 0; i < solid.length; i++) {
        solid[i] = blockDef(grid.data[i]).solid ? 1 : 0;
    }
    const at = (x: number, y: number, z: number) => solid[(y * sizeZ + z) * sizeX + x];
    const boxes: Box[] = [];

    for (let y = 0; y < sizeY; y++) {
        for (let z = 0; z < sizeZ; z++) {
            for (let x = 0; x < sizeX; x++) {
                if (!at(x, y, z)) {
                    continue;
                }
                let sx = 1;
                while (x + sx < sizeX && at(x + sx, y, z)) {
                    sx++;
                }
                let sz = 1;
                outerZ: while (z + sz < sizeZ) {
                    for (let i = 0; i < sx; i++) {
                        if (!at(x + i, y, z + sz)) {
                            break outerZ;
                        }
                    }
                    sz++;
                }
                let sy = 1;
                outerY: while (y + sy < sizeY) {
                    for (let k = 0; k < sz; k++) {
                        for (let i = 0; i < sx; i++) {
                            if (!at(x + i, y + sy, z + k)) {
                                break outerY;
                            }
                        }
                    }
                    sy++;
                }
                for (let j = 0; j < sy; j++) {
                    for (let k = 0; k < sz; k++) {
                        for (let i = 0; i < sx; i++) {
                            solid[((y + j) * sizeZ + z + k) * sizeX + x + i] = 0;
                        }
                    }
                }
                boxes.push({ x: x + grid.originX, y, z: z + grid.originZ, sx, sy, sz });
            }
        }
    }
    return boxes;
};

/**
 * Builds one static rigid body whose compound shape holds every merged box, plus four invisible
 * walls at the world edge. Flowers, glass and lanterns have no collider.
 */
export const buildColliders = (grid: VoxelGrid) => {
    const boxes = mergeSolidBoxes(grid);

    const root = new Entity('terrain-collider');
    root.addComponent('collision', { type: 'compound' });

    const addBox = (name: string, box: Box) => {
        const child = new Entity(name);
        child.setLocalPosition(box.x + box.sx / 2, box.y + box.sy / 2, box.z + box.sz / 2);
        child.addComponent('collision', {
            type: 'box',
            halfExtents: new Vec3(box.sx / 2, box.sy / 2, box.sz / 2)
        });
        root.addChild(child);
    };

    boxes.forEach((box, i) => addBox(`box-${i}`, box));

    // world edge: tall thin walls just inside the grid bounds
    const wallHeight = grid.sizeY + 8;
    const inset = 1;
    addBox('wall-north', {
        x: grid.minX,
        y: 0,
        z: grid.minZ + inset - 1,
        sx: grid.sizeX,
        sy: wallHeight,
        sz: 1
    });
    addBox('wall-south', { x: grid.minX, y: 0, z: grid.maxZ - inset, sx: grid.sizeX, sy: wallHeight, sz: 1 });
    addBox('wall-west', { x: grid.minX + inset - 1, y: 0, z: grid.minZ, sx: 1, sy: wallHeight, sz: grid.sizeZ });
    addBox('wall-east', { x: grid.maxX - inset, y: 0, z: grid.minZ, sx: 1, sy: wallHeight, sz: grid.sizeZ });

    root.addComponent('rigidbody', { type: 'static', friction: 0.7, restitution: 0 });
    return { root, boxCount: boxes.length };
};
