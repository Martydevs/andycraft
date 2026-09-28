import type { AppBase, GraphicsDevice } from 'playcanvas';
import {
    ADDRESS_CLAMP_TO_EDGE,
    CULLFACE_NONE,
    Entity,
    FILTER_NEAREST,
    Mesh,
    MeshInstance,
    PIXELFORMAT_SRGBA8,
    StandardMaterial,
    Texture
} from 'playcanvas';

import type { Face, PartName, PartRect } from './skin-painter';
import { faceRect, FACES, SKIN_SIZE, skinLayout } from './skin-painter';
import type { Skin } from './skins';

/** World units per skin pixel: 32 pixels tall makes a 1.8 unit person, the capsule's height. */
const PX = 1.8 / 32;
/** Keeps nearest-filtered samples off the texel edges. */
const UV_INSET = 0.02;

type Vec = [number, number, number];

/**
 * Appends one box to the buffers: pixel-sized, positioned relative to its pivot, facing -Z
 * (the engine's forward), each face mapped to its rectangle of the skin.
 */
const addBox = (
    out: { positions: number[]; normals: number[]; uvs: number[]; indices: number[] },
    part: PartRect,
    min: Vec,
    inflate: number
) => {
    const x0 = (min[0] - inflate) * PX;
    const y0 = (min[1] - inflate) * PX;
    const z0 = (min[2] - inflate) * PX;
    const x1 = (min[0] + part.w + inflate) * PX;
    const y1 = (min[1] + part.h + inflate) * PX;
    const z1 = (min[2] + part.d + inflate) * PX;

    // corners in bottom-left, bottom-right, top-right, top-left order as seen from outside;
    // the character's right is +X because it faces -Z
    const corners: Record<Face, Vec[]> = {
        front: [
            [x1, y0, z0],
            [x0, y0, z0],
            [x0, y1, z0],
            [x1, y1, z0]
        ],
        back: [
            [x0, y0, z1],
            [x1, y0, z1],
            [x1, y1, z1],
            [x0, y1, z1]
        ],
        right: [
            [x1, y0, z1],
            [x1, y0, z0],
            [x1, y1, z0],
            [x1, y1, z1]
        ],
        left: [
            [x0, y0, z0],
            [x0, y0, z1],
            [x0, y1, z1],
            [x0, y1, z0]
        ],
        top: [
            [x1, y1, z0],
            [x0, y1, z0],
            [x0, y1, z1],
            [x1, y1, z1]
        ],
        bottom: [
            [x1, y0, z1],
            [x0, y0, z1],
            [x0, y0, z0],
            [x1, y0, z0]
        ]
    };
    const normals: Record<Face, Vec> = {
        front: [0, 0, -1],
        back: [0, 0, 1],
        right: [1, 0, 0],
        left: [-1, 0, 0],
        top: [0, 1, 0],
        bottom: [0, -1, 0]
    };

    for (const face of FACES) {
        const [rx, ry, rw, rh] = faceRect(part, face);
        const u0 = (rx + UV_INSET) / SKIN_SIZE;
        const u1 = (rx + rw - UV_INSET) / SKIN_SIZE;
        const v0 = (ry + UV_INSET) / SKIN_SIZE;
        const v1 = (ry + rh - UV_INSET) / SKIN_SIZE;
        const base = out.positions.length / 3;
        for (const c of corners[face]) {
            out.positions.push(...c);
            out.normals.push(...normals[face]);
        }
        out.uvs.push(u0, v1, u1, v1, u1, v0, u0, v0);
        out.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
};

const boxMesh = (device: GraphicsDevice, part: PartRect, min: Vec, inflate: number) => {
    const buffers = {
        positions: [] as number[],
        normals: [] as number[],
        uvs: [] as number[],
        indices: [] as number[]
    };
    addBox(buffers, part, min, inflate);
    const mesh = new Mesh(device);
    mesh.setPositions(buffers.positions);
    mesh.setNormals(buffers.normals);
    mesh.setUvs(0, buffers.uvs);
    mesh.setIndices(buffers.indices);
    mesh.update();
    return mesh;
};

type PartSpec = {
    name: PartName;
    /** Pivot in skin pixels from the feet, character's right is +X. */
    pivot: Vec;
    /** Box minimum corner relative to the pivot, in pixels. */
    min: (armW: number) => Vec;
    outerInflate: number;
};

const PARTS: PartSpec[] = [
    { name: 'head', pivot: [0, 24, 0], min: () => [-4, 0, -4], outerInflate: 0.5 },
    { name: 'body', pivot: [0, 12, 0], min: () => [-4, 0, -2], outerInflate: 0.25 },
    { name: 'legR', pivot: [2, 12, 0], min: () => [-2, -12, -2], outerInflate: 0.25 },
    { name: 'legL', pivot: [-2, 12, 0], min: () => [-2, -12, -2], outerInflate: 0.25 },
    { name: 'armR', pivot: [4, 22, 0], min: () => [0, -10, -2], outerInflate: 0.25 },
    { name: 'armL', pivot: [-4, 22, 0], min: (w) => [-w, -10, -2], outerInflate: 0.25 }
];

export type Avatar = {
    /** Parent this under the player; its origin is at the feet. */
    root: Entity;
    readonly skin: Skin;
    setSkin(skin: Skin): void;
    /**
     * Animates the walk and the head.
     *
     * @param dt - Seconds since the last frame.
     * @param speed - Horizontal speed, units per second.
     * @param yaw - Body facing in degrees.
     * @param pitch - Head pitch in degrees.
     */
    update(dt: number, speed: number, yaw: number, pitch: number): void;
};

/**
 * A blocky character built from six boxes, each with an inner and a slightly larger outer
 * layer, animated with a simple walk swing. The skin is a 64 × 64 canvas; switching skins
 * swaps the texture, and switching arm width rebuilds the two arm meshes.
 *
 * @param app - The application.
 * @param skin - The starting skin.
 * @returns The avatar handle.
 */
export const createAvatar = (app: AppBase, skin: Skin): Avatar => {
    const device = app.graphicsDevice;
    const root = new Entity('avatar');

    let texture: Texture | null = null;
    const inner = new StandardMaterial();
    inner.name = 'avatar-inner';
    inner.useMetalness = false;
    inner.gloss = 0.2;
    const outer = new StandardMaterial();
    outer.name = 'avatar-outer';
    outer.useMetalness = false;
    outer.gloss = 0.2;
    outer.alphaTest = 0.5;
    outer.cull = CULLFACE_NONE;

    const joints = new Map<PartName, Entity>();
    for (const spec of PARTS) {
        const joint = new Entity(spec.name);
        joint.setLocalPosition(spec.pivot[0] * PX, spec.pivot[1] * PX, spec.pivot[2] * PX);
        root.addChild(joint);
        joints.set(spec.name, joint);
    }

    let current = skin;
    let builtSlim: boolean | null = null;

    const buildMeshes = (slim: boolean) => {
        const layout = skinLayout(slim);
        const armW = slim ? 3 : 4;
        for (const spec of PARTS) {
            const isArm = spec.name === 'armR' || spec.name === 'armL';
            if (builtSlim !== null && !isArm) {
                continue;
            }
            const joint = joints.get(spec.name)!;
            if (joint.render) {
                joint.removeComponent('render');
            }
            const min = spec.min(armW);
            joint.addComponent('render', {
                meshInstances: [
                    new MeshInstance(boxMesh(device, layout[spec.name].inner, min, 0), inner),
                    new MeshInstance(boxMesh(device, layout[spec.name].outer, min, spec.outerInflate), outer)
                ],
                castShadows: true,
                receiveShadows: true
            });
        }
        builtSlim = slim;
    };

    const applySkin = (next: Skin) => {
        current = next;
        if (builtSlim !== next.slim) {
            buildMeshes(next.slim);
        }
        const previous = texture;
        texture = new Texture(device, {
            name: `skin-${next.name}`,
            width: SKIN_SIZE,
            height: SKIN_SIZE,
            format: PIXELFORMAT_SRGBA8,
            mipmaps: false,
            minFilter: FILTER_NEAREST,
            magFilter: FILTER_NEAREST,
            addressU: ADDRESS_CLAMP_TO_EDGE,
            addressV: ADDRESS_CLAMP_TO_EDGE
        });
        texture.setSource(next.canvas);
        for (const material of [inner, outer]) {
            material.diffuseMap = texture;
            material.opacityMap = material === outer ? texture : null;
            material.update();
        }
        previous?.destroy();
    };
    applySkin(skin);

    let phase = 0;
    let swing = 0;
    let time = 0;

    return {
        root,
        get skin() {
            return current;
        },
        setSkin: applySkin,
        update(dt, speed, yaw, pitch) {
            time += dt;
            const walking = Math.min(1, speed / 3.5);
            swing += (walking - swing) * Math.min(1, dt * 8);
            phase += dt * (4 + speed * 1.6);
            const legAngle = Math.sin(phase) * 38 * swing;
            // a slow sway at rest so she never looks frozen
            const idle = Math.sin(time * 1.4) * 3 * (1 - swing);

            root.setLocalEulerAngles(0, yaw, 0);
            joints.get('head')!.setLocalEulerAngles(Math.max(-60, Math.min(60, pitch)), 0, 0);
            joints.get('legR')!.setLocalEulerAngles(legAngle, 0, 0);
            joints.get('legL')!.setLocalEulerAngles(-legAngle, 0, 0);
            joints.get('armR')!.setLocalEulerAngles(-legAngle * 0.8, 0, 3 + idle);
            joints.get('armL')!.setLocalEulerAngles(legAngle * 0.8, 0, -3 - idle);
        }
    };
};
