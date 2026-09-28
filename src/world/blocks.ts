import { TILE } from './atlas';

/**
 * Block ids stored in the voxel grid. Plain constants rather than an enum so the project keeps
 * to erasable TypeScript syntax.
 */
export const B = {
    Air: 0,
    Grass: 1,
    Dirt: 2,
    Stone: 3,
    Cobble: 4,
    MossyCobble: 5,
    Gravel: 6,
    OakLog: 7,
    OakPlanks: 8,
    BirchPlanks: 9,
    DarkPlanks: 10,
    OakLeaves: 11,
    BlossomLeaves: 12,
    Glass: 13,
    StoneBricks: 14,
    Poppy: 15,
    Tulip: 16,
    Dandelion: 17,
    Cornflower: 18,
    Daisy: 19,
    Allium: 20,
    RoseBush: 21,
    GrassTuft: 22,
    Fence: 23,
    Lantern: 24,
    HangingLantern: 25,
    Furnace: 26,
    CraftingTable: 27,
    Chest: 28,
    Carpet: 29,
    Sign: 30,
    Path: 31,
    CakeCream: 32,
    CakeRim: 33,
    CakeSponge: 34
} as const;

export type BlockId = number;

/**
 * How a block is meshed:
 *
 * - `opaque`: a full cube on the opaque material; hides neighbouring faces.
 * - `cutout`: a full cube on the alpha-tested material (leaves).
 * - `glass`: a full cube on the blended material.
 * - `cross`: two crossed quads on the alpha-tested material (flowers, grass).
 * - `box`: a sub-cube prop with explicit extents in sixteenths.
 */
export type BlockKind = 'opaque' | 'cutout' | 'glass' | 'cross' | 'box';

export type FaceTiles = {
    top: number;
    bottom: number;
    /** +Z */
    south: number;
    /** -Z */
    north: number;
    /** +X */
    east: number;
    /** -X */
    west: number;
};

export type BlockDef = {
    name: string;
    kind: BlockKind;
    /** Contributes to the walkable collider. */
    solid: boolean;
    /** A full opaque cube: neighbouring faces against it are skipped. */
    occludes: boolean;
    tiles: FaceTiles;
    /** Emissive atlas material (lanterns, furnace). */
    glow?: boolean;
    /** Box extents in sixteenths: [minX, minY, minZ, maxX, maxY, maxZ]. */
    box?: [number, number, number, number, number, number];
    /** Sway weight for the top vertices of a cross block, 0..1. */
    sway?: number;
    /** Random brightness variation amplitude per block. */
    variation?: number;
};

const cube = (name: string, t: number, extra: Partial<BlockDef> = {}): BlockDef => ({
    name,
    kind: 'opaque',
    solid: true,
    occludes: true,
    tiles: { top: t, bottom: t, south: t, north: t, east: t, west: t },
    ...extra
});

const cubeTBS = (name: string, top: number, bottom: number, side: number, extra: Partial<BlockDef> = {}): BlockDef => ({
    name,
    kind: 'opaque',
    solid: true,
    occludes: true,
    tiles: { top, bottom, south: side, north: side, east: side, west: side },
    ...extra
});

const cross = (name: string, t: number, sway: number): BlockDef => ({
    name,
    kind: 'cross',
    solid: false,
    occludes: false,
    tiles: { top: t, bottom: t, south: t, north: t, east: t, west: t },
    sway
});

const air: BlockDef = {
    name: 'air',
    kind: 'opaque',
    solid: false,
    occludes: false,
    tiles: { top: 0, bottom: 0, south: 0, north: 0, east: 0, west: 0 }
};

