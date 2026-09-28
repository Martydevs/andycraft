import type { GraphicsDevice, StandardMaterial } from 'playcanvas';
import { Entity, Mesh, MeshInstance, Vec3 } from 'playcanvas';

import { ATLAS_TILES } from './atlas';
import { blockDef } from './blocks';
import type { BlockDef, FaceTiles } from './blocks';
import { hash2 } from './rng';
import type { VoxelGrid } from './voxel-grid';

export const CHUNK = 16;

/** Bounds padding for the flower sway displacement (see `sway.ts`). */
const SWAY_PAD = 0.15;

type Bucket = 'opaque' | 'cutout' | 'glass' | 'glow';

type Face = {
    /** Face normal. */
    n: [number, number, number];
    /** Unit-cube corners: bottom-left, bottom-right, top-right, top-left as seen from outside. */
    c: [number, number, number][];
    key: keyof FaceTiles;
    /** Directional shade so blocks read even under flat sky light. */
    shade: number;
};

const FACES: Face[] = [
    {
        n: [0, 1, 0],
        c: [
            [0, 1, 1],
            [1, 1, 1],
            [1, 1, 0],
            [0, 1, 0]
        ],
        key: 'top',
        shade: 1
    },
    {
        n: [0, -1, 0],
        c: [
            [1, 0, 1],
            [0, 0, 1],
            [0, 0, 0],
            [1, 0, 0]
        ],
        key: 'bottom',
        shade: 0.62
    },
    {
        n: [0, 0, 1],
        c: [
            [0, 0, 1],
            [1, 0, 1],
            [1, 1, 1],
            [0, 1, 1]
        ],
        key: 'south',
        shade: 0.9
    },
    {
        n: [0, 0, -1],
        c: [
            [1, 0, 0],
            [0, 0, 0],
            [0, 1, 0],
            [1, 1, 0]
        ],
        key: 'north',
        shade: 0.9
    },
    {
        n: [1, 0, 0],
        c: [
            [1, 0, 1],
            [1, 0, 0],
            [1, 1, 0],
            [1, 1, 1]
        ],
        key: 'east',
        shade: 0.82
    },
    {
        n: [-1, 0, 0],
        c: [
            [0, 0, 0],
            [0, 0, 1],
            [0, 1, 1],
            [0, 1, 0]
        ],
        key: 'west',
        shade: 0.82
    }
];

/** The two crossed quads of a flower, seen from their front sides. */
const CROSS_QUADS: [number, number, number][][] = [
    [
        [0, 0, 0],
        [1, 0, 1],
        [1, 1, 1],
        [0, 1, 0]
    ],
    [
        [1, 0, 0],
        [0, 0, 1],
        [0, 1, 1],
        [1, 1, 0]
    ]
];

/** UV corner order matching the face corner order: BL, BR, TR, TL. v = 0 is the top row. */
const UV_CORNERS = [
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0]
];

const spanUvs: number[][] = [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0]
];

/**
 * Tile-space uvs of one full-cube face when `span` voxels share a tile: the face's u axis runs
 * from its first corner to its second and v runs down from its fourth to its first, so the
 * projection of each corner picks the cell and the pattern continues across neighbouring voxels.
 */
const faceSpanUvs = (face: Face, x: number, y: number, z: number, span: number) => {
    const c = face.c;
    const ux = c[1][0] - c[0][0];
    const uy = c[1][1] - c[0][1];
    const uz = c[1][2] - c[0][2];
    const vx = c[0][0] - c[3][0];
    const vy = c[0][1] - c[3][1];
    const vz = c[0][2] - c[3][2];
    let uMin = Infinity;
    let vMin = Infinity;
    for (let i = 0; i < 4; i++) {
        const px = x + c[i][0];
        const py = y + c[i][1];
        const pz = z + c[i][2];
        spanUvs[i][0] = px * ux + py * uy + pz * uz;
        spanUvs[i][1] = px * vx + py * vy + pz * vz;
        uMin = Math.min(uMin, spanUvs[i][0]);
        vMin = Math.min(vMin, spanUvs[i][1]);
    }
    const cellU = ((uMin % span) + span) % span;
    const cellV = ((vMin % span) + span) % span;
    for (let i = 0; i < 4; i++) {
        spanUvs[i][0] = (cellU + spanUvs[i][0] - uMin) / span;
        spanUvs[i][1] = (cellV + spanUvs[i][1] - vMin) / span;
    }
    return spanUvs;
};

