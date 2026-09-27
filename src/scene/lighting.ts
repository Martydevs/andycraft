import type { AppBase } from 'playcanvas';
import {
    CameraFrame,
    Color,
    Entity,
    FOG_LINEAR,
    PIXELFORMAT_RGBA16F,
    SHADOW_PCF3_32F,
    TONEMAP_NEUTRAL
} from 'playcanvas';
import { ProceduralSky } from 'playcanvas/scripts/esm/sky/procedural-sky.mjs';

export type Lighting = {
    sun: Entity;
    sky: ProceduralSky;
    cameraFrame: CameraFrame;
};

/**
 * A warm sunset: the procedural sky owns the sun (direction, colour, intensity and the image
 * based lighting), the scene fog hides the world edge in the horizon haze, and CameraFrame
 * applies tone mapping, a little bloom, a gentle warm grade, a light vignette and MSAA.
 *
 * @param app - The application.
 * @param camera - The gameplay camera entity.
 * @returns Handles for later tuning.
 */
export const setupLighting = (app: AppBase, camera: Entity): Lighting => {
    const sun = new Entity('sun');
    sun.addComponent('light', {
        type: 'directional',
        // daytime peak; the sky script scales it by the sun's height above the horizon
        intensity: 2.3,
        castShadows: true,
        shadowType: SHADOW_PCF3_32F,
        shadowResolution: 2048,
        shadowDistance: 70,
        numCascades: 3,
        cascadeDistribution: 0.6,
        shadowBias: 0.2,
        normalOffsetBias: 0.6,
        shadowIntensity: 0.85
    });
    app.root.addChild(sun);

    const skyEntity = new Entity('sky');
    skyEntity.addComponent('script');
    app.root.addChild(skyEntity);
    const sky = skyEntity.script!.create(ProceduralSky) as unknown as ProceduralSky;
    sky.sunLight = sun;
    // low in front-right of the spawn view so the house front catches the last light
    sky.azimuth = 148;
    sky.elevation = 3.5;
    sky.turbidity = 9;
    sky.rayleigh = 2.6;
    sky.mieCoefficient = 0.02;
    sky.mieDirectionalG = 0.9;
    sky.luminance = 1.3;
    sky.twilightGlow = 1.2;

    app.scene.exposure = 0.92;
    app.scene.skyboxIntensity = 1.0;

    const fog = app.scene.fog;
    fog.type = FOG_LINEAR;
    fog.color = new Color(0.98, 0.72, 0.56);
    fog.start = 28;
    fog.end = 92;

    const cameraFrame = new CameraFrame(app, camera.camera!);
    cameraFrame.rendering.toneMapping = TONEMAP_NEUTRAL;
    cameraFrame.rendering.renderFormats = [PIXELFORMAT_RGBA16F];
    cameraFrame.rendering.samples = 4;
    cameraFrame.bloom.intensity = 0.03;
    cameraFrame.bloom.blurLevel = 14;
    cameraFrame.grading.enabled = true;
    cameraFrame.grading.saturation = 1.05;
    cameraFrame.grading.contrast = 1.07;
    cameraFrame.grading.brightness = 1.0;
    cameraFrame.grading.tint = new Color(1, 0.985, 0.965);
    cameraFrame.vignette.intensity = 0.4;
    cameraFrame.vignette.inner = 0.5;
    cameraFrame.vignette.outer = 1.55;
    cameraFrame.vignette.curvature = 0.5;
    cameraFrame.update();
    app.on('destroy', () => cameraFrame.destroy());

    return { sun, sky, cameraFrame };
};
