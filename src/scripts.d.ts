// Ambient types for the engine-shipped ESM scripts, which have no declarations of their own.
// Only the attributes this project uses are declared.

declare module 'playcanvas/scripts/esm/first-person-controller.mjs' {
    import type { Entity } from 'playcanvas';
    import { Script } from 'playcanvas';

    export class FirstPersonController extends Script {
        camera: Entity;

        lookSens: number;

        mobileTurnSpeed: number;

        speedGround: number;

        speedAir: number;

        sprintMult: number;

        velocityDampingGround: number;

        velocityDampingAir: number;

        jumpForce: number;

        gamePadDeadZoneLow: number;

        gamePadDeadZoneHigh: number;

        update(dt: number): void;
    }
}

declare module 'playcanvas/scripts/esm/sky/procedural-sky.mjs' {
    import type { Color, Entity, Vec3 } from 'playcanvas';
    import { Script } from 'playcanvas';

    export class ProceduralSky extends Script {
        azimuth: number;

        elevation: number;

        rotation: number;

        turbidity: number;

        rayleigh: number;

        mieCoefficient: number;

        mieDirectionalG: number;

        luminance: number;

        lightingResolution: number;

        atlasSize: number;

        lightingThreshold: number;

        sunLight: Entity | null;

        moonColor: Color;

        moonIntensity: number;

        moonDirection: Vec3;

        nightColor: Color;

        nightBrightness: number;

        starBrightness: number;

        starDensity: number;

        starSize: number;

        twilightGlow: number;

        moonSize: number;

        moonGlow: number;
    }
}