const AO_LEVELS = [0.5, 0.68, 0.84, 1];

/** Rotates a face key by quarter turns around +Y so oriented props face the room. */
const ROTATED: Record<number, Record<keyof FaceTiles, keyof FaceTiles>> = {
    0: { top: 'top', bottom: 'bottom', south: 'south', north: 'north', east: 'east', west: 'west' },
    1: { top: 'top', bottom: 'bottom', south: 'west', north: 'east', east: 'south', west: 'north' },
    2: { top: 'top', bottom: 'bottom', south: 'north', north: 'south', east: 'west', west: 'east' },
    3: { top: 'top', bottom: 'bottom', south: 'east', north: 'west', east: 'north', west: 'south' }
};

class Builder {
    positions: number[] = [];

    normals: number[] = [];

    uvs: number[] = [];

    colors: number[] = [];

    indices: number[] = [];

    get vertexCount() {
        return this.positions.length / 3;
    }

    quad(
        corners: number[][],
        normal: [number, number, number],
        tile: number,
        brightness: number[],
        tint: [number, number, number],
        alpha: number[],
        flip: boolean,
        uvs: number[][] = UV_CORNERS
    ) {
        const base = this.vertexCount;
        const tu = (tile % ATLAS_TILES) / ATLAS_TILES;
        const tv = Math.floor(tile / ATLAS_TILES) / ATLAS_TILES;
        const step = 1 / ATLAS_TILES;
        // inset the uvs by a hair so nearest filtering never bleeds into the neighbouring tile
        const inset = 0.002 / ATLAS_TILES;
        for (let i = 0; i < 4; i++) {
            const p = corners[i];
            this.positions.push(p[0], p[1], p[2]);
            this.normals.push(normal[0], normal[1], normal[2]);
            const u = uvs[i][0];
            const v = uvs[i][1];
            this.uvs.push(tu + inset + u * (step - inset * 2), tv + inset + v * (step - inset * 2));
            const k = brightness[i];
            this.colors.push(
                Math.round(Math.min(255, tint[0] * k * 255)),
                Math.round(Math.min(255, tint[1] * k * 255)),
                Math.round(Math.min(255, tint[2] * k * 255)),
                Math.round(alpha[i] * 255)
            );
        }
        if (flip) {
            this.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
        } else {
            this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
    }

    toMesh(device: GraphicsDevice) {
        const mesh = new Mesh(device);
        mesh.setPositions(this.positions);
        mesh.setNormals(this.normals);
        mesh.setUvs(0, this.uvs);
        mesh.setColors32(this.colors);
        mesh.setIndices(this.indices);
        mesh.update();
        return mesh;
    }
}

export type MeshMaterials = Record<Bucket, StandardMaterial>;

type MeshOptions = {
    castShadows?: boolean;
    /**
     * Voxels per atlas tile along each axis (default 1: one tile per face). Small props meshed
     * at a fraction of a block set this to the inverse scale so their texels stay world-sized.
     */
    tileSpan?: number;
};

/**
 * Meshes one chunk: only faces exposed to a non-occluding neighbour are emitted, with per-vertex
 * ambient occlusion, directional shade, per-block brightness variation and the sway weight in the
 * vertex alpha.
 */
const meshChunk = (
    grid: VoxelGrid,
    cx: number,
    cy: number,
    cz: number,
    device: GraphicsDevice,
    materials: MeshMaterials,
    tileSpan: number
) => {
    const builders: Record<Bucket, Builder> = {
        opaque: new Builder(),
        cutout: new Builder(),
        glass: new Builder(),
        glow: new Builder()
    };

    const occludes = (x: number, y: number, z: number) => blockDef(grid.get(x, y, z)).occludes;

    const bucketFor = (def: BlockDef): Bucket => {
        if (def.glow) {
            return 'glow';
        }
        if (def.kind === 'cross' || def.kind === 'cutout') {
            return 'cutout';
        }
        if (def.kind === 'glass') {
            return 'glass';
        }
        return 'opaque';
    };

    const x0 = grid.originX + cx * CHUNK;
    const y0 = cy * CHUNK;
    const z0 = grid.originZ + cz * CHUNK;
    const x1 = Math.min(x0 + CHUNK, grid.maxX);
    const y1 = Math.min(y0 + CHUNK, grid.sizeY);
    const z1 = Math.min(z0 + CHUNK, grid.maxZ);

    const brightness = [1, 1, 1, 1];
    const alpha = [0, 0, 0, 0];
    const tint: [number, number, number] = [1, 1, 1];
    const corners: number[][] = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0]
    ];

    for (let y = y0; y < y1; y++) {
        for (let z = z0; z < z1; z++) {
            for (let x = x0; x < x1; x++) {
                const id = grid.get(x, y, z);
                if (id === 0) {
                    continue;
                }
                const def = blockDef(id);
                const builder = builders[bucketFor(def)];
                const variation = def.variation ?? 0;
                const k = 1 + (hash2(x + z * 131, y + z * 7, id) - 0.5) * 2 * variation;
                tint[0] = k;
                tint[1] = k;
                tint[2] = k;
                const sway = def.sway ?? 0;

                if (def.kind === 'cross') {
                    // jitter flowers inside their cell so rows never look planted
                    const jx = (hash2(x, z, 77) - 0.5) * 0.3;
                    const jz = (hash2(z, x, 78) - 0.5) * 0.3;
                    const mirror = hash2(x, z, 79) > 0.5;
                    const light = AO_LEVELS[occludes(x, y + 1, z) ? 1 : 3];
                    for (const quad of CROSS_QUADS) {
                        for (let i = 0; i < 4; i++) {
                            const c = quad[i];
                            corners[i][0] = x + (mirror ? 1 - c[0] : c[0]) + jx;
                            corners[i][1] = y + c[1];
                            corners[i][2] = z + c[2] + jz;
                            brightness[i] = light * (c[1] > 0.5 ? 1 : 0.8);
                            alpha[i] = c[1] > 0.5 ? sway : 0;
                        }
                        builder.quad(corners, [0, 1, 0], def.tiles.top, brightness, tint, alpha, false);
                    }
                    continue;
                }

                const box = def.box ?? [0, 0, 0, 16, 16, 16];
                const rotation = ROTATED[grid.getMeta(x, y, z)] ?? ROTATED[0];
                const full = !def.box;

                for (const face of FACES) {
                    const nx = x + face.n[0];
                    const ny = y + face.n[1];
                    const nz = z + face.n[2];
                    const neighbour = grid.get(nx, ny, nz);
                    const flush =
                        full ||
                        (face.n[0] === 1 && box[3] === 16) ||
                        (face.n[0] === -1 && box[0] === 0) ||
                        (face.n[1] === 1 && box[4] === 16) ||
                        (face.n[1] === -1 && box[1] === 0) ||
                        (face.n[2] === 1 && box[5] === 16) ||
                        (face.n[2] === -1 && box[2] === 0);
                    if (flush) {
                        if (blockDef(neighbour).occludes) {
                            continue;
                        }
                        // adjacent glass/leaves of the same kind hide their shared face
                        if (neighbour === id && (def.kind === 'glass' || def.kind === 'cutout')) {
                            continue;
                        }
                    }

                    const tile = def.tiles[rotation[face.key]];
                    for (let i = 0; i < 4; i++) {
                        const c = face.c[i];
                        corners[i][0] = x + (box[0] + c[0] * (box[3] - box[0])) / 16;
                        corners[i][1] = y + (box[1] + c[1] * (box[4] - box[1])) / 16;
                        corners[i][2] = z + (box[2] + c[2] * (box[5] - box[2])) / 16;

                        // ambient occlusion from the three cells touching this corner
                        let ao = 3;
                        if (full) {
                            const ax = face.n[0] !== 0 ? 0 : c[0] ? 1 : -1;
                            const ay = face.n[1] !== 0 ? 0 : c[1] ? 1 : -1;
                            const az = face.n[2] !== 0 ? 0 : c[2] ? 1 : -1;
                            // the two edge neighbours and the diagonal one, all on the face's side
                            let s1: boolean;
                            let s2: boolean;
                            if (face.n[0] !== 0) {
                                s1 = occludes(nx, ny + ay, nz);
                                s2 = occludes(nx, ny, nz + az);
                            } else if (face.n[1] !== 0) {
                                s1 = occludes(nx + ax, ny, nz);
                                s2 = occludes(nx, ny, nz + az);
                            } else {
                                s1 = occludes(nx + ax, ny, nz);
                                s2 = occludes(nx, ny + ay, nz);
                            }
                            const corner = occludes(nx + ax, ny + ay, nz + az);
                            ao = s1 && s2 ? 0 : 3 - ((s1 ? 1 : 0) + (s2 ? 1 : 0) + (corner ? 1 : 0));
                        } else if (face.n[1] === -1 && occludes(x, y - 1, z)) {
                            ao = 1;
                        }
                        brightness[i] = AO_LEVELS[ao] * face.shade;
                        alpha[i] = sway;
                    }
                    const flip = brightness[0] + brightness[2] < brightness[1] + brightness[3];
                    const uvs = full && tileSpan > 1 ? faceSpanUvs(face, x, y, z, tileSpan) : UV_CORNERS;
                    builder.quad(corners, face.n, tile, brightness, tint, alpha, flip, uvs);
                }
            }
        }
    }

    const instances: MeshInstance[] = [];
    for (const bucket of Object.keys(builders) as Bucket[]) {
        const builder = builders[bucket];
        if (builder.vertexCount === 0) {
            continue;
        }
        const mesh = builder.toMesh(device);
        if (bucket === 'cutout') {
            // the sway shader moves vertices; CPU bounds never see that
            mesh.aabb.halfExtents.add(new Vec3(SWAY_PAD, SWAY_PAD, SWAY_PAD));
        }
        instances.push(new MeshInstance(mesh, materials[bucket]));
    }
    return instances;
};

