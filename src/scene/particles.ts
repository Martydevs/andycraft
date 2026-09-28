import type { AppBase, GraphicsDevice } from 'playcanvas';
import {
    ADDRESS_CLAMP_TO_EDGE,
    BLEND_ADDITIVE,
    BLEND_NORMAL,
    Curve,
    CurveSet,
    EMITTERSHAPE_BOX,
    Entity,
    FILTER_LINEAR,
    FILTER_NEAREST,
    PIXELFORMAT_SRGBA8,
    Texture,
    Vec3
} from 'playcanvas';

type Sprite = 'dot' | 'petal' | 'heart' | 'sparkle';

const drawSprite = (kind: Sprite, size: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);
    if (kind === 'dot') {
        const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.35, 'rgba(255,255,255,0.7)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
    } else if (kind === 'petal') {
        // a pixel petal: a small rounded leaf shape on a 16-cell grid
        const cells = 16;
        const px = size / cells;
        const shape = [
            '....######......',
            '..##########....',
            '.############...',
            '.#############..',
            '.##############.',
            '..##############',
            '...#############',
            '....###########.',
            '......########..',
            '........#####...'
        ];
        ctx.fillStyle = '#ffffff';
        shape.forEach((row, y) => {
            [...row].forEach((c, x) => {
                if (c === '#') {
                    ctx.fillRect(x * px, (y + 3) * px, px, px);
                }
            });
        });
    } else if (kind === 'sparkle') {
        // a four-point pixel star
        const cells = 16;
        const px = size / cells;
        const shape = [
            '.......##.......',
            '.......##.......',
            '.......##.......',
            '......####......',
            '......####......',
            '.....######.....',
            '...##########...',
            '################',
            '################',
            '...##########...',
            '.....######.....',
            '......####......',
            '......####......',
            '.......##.......',
            '.......##.......',
            '.......##.......'
        ];
        ctx.fillStyle = '#ffffff';
        shape.forEach((row, y) => {
            [...row].forEach((c, x) => {
                if (c === '#') {
                    ctx.fillRect(x * px, y * px, px, px);
                }
            });
        });
    } else {
        const cells = 16;
        const px = size / cells;
        const shape = [
            '................',
            '..###.....###...',
            '.#####...#####..',
            '#######.#######.',
            '###############.',
            '###############.',
            '###############.',
            '.#############..',
            '..###########...',
            '...#########....',
            '....#######.....',
            '.....#####......',
            '......###.......',
            '.......#........',
            '................',
            '................'
        ];
        ctx.fillStyle = '#ffffff';
        shape.forEach((row, y) => {
            [...row].forEach((c, x) => {
                if (c === '#') {
                    ctx.fillRect(x * px, y * px, px, px);
                }
            });
        });
        // a little highlight
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(2 * px, 2 * px, px, px);
    }
    return canvas;
};

const spriteTexture = (device: GraphicsDevice, kind: Sprite) => {
    const canvas = drawSprite(kind, kind === 'dot' ? 64 : 32);
    const texture = new Texture(device, {
        name: `particle-${kind}`,
        width: canvas.width,
        height: canvas.height,
        format: PIXELFORMAT_SRGBA8,
        mipmaps: false,
        minFilter: kind === 'dot' ? FILTER_LINEAR : FILTER_NEAREST,
        magFilter: kind === 'dot' ? FILTER_LINEAR : FILTER_NEAREST,
        addressU: ADDRESS_CLAMP_TO_EDGE,
        addressV: ADDRESS_CLAMP_TO_EDGE
    });
    texture.setSource(canvas);
    return texture;
};

const curve3 = (x: number, y: number, z: number) =>
    new CurveSet([
        [0, x],
        [0, y],
        [0, z]
    ]);

export type MeadowParticles = {
    root: Entity;
};

/**
 * Ambient life for the meadow: fireflies drifting over the flowers and blossom petals falling
 * from the sky. The house sits in a band that both effects leave alone so nothing drifts through
 * its roof.
 *
 * @param app - The application.
 * @param groundY - World y of the meadow surface.
 * @param houseZ0 - Front edge of the band to keep clear.
 * @param houseZ1 - Back edge of the band to keep clear.
 * @param half - Half size of the meadow.
 * @returns The particle root.
 */
