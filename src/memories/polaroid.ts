import type { GraphicsDevice } from 'playcanvas';
import {
    ADDRESS_CLAMP_TO_EDGE,
    Color,
    Entity,
    FILTER_LINEAR,
    FILTER_LINEAR_MIPMAP_LINEAR,
    Mesh,
    MeshInstance,
    PIXELFORMAT_SRGBA8,
    StandardMaterial,
    Texture,
    Vec2
} from 'playcanvas';

import type { Memory } from './manifest';

/** Frame texture size; the photo window is square and the caption sits in the bottom band. */
const FRAME_W = 256;
const FRAME_H = 320;
const WINDOW = { x: 20, y: 20, size: 216 };

/** World size of a polaroid at scale 1. */
export const POLAROID_W = 0.8;
export const POLAROID_H = (POLAROID_W * FRAME_H) / FRAME_W;
const PHOTO_SIZE = (POLAROID_W * WINDOW.size) / FRAME_W;
const PHOTO_CENTER_Y = POLAROID_H / 2 - (POLAROID_H * (WINDOW.y + WINDOW.size / 2)) / FRAME_H;

const PASTELS = ['#f9c5d5', '#fde2b8', '#cfe8f7', '#e3d5f5', '#d5f0d8', '#ffd6e0'];

const HEART = [
    '..##..##..',
    '.########.',
    '##########',
    '##########',
    '.########.',
    '..######..',
    '...####...',
    '....##....'
];

const drawHeart = (ctx: CanvasRenderingContext2D, x: number, y: number, px: number, color: string) => {
    ctx.fillStyle = color;
    HEART.forEach((row, ry) => {
        [...row].forEach((c, rx) => {
            if (c === '#') {
                ctx.fillRect(x + rx * px, y + ry * px, px, px);
            }
        });
    });
};