/**
 * Meshes the whole grid chunk by chunk into one entity per non-empty chunk. Returns the root
 * entity holding them; it is not yet added to the scene.
 */
export const meshGrid = (
    grid: VoxelGrid,
    device: GraphicsDevice,
    materials: MeshMaterials,
    options: MeshOptions = {}
) => {
    const root = new Entity('voxel-world');
    const chunksX = Math.ceil(grid.sizeX / CHUNK);
    const chunksY = Math.ceil(grid.sizeY / CHUNK);
    const chunksZ = Math.ceil(grid.sizeZ / CHUNK);
    let drawCalls = 0;
    for (let cy = 0; cy < chunksY; cy++) {
        for (let cz = 0; cz < chunksZ; cz++) {
            for (let cx = 0; cx < chunksX; cx++) {
                const instances = meshChunk(grid, cx, cy, cz, device, materials, options.tileSpan ?? 1);
                if (instances.length === 0) {
                    continue;
                }
                const chunk = new Entity(`chunk-${cx}-${cy}-${cz}`);
                chunk.addComponent('render', {
                    meshInstances: instances,
                    castShadows: options.castShadows ?? true,
                    receiveShadows: true
                });
                root.addChild(chunk);
                drawCalls += instances.length;
            }
        }
    }
    return { root, drawCalls };
};
