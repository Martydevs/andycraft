import type { GraphicsDevice } from 'playcanvas';
import {
    ADDRESS_CLAMP_TO_EDGE,
    BLEND_NORMAL,
    CULLFACE_NONE,
    Color,
    FILTER_NEAREST,
    PIXELFORMAT_SRGBA8,
    StandardMaterial,
    Texture
} from 'playcanvas';

import { paintAtlas } from './atlas-paint';

export { ATLAS_TILES, paintAtlas, TILE, TILE_PX } from './atlas-paint';

export const createAtlasTexture = (device: GraphicsDevice) => {
    const canvas = paintAtlas();
    const texture = new Texture(device, {
        name: 'block-atlas',
        width: canvas.width,
        height: canvas.height,
        format: PIXELFORMAT_SRGBA8,
        // crisp pixel art: nearest filtering, no mipmaps
        minFilter: FILTER_NEAREST,
        magFilter: FILTER_NEAREST,
        mipmaps: false,
        addressU: ADDRESS_CLAMP_TO_EDGE,
        addressV: ADDRESS_CLAMP_TO_EDGE
    });
    texture.setSource(canvas);
    return texture;
};

export type BlockMaterials = {
    texture: Texture;
    opaque: StandardMaterial;
    cutout: StandardMaterial;
    glass: StandardMaterial;
    glow: StandardMaterial;
    all: StandardMaterial[];
};

/** The four materials every block in the world shares. */
export const createBlockMaterials = (device: GraphicsDevice): BlockMaterials => {
    const texture = createAtlasTexture(device);

    const base = (name: string) => {
        const m = new StandardMaterial();
        m.name = name;
        m.diffuseMap = texture;
        m.diffuseVertexColor = true;
        m.diffuseVertexColorChannel = 'rgb';
        m.useMetalness = false;
        m.gloss = 0.25;
        m.specular = new Color(0.04, 0.04, 0.04);
        return m;
    };

    const opaque = base('blocks-opaque');

    const cutout = base('blocks-cutout');
    cutout.opacityMap = texture;
    cutout.opacityMapChannel = 'a';
    cutout.alphaTest = 0.5;
    cutout.cull = CULLFACE_NONE;
    cutout.twoSidedLighting = true;

    const glass = base('blocks-glass');
    glass.opacityMap = texture;
    glass.opacityMapChannel = 'a';
    glass.blendType = BLEND_NORMAL;
    glass.gloss = 0.8;
    glass.specular = new Color(0.2, 0.2, 0.2);

    const glow = base('blocks-glow');
    glow.emissiveMap = texture;
    glow.emissive = new Color(1, 0.86, 0.6);
    glow.emissiveIntensity = 3.2;

    const all = [opaque, cutout, glass, glow];
    for (const m of all) {
        m.update();
    }
    return { texture, opaque, cutout, glass, glow, all };
};
