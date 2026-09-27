import type { AppBase } from 'playcanvas';
import { Color, Entity, Mesh, MeshInstance, StandardMaterial, Vec3 } from 'playcanvas';

import type { PointLightDef } from './house';
import { createRng } from './rng';

/**
 * Point lights with an optional candle-like flicker. Returns the per-frame updater.
 */
export const createPointLights = (app: AppBase, defs: PointLightDef[]) => {
    const root = new Entity('point-lights');
    app.root.addChild(root);
    const flickering: { light: Entity; base: number; amount: number; phase: number }[] = [];
    defs.forEach((def, i) => {
        const light = new Entity(`light-${i}`);
        light.addComponent('light', {
            type: 'omni',
            color: def.color,
            intensity: def.intensity,
            range: def.range,
            castShadows: false
        });
        light.setPosition(def.position);
        root.addChild(light);
        if (def.flicker > 0) {
            flickering.push({ light, base: def.intensity, amount: def.flicker, phase: i * 1.7 });
        }
    });

    let time = 0;
    return (dt: number) => {
        time += dt;
        for (const f of flickering) {
            const n =
                Math.sin(time * 11 + f.phase) * 0.5 +
                Math.sin(time * 23.7 + f.phase * 2) * 0.3 +
                Math.sin(time * 3.1 + f.phase) * 0.2;
            f.light.light!.intensity = f.base * (1 + n * f.amount);
        }
    };
};

/** Appends an axis-aligned box to flat vertex arrays with one colour for all its faces. */
const pushBox = (
    positions: number[],
    normals: number[],
    colors: number[],
    indices: number[],
    center: Vec3,
    size: Vec3,
    color: [number, number, number]
) => {
    const hx = size.x / 2;
    const hy = size.y / 2;
    const hz = size.z / 2;
    const faces: [number[], number[][]][] = [
        [
            [0, 1, 0],
            [
                [-hx, hy, hz],
                [hx, hy, hz],
                [hx, hy, -hz],
                [-hx, hy, -hz]
            ]
        ],
        [
            [0, -1, 0],
            [
                [hx, -hy, hz],
                [-hx, -hy, hz],
                [-hx, -hy, -hz],
                [hx, -hy, -hz]
            ]
        ],
        [
            [0, 0, 1],
            [
                [-hx, -hy, hz],
                [hx, -hy, hz],
                [hx, hy, hz],
                [-hx, hy, hz]
            ]
        ],
        [
            [0, 0, -1],
            [
                [hx, -hy, -hz],
                [-hx, -hy, -hz],
                [-hx, hy, -hz],
                [hx, hy, -hz]
            ]
        ],
        [
            [1, 0, 0],
            [
                [hx, -hy, hz],
                [hx, -hy, -hz],
                [hx, hy, -hz],
                [hx, hy, hz]
            ]
        ],
        [
            [-1, 0, 0],
            [
                [-hx, -hy, -hz],
                [-hx, -hy, hz],
                [-hx, hy, hz],
                [-hx, hy, -hz]
            ]
        ]
    ];
    for (const [n, corners] of faces) {
        const base = positions.length / 3;
        for (const c of corners) {
            positions.push(center.x + c[0], center.y + c[1], center.z + c[2]);
            normals.push(n[0], n[1], n[2]);
            colors.push(color[0], color[1], color[2], 1);
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
};

export type FairyLights = {
    entity: Entity;
    update(dt: number): void;
};

/**
 * A string of tiny emissive bulbs across the photo wall, one mesh and one draw call. The bulbs
 * alternate pink and warm white and breathe slowly.
 */
export const createFairyLights = (app: AppBase, from: Vec3, to: Vec3): FairyLights => {
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const rng = createRng(7);

    const length = from.distance(to);
    const bulbs = Math.round(length / 0.42);
    const dir = new Vec3().sub2(to, from).normalize();
    const p = new Vec3();
    const prev = new Vec3();
    const wire: [number, number, number] = [0.02, 0.015, 0.012];
    const pink: [number, number, number] = [1, 0.36, 0.6];
    const warm: [number, number, number] = [1, 0.8, 0.45];
    const segment = new Vec3();

    for (let i = 0; i <= bulbs; i++) {
        const t = i / bulbs;
        // a slight sag between the two ends
        const sag = Math.sin(t * Math.PI) * 0.18;
        p.copy(from).addScaled(dir, t * length);
        p.y -= sag;
        if (i > 0) {
            segment.sub2(p, prev);
            const mid = new Vec3().add2(p, prev).mulScalar(0.5);
            pushBox(positions, normals, colors, indices, mid, new Vec3(segment.length(), 0.02, 0.02), wire);
        }
        if (i > 0 && i < bulbs) {
            const jitter = new Vec3(0, -0.06 - rng.next() * 0.03, 0.03);
            const bulbCenter = new Vec3().add2(p, jitter);
            pushBox(
                positions,
                normals,
                colors,
                indices,
                new Vec3(p.x, p.y - 0.035, p.z),
                new Vec3(0.02, 0.07, 0.02),
                wire
            );
            pushBox(positions, normals, colors, indices, bulbCenter, new Vec3(0.09, 0.11, 0.09), i % 2 ? pink : warm);
        }
        prev.copy(p);
    }

    const mesh = new Mesh(app.graphicsDevice);
    mesh.setPositions(positions);
    mesh.setNormals(normals);
    mesh.setColors(colors);
    mesh.setIndices(indices);
    mesh.update();

    const material = new StandardMaterial();
    material.name = 'fairy-lights';
    material.diffuse = new Color(0.05, 0.05, 0.05);
    material.emissive = new Color(1, 1, 1);
    material.emissiveVertexColor = true;
    material.emissiveVertexColorChannel = 'rgb';
    material.emissiveIntensity = 3;
    material.useMetalness = false;
    material.update();

    const entity = new Entity('fairy-lights');
    entity.addComponent('render', {
        meshInstances: [new MeshInstance(mesh, material)],
        castShadows: false,
        receiveShadows: false
    });
    app.root.addChild(entity);

    let time = 0;
    return {
        entity,
        update(dt) {
            time += dt;
            material.emissiveIntensity = 2.6 + Math.sin(time * 1.3) * 0.6;
            material.update();
        }
    };
};
