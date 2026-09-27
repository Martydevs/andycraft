import { B } from './blocks';
import type { BlockId } from './blocks';

/**
 * A dense block volume. World coordinates map to grid coordinates by subtracting the origin, so
 * the meadow can be centred on the world origin.
 */
export class VoxelGrid {
    readonly sizeX: number;

    readonly sizeY: number;

    readonly sizeZ: number;

    readonly originX: number;

    readonly originZ: number;

    /** Block ids. */
    readonly data: Uint8Array;

    /** Per-block orientation: quarter turns around +Y (0 = front faces +Z). */
    readonly meta: Uint8Array;

    constructor(sizeX: number, sizeY: number, sizeZ: number, originX: number, originZ: number) {
        this.sizeX = sizeX;
        this.sizeY = sizeY;
        this.sizeZ = sizeZ;
        this.originX = originX;
        this.originZ = originZ;
        this.data = new Uint8Array(sizeX * sizeY * sizeZ);
        this.meta = new Uint8Array(sizeX * sizeY * sizeZ);
    }

    get minX() {
        return this.originX;
    }

    get maxX() {
        return this.originX + this.sizeX;
    }

    get minZ() {
        return this.originZ;
    }

    get maxZ() {
        return this.originZ + this.sizeZ;
    }

    inBounds(x: number, y: number, z: number) {
        const gx = x - this.originX;
        const gz = z - this.originZ;
        return gx >= 0 && gx < this.sizeX && y >= 0 && y < this.sizeY && gz >= 0 && gz < this.sizeZ;
    }

    index(x: number, y: number, z: number) {
        return ((y * this.sizeZ + (z - this.originZ)) * this.sizeX + (x - this.originX)) | 0;
    }

    get(x: number, y: number, z: number): BlockId {
        if (!this.inBounds(x, y, z)) {
            return B.Air;
        }
        return this.data[this.index(x, y, z)];
    }

    getMeta(x: number, y: number, z: number) {
        if (!this.inBounds(x, y, z)) {
            return 0;
        }
        return this.meta[this.index(x, y, z)];
    }

    set(x: number, y: number, z: number, id: BlockId, rotation = 0) {
        if (!this.inBounds(x, y, z)) {
            return;
        }
        const i = this.index(x, y, z);
        this.data[i] = id;
        this.meta[i] = rotation;
    }

    /** Sets a block only when the cell is currently empty. */
    setIfAir(x: number, y: number, z: number, id: BlockId, rotation = 0) {
        if (this.get(x, y, z) === B.Air) {
            this.set(x, y, z, id, rotation);
        }
    }

    /** Fills an inclusive box. */
    fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: BlockId) {
        for (let y = y0; y <= y1; y++) {
            for (let z = z0; z <= z1; z++) {
                for (let x = x0; x <= x1; x++) {
                    this.set(x, y, z, id);
                }
            }
        }
    }

    /** The y of the highest non-air block in a column, or -1. */
    surfaceY(x: number, z: number) {
        for (let y = this.sizeY - 1; y >= 0; y--) {
            if (this.get(x, y, z) !== B.Air) {
                return y;
            }
        }
        return -1;
    }
}