/** A quad in the XY plane facing +Z with v = 0 at the top edge. */
const createQuad = (device: GraphicsDevice, w: number, h: number) => {
    const mesh = new Mesh(device);
    const hw = w / 2;
    const hh = h / 2;
    mesh.setPositions([-hw, -hh, 0, hw, -hh, 0, hw, hh, 0, -hw, hh, 0]);
    mesh.setNormals([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
    mesh.setUvs(0, [0, 1, 1, 1, 1, 0, 0, 0]);
    mesh.setIndices([0, 1, 2, 0, 2, 3]);
    mesh.update();
    return mesh;
};

const canvasTexture = (device: GraphicsDevice, name: string, canvas: HTMLCanvasElement, mipmaps: boolean) => {
    const texture = new Texture(device, {
        name,
        width: canvas.width,
        height: canvas.height,
        format: PIXELFORMAT_SRGBA8,
        mipmaps,
        minFilter: mipmaps ? FILTER_LINEAR_MIPMAP_LINEAR : FILTER_LINEAR,
        magFilter: FILTER_LINEAR,
        addressU: ADDRESS_CLAMP_TO_EDGE,
        addressV: ADDRESS_CLAMP_TO_EDGE
    });
    texture.setSource(canvas);
    return texture;
};

/** The white frame with a hand-written caption and a heart pin. */
const drawFrame = (caption: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = FRAME_W;
    canvas.height = FRAME_H;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#fdf8f1';
    ctx.fillRect(0, 0, FRAME_W, FRAME_H);
    // paper grain
    const grain = ctx.createImageData(FRAME_W, FRAME_H);
    for (let i = 0; i < grain.data.length; i += 4) {
        const v = 245 + Math.floor(Math.random() * 10);
        grain.data[i] = v + 8;
        grain.data[i + 1] = v + 3;
        grain.data[i + 2] = v - 4;
        grain.data[i + 3] = 26;
    }
    ctx.putImageData(grain, 0, 0);
    // window shadow (the photo plane sits on top of the dark window)
    ctx.fillStyle = '#2a2024';
    ctx.fillRect(WINDOW.x, WINDOW.y, WINDOW.size, WINDOW.size);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(WINDOW.x - 1, WINDOW.y - 1, WINDOW.size + 2, 2);
    ctx.fillRect(WINDOW.x - 1, WINDOW.y - 1, 2, WINDOW.size + 2);

    ctx.fillStyle = '#3b2430';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 34;
    ctx.font = `500 ${size}px Caveat, 'Segoe Script', cursive`;
    while (ctx.measureText(caption).width > FRAME_W - 28 && size > 18) {
        size -= 2;
        ctx.font = `500 ${size}px Caveat, 'Segoe Script', cursive`;
    }
    ctx.fillText(caption, FRAME_W / 2, WINDOW.y + WINDOW.size + (FRAME_H - WINDOW.y - WINDOW.size) / 2 + 2);

    drawHeart(ctx, FRAME_W / 2 - 10, 2, 2, '#ff5e8a');
    return canvas;
};

/** A pastel card for memories that have no photo yet. */
const drawPlaceholder = (index: number) => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const a = PASTELS[index % PASTELS.length];
    const b = PASTELS[(index + 2) % PASTELS.length];
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    drawHeart(ctx, size / 2 - 50, size / 2 - 56, 10, 'rgba(255,255,255,0.75)');
    ctx.fillStyle = 'rgba(59,31,43,0.55)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "500 30px Caveat, 'Segoe Script', cursive";
    ctx.fillText('tu foto aquí', size / 2, size / 2 + 62);
    return canvas;
};

/**
 * One polaroid on the wall: a root entity at its wall position and tilt, holding the frame quad
 * and the photo quad. The photo's diffuse colour is what "develops".
 */
export class Polaroid {
    readonly root: Entity;

    readonly card: Entity;

    readonly memory: Memory;

    readonly index: number;

    readonly width: number;

    readonly height: number;

    /** 0 = dark and undeveloped, 1 = fully developed. */
    developed = 0;

    /** Target lift while aimed at. */
    hovered = false;

    private lift = 0;

    /** Grid-fit scale from the wall; the hover lift multiplies it. */
    private readonly scale: number;

    private readonly photoMaterial: StandardMaterial;

    private readonly frameMaterial: StandardMaterial;

    private photoTexture: Texture | null = null;

    constructor(device: GraphicsDevice, memory: Memory, index: number, scale: number) {
        this.memory = memory;
        this.index = index;
        this.scale = scale;
        this.width = POLAROID_W * scale;
        this.height = POLAROID_H * scale;

        this.root = new Entity(`polaroid-${index}`);
        this.card = new Entity('card');
        this.root.addChild(this.card);

        this.frameMaterial = new StandardMaterial();
        this.frameMaterial.name = `polaroid-frame-${index}`;
        this.frameMaterial.diffuseMap = canvasTexture(
            device,
            `polaroid-frame-${index}`,
            drawFrame(memory.caption),
            true
        );
        this.frameMaterial.diffuse = new Color(0.88, 0.88, 0.88);
        this.frameMaterial.useMetalness = false;
        this.frameMaterial.gloss = 0.3;
        this.frameMaterial.update();

        const frame = new Entity('frame');
        frame.addComponent('render', {
            meshInstances: [new MeshInstance(createQuad(device, POLAROID_W, POLAROID_H), this.frameMaterial)],
            castShadows: false,
            receiveShadows: true
        });
        this.card.addChild(frame);

        this.photoMaterial = new StandardMaterial();
        this.photoMaterial.name = `polaroid-photo-${index}`;
        this.photoMaterial.useMetalness = false;
        this.photoMaterial.gloss = 0.55;
        this.photoMaterial.specular = new Color(0.06, 0.06, 0.06);
        this.photoMaterial.diffuse = new Color(0.04, 0.03, 0.035);
        this.photoMaterial.update();

        const photo = new Entity('photo');
        photo.addComponent('render', {
            meshInstances: [new MeshInstance(createQuad(device, PHOTO_SIZE, PHOTO_SIZE), this.photoMaterial)],
            castShadows: false,
            receiveShadows: true
        });
        photo.setLocalPosition(0, PHOTO_CENTER_Y, 0.004);
        this.card.addChild(photo);

        this.card.setLocalScale(scale, scale, scale);

        if (!memory.url && !memory.loadBlob) {
            this.setPlaceholder(device);
        }
    }

    /** Redraws the polaroid frame texture with an updated caption. */
    setCaption(device: GraphicsDevice, caption: string) {
        this.memory.caption = caption;
        const nextTexture = canvasTexture(device, `polaroid-frame-${this.index}`, drawFrame(caption), true);
        this.frameMaterial.diffuseMap?.destroy();
        this.frameMaterial.diffuseMap = nextTexture;
        this.frameMaterial.update();
    }

    /** A pastel card, used when there is no photo or it failed to load. */
    setPlaceholder(device: GraphicsDevice) {
        this.applyTexture(canvasTexture(device, `photo-${this.index}`, drawPlaceholder(this.index), true), 1);
    }

    /** Applies a decoded photo, cropping it to the square window. */
    setPhoto(device: GraphicsDevice, image: ImageBitmap) {
        const texture = new Texture(device, {
            name: `photo-${this.index}`,
            width: image.width,
            height: image.height,
            format: PIXELFORMAT_SRGBA8,
            mipmaps: true,
            minFilter: FILTER_LINEAR_MIPMAP_LINEAR,
            magFilter: FILTER_LINEAR,
            addressU: ADDRESS_CLAMP_TO_EDGE,
            addressV: ADDRESS_CLAMP_TO_EDGE,
            anisotropy: 4
        });
        texture.setSource(image as unknown as HTMLImageElement);
        this.applyTexture(texture, image.width / image.height);
    }

    private applyTexture(texture: Texture, aspect: number) {
        this.photoTexture?.destroy();
        this.photoTexture = texture;
        this.photoMaterial.diffuseMap = texture;
        // cover-crop: tile the shorter axis fully and centre the longer one
        const tx = aspect > 1 ? 1 / aspect : 1;
        const ty = aspect < 1 ? aspect : 1;
        this.photoMaterial.diffuseMapTiling = new Vec2(tx, ty);
        this.photoMaterial.diffuseMapOffset = new Vec2((1 - tx) / 2, (1 - ty) / 2);
        this.photoMaterial.update();
    }

    /** Sets the developing amount and hover lift; call every frame. */
    update(dt: number) {
        const k = 0.06 + 0.94 * this.developed;
        if (Math.abs(k - this.photoMaterial.diffuse.r) > 0.002) {
            this.photoMaterial.diffuse = new Color(k, k, k);
            this.photoMaterial.update();
        }

        const target = this.hovered ? 1 : 0;
        if (this.lift === target) {
            return;
        }
        this.lift += (target - this.lift) * Math.min(1, dt * 12);
        if (Math.abs(target - this.lift) < 1e-3) {
            this.lift = target;
        }
        const s = this.scale * (1 + this.lift * 0.06);
        this.card.setLocalPosition(0, 0, this.lift * 0.07);
        this.card.setLocalScale(s, s, s);
    }

    /** Frees the textures and materials and removes the card from the scene. */
    destroy() {
        this.photoTexture?.destroy();
        this.photoTexture = null;
        this.frameMaterial.diffuseMap?.destroy();
        this.frameMaterial.destroy();
        this.photoMaterial.destroy();
        this.root.destroy();
    }
}