export const createMeadowParticles = (
    app: AppBase,
    groundY: number,
    houseZ0: number,
    houseZ1: number,
    half: number
) => {
    const device = app.graphicsDevice;
    const dot = spriteTexture(device, 'dot');
    const petal = spriteTexture(device, 'petal');
    const root = new Entity('meadow-particles');
    app.root.addChild(root);

    const bands: [number, number][] = [
        [houseZ1 + 2, half - 4],
        [-half + 4, houseZ0 - 2]
    ];

    for (const [z0, z1] of bands) {
        const depth = z1 - z0;
        const centerZ = (z0 + z1) / 2;

        const fireflies = new Entity('fireflies');
        fireflies.setPosition(0, groundY + 1.6, centerZ);
        fireflies.addComponent('particlesystem', {
            numParticles: 70,
            lifetime: 7,
            rate: 0.06,
            rate2: 0.14,
            emitterShape: EMITTERSHAPE_BOX,
            emitterExtents: new Vec3(half * 2 - 8, 2.4, depth),
            localVelocityGraph: curve3(0.45, 0.3, 0.45),
            localVelocityGraph2: curve3(-0.45, -0.2, -0.45),
            scaleGraph: new Curve([0, 0.06, 1, 0.09]),
            scaleGraph2: new Curve([0, 0.1, 1, 0.13]),
            colorGraph: new CurveSet([
                [0, 1],
                [0, 0.85],
                [0, 0.35]
            ]),
            alphaGraph: new Curve([0, 0, 0.15, 1, 0.3, 0.2, 0.45, 1, 0.6, 0.15, 0.75, 0.9, 1, 0]),
            alphaGraph2: new Curve([0, 0, 0.2, 0.6, 0.5, 1, 0.8, 0.4, 1, 0]),
            blendType: BLEND_ADDITIVE,
            colorMap: dot,
            lighting: false,
            intensity: 1.6,
            depthWrite: false,
            preWarm: true
        });
        root.addChild(fireflies);

        const petals = new Entity('petals');
        petals.setPosition(0, groundY + 9, centerZ);
        petals.addComponent('particlesystem', {
            numParticles: 60,
            lifetime: 11,
            rate: 0.12,
            rate2: 0.25,
            emitterShape: EMITTERSHAPE_BOX,
            emitterExtents: new Vec3(half * 2 - 8, 1, depth),
            velocityGraph: curve3(0.5, -0.55, 0.4),
            velocityGraph2: curve3(-0.5, -0.95, -0.4),
            localVelocityGraph: new CurveSet([
                [0, 0.3, 0.5, -0.3, 1, 0.3],
                [0, 0],
                [0, -0.3, 0.5, 0.3, 1, -0.3]
            ]),
            rotationSpeedGraph: new Curve([0, 140]),
            rotationSpeedGraph2: new Curve([0, -140]),
            startAngle: 180,
            startAngle2: -180,
            scaleGraph: new Curve([0, 0.14]),
            scaleGraph2: new Curve([0, 0.2]),
            colorGraph: new CurveSet([
                [0, 1],
                [0, 0.62],
                [0, 0.78]
            ]),
            colorGraph2: new CurveSet([
                [0, 1],
                [0, 0.85],
                [0, 0.9]
            ]),
            alphaGraph: new Curve([0, 0, 0.08, 1, 0.85, 1, 1, 0]),
            blendType: BLEND_NORMAL,
            colorMap: petal,
            lighting: true,
            halfLambert: true,
            intensity: 1,
            preWarm: true
        });
        root.addChild(petals);
    }

    return { root };
};