export const BLOCKS: BlockDef[] = [];
BLOCKS[B.Air] = air;
BLOCKS[B.Grass] = cubeTBS('grass', TILE.grassTop, TILE.dirt, TILE.grassSide, { variation: 0.08 });
BLOCKS[B.Dirt] = cube('dirt', TILE.dirt, { variation: 0.06 });
BLOCKS[B.Stone] = cube('stone', TILE.stone, { variation: 0.05 });
BLOCKS[B.Cobble] = cube('cobblestone', TILE.cobble, { variation: 0.06 });
BLOCKS[B.MossyCobble] = cube('mossy cobblestone', TILE.mossyCobble, { variation: 0.06 });
BLOCKS[B.Gravel] = cube('gravel', TILE.gravel, { variation: 0.06 });
BLOCKS[B.Path] = cube('path', TILE.cobble, { variation: 0.06 });
BLOCKS[B.OakLog] = cubeTBS('oak log', TILE.oakLogTop, TILE.oakLogTop, TILE.oakLogSide);
BLOCKS[B.OakPlanks] = cube('oak planks', TILE.oakPlanks);
BLOCKS[B.BirchPlanks] = cube('birch planks', TILE.birchPlanks);
BLOCKS[B.DarkPlanks] = cube('dark planks', TILE.darkPlanks);
BLOCKS[B.StoneBricks] = cube('stone bricks', TILE.stoneBricks);
BLOCKS[B.OakLeaves] = cube('oak leaves', TILE.oakLeaves, {
    kind: 'cutout',
    solid: false,
    occludes: false,
    variation: 0.1,
    sway: 0.25
});
BLOCKS[B.BlossomLeaves] = cube('blossom leaves', TILE.blossomLeaves, {
    kind: 'cutout',
    solid: false,
    occludes: false,
    variation: 0.08,
    sway: 0.25
});
BLOCKS[B.Glass] = cube('glass', TILE.glass, { kind: 'glass', occludes: false });
BLOCKS[B.Poppy] = cross('poppy', TILE.poppy, 1);
BLOCKS[B.Tulip] = cross('pink tulip', TILE.tulip, 1);
BLOCKS[B.Dandelion] = cross('dandelion', TILE.dandelion, 0.8);
BLOCKS[B.Cornflower] = cross('cornflower', TILE.cornflower, 1);
BLOCKS[B.Daisy] = cross('oxeye daisy', TILE.daisy, 0.9);
BLOCKS[B.Allium] = cross('allium', TILE.allium, 1);
BLOCKS[B.RoseBush] = cross('rose bush', TILE.roseBush, 0.5);
BLOCKS[B.GrassTuft] = cross('grass', TILE.grassTuft, 1);
BLOCKS[B.Fence] = {
    name: 'fence post',
    kind: 'box',
    solid: true,
    occludes: false,
    tiles: {
        top: TILE.oakLogTop,
        bottom: TILE.oakLogTop,
        south: TILE.oakPlanks,
        north: TILE.oakPlanks,
        east: TILE.oakPlanks,
        west: TILE.oakPlanks
    },
    box: [6, 0, 6, 10, 16, 10]
};
BLOCKS[B.Lantern] = {
    name: 'lantern',
    kind: 'box',
    solid: false,
    occludes: false,
    glow: true,
    tiles: {
        top: TILE.lanternTop,
        bottom: TILE.lanternTop,
        south: TILE.lanternSide,
        north: TILE.lanternSide,
        east: TILE.lanternSide,
        west: TILE.lanternSide
    },
    box: [5, 0, 5, 11, 8, 11]
};
BLOCKS[B.HangingLantern] = {
    name: 'hanging lantern',
    kind: 'box',
    solid: false,
    occludes: false,
    glow: true,
    tiles: {
        top: TILE.lanternTop,
        bottom: TILE.lanternTop,
        south: TILE.lanternSide,
        north: TILE.lanternSide,
        east: TILE.lanternSide,
        west: TILE.lanternSide
    },
    box: [5, 6, 5, 11, 14, 11]
};
BLOCKS[B.Furnace] = {
    name: 'furnace',
    kind: 'opaque',
    solid: true,
    occludes: true,
    glow: true,
    tiles: {
        top: TILE.furnaceTop,
        bottom: TILE.furnaceTop,
        south: TILE.furnaceFront,
        north: TILE.furnaceSide,
        east: TILE.furnaceSide,
        west: TILE.furnaceSide
    }
};
BLOCKS[B.CraftingTable] = {
    name: 'crafting table',
    kind: 'opaque',
    solid: true,
    occludes: true,
    tiles: {
        top: TILE.craftingTop,
        bottom: TILE.oakPlanks,
        south: TILE.craftingSide,
        north: TILE.craftingSide,
        east: TILE.craftingSide,
        west: TILE.craftingSide
    }
};
BLOCKS[B.Chest] = {
    name: 'chest',
    kind: 'box',
    solid: true,
    occludes: false,
    tiles: {
        top: TILE.chestTop,
        bottom: TILE.chestTop,
        south: TILE.chestFront,
        north: TILE.chestSide,
        east: TILE.chestSide,
        west: TILE.chestSide
    },
    box: [1, 0, 1, 15, 14, 15]
};
BLOCKS[B.Carpet] = {
    name: 'pink carpet',
    kind: 'box',
    solid: false,
    occludes: false,
    tiles: {
        top: TILE.carpet,
        bottom: TILE.carpet,
        south: TILE.carpet,
        north: TILE.carpet,
        east: TILE.carpet,
        west: TILE.carpet
    },
    box: [0, 0, 0, 16, 1, 16]
};
BLOCKS[B.Sign] = cube('sign letter', TILE.white, { solid: false });
// cake voxels live only in the small grid of scene/birthday-cake.ts, never in the world grid
BLOCKS[B.CakeCream] = cubeTBS('cake frosting', TILE.cakeTop, TILE.cakeSponge, TILE.cakeSide, { solid: false });
BLOCKS[B.CakeRim] = cubeTBS('cake piped rim', TILE.cakeRim, TILE.cakeSponge, TILE.cakeSideRim, { solid: false });
BLOCKS[B.CakeSponge] = cube('cake sponge', TILE.cakeSponge, { solid: false });

export const blockDef = (id: BlockId): BlockDef => BLOCKS[id] ?? air;