/** Pixel hearts drifting up around the love sign. */
export const createHeartParticles = (app: AppBase, center: Vec3, width: number) => {
    const heart = spriteTexture(app.graphicsDevice, 'heart');
    const entity = new Entity('hearts');
    entity.setPosition(center.x, center.y - 1, center.z);
    entity.addComponent('particlesystem', {
        numParticles: 22,
        lifetime: 4.5,
        rate: 0.15,
        rate2: 0.35,
        emitterShape: EMITTERSHAPE_BOX,
        emitterExtents: new Vec3(width + 2, 1.5, 2),
        localVelocityGraph: curve3(0.25, 0.55, 0.15),
        localVelocityGraph2: curve3(-0.25, 0.85, -0.15),
        rotationSpeedGraph: new Curve([0, 25]),
        rotationSpeedGraph2: new Curve([0, -25]),
        scaleGraph: new Curve([0, 0.18, 0.2, 0.34, 1, 0.3]),
        scaleGraph2: new Curve([0, 0.14, 0.2, 0.26, 1, 0.22]),
        colorGraph: new CurveSet([
            [0, 1],
            [0, 0.42],
            [0, 0.6]
        ]),
        colorGraph2: new CurveSet([
            [0, 1],
            [0, 0.7],
            [0, 0.8]
        ]),
        alphaGraph: new Curve([0, 0, 0.12, 1, 0.7, 1, 1, 0]),
        blendType: BLEND_NORMAL,
        colorMap: heart,
        lighting: false,
        intensity: 1.8,
        depthWrite: false,
        preWarm: true
    });
    app.root.addChild(entity);
    return entity;
};

/** Twinkling gold and pink sparkles floating up around the birthday cake. */
export const createCakeSparkles = (app: AppBase, base: Vec3, height: number) => {
    const sparkle = spriteTexture(app.graphicsDevice, 'sparkle');
    const entity = new Entity('cake-sparkles');
    entity.setPosition(base.x, base.y + height * 0.5 + 0.15, base.z);
    entity.addComponent('particlesystem', {
        numParticles: 26,
        lifetime: 1.8,
        rate: 0.05,
        rate2: 0.12,
        emitterShape: EMITTERSHAPE_BOX,
        emitterExtents: new Vec3(1.3, height + 0.5, 1.3),
        localVelocityGraph: curve3(0.08, 0.32, 0.08),
        localVelocityGraph2: curve3(-0.08, 0.14, -0.08),
        rotationSpeedGraph: new Curve([0, 70]),
        rotationSpeedGraph2: new Curve([0, -70]),
        scaleGraph: new Curve([0, 0.05, 0.3, 0.11, 1, 0.03]),
        scaleGraph2: new Curve([0, 0.03, 0.3, 0.07, 1, 0.02]),
        colorGraph: new CurveSet([
            [0, 1, 1, 1],
            [0, 0.88, 1, 0.6],
            [0, 0.5, 1, 0.75]
        ]),
        colorGraph2: new CurveSet([
            [0, 1, 1, 1],
            [0, 0.95, 1, 0.95],
            [0, 0.85, 1, 1]
        ]),
        // a twinkle: two bright peaks per life
        alphaGraph: new Curve([0, 0, 0.18, 1, 0.42, 0.25, 0.66, 1, 1, 0]),
        blendType: BLEND_ADDITIVE,
        colorMap: sparkle,
        lighting: false,
        intensity: 2.6,
        depthWrite: false,
        preWarm: true
    });
    app.root.addChild(entity);
    return entity;
};

/** Embers rising from the furnace mouth. */
export const createEmbers = (app: AppBase, furnace: Vec3) => {
    const dot = spriteTexture(app.graphicsDevice, 'dot');
    const entity = new Entity('embers');
    entity.setPosition(furnace.x + 0.7, furnace.y - 0.1, furnace.z);
    entity.addComponent('particlesystem', {
        numParticles: 30,
        lifetime: 1.8,
        rate: 0.04,
        rate2: 0.1,
        emitterShape: EMITTERSHAPE_BOX,
        emitterExtents: new Vec3(0.3, 0.2, 0.4),
        localVelocityGraph: curve3(0.5, 1.2, 0.25),
        localVelocityGraph2: curve3(0.1, 0.7, -0.25),
        scaleGraph: new Curve([0, 0.06, 1, 0.015]),
        colorGraph: new CurveSet([
            [0, 1, 1, 0.6],
            [0, 0.7, 1, 0.1],
            [0, 0.2, 1, 0]
        ]),
        alphaGraph: new Curve([0, 0, 0.1, 1, 1, 0]),
        blendType: BLEND_ADDITIVE,
        colorMap: dot,
        lighting: false,
        intensity: 4,
        depthWrite: false,
        preWarm: true
    });
    app.root.addChild(entity);
    return entity;
};
