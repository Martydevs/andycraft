import type { AppBase } from 'playcanvas';

import type { Lighting } from './lighting';

export type QualityLevel = 'quality' | 'balanced' | 'performance';

export const QUALITY_LEVELS: QualityLevel[] = ['quality', 'balanced', 'performance'];

const STORAGE_KEY = 'andycraft.quality';

type Preset = {
    /** Cap on the device pixel ratio: 2 renders at full retina density, 1 at CSS pixels. */
    pixelRatio: number;
    /** MSAA samples for the camera frame; 1 disables it. */
    samples: number;
    shadows: boolean;
    shadowResolution: number;
    cascades: number;
    bloom: number;
    bloomBlurLevel: number;
};

const PRESETS: Record<QualityLevel, Preset> = {
    quality: {
        pixelRatio: 2,
        samples: 4,
        shadows: true,
        shadowResolution: 2048,
        cascades: 3,
        bloom: 0.03,
        bloomBlurLevel: 14
    },
    balanced: {
        pixelRatio: 1.5,
        samples: 2,
        shadows: true,
        shadowResolution: 1024,
        cascades: 2,
        bloom: 0.03,
        bloomBlurLevel: 10
    },
    performance: {
        pixelRatio: 1,
        samples: 1,
        shadows: false,
        shadowResolution: 512,
        cascades: 1,
        bloom: 0,
        bloomBlurLevel: 6
    }
};

const isLevel = (value: unknown): value is QualityLevel => QUALITY_LEVELS.includes(value as QualityLevel);

/** The level saved by the settings screen, or `quality` (the look as tuned) the first time. */
export const loadQualityLevel = (): QualityLevel => {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        return isLevel(saved) ? saved : 'quality';
    } catch {
        return 'quality';
    }
};

const saveQualityLevel = (level: QualityLevel) => {
    try {
        localStorage.setItem(STORAGE_KEY, level);
    } catch {
        // private mode or storage disabled: the choice just lasts this session
    }
};

export type Quality = {
    readonly level: QualityLevel;
    /** Applies and remembers a level; safe to call at any time, including mid-game. */
    set(level: QualityLevel): void;
};

/**
 * The three graphics presets from the settings screen. They trade the costly parts of the look
 * (resolution, MSAA, cascaded sun shadows and bloom) for frame rate; tone mapping, the warm grade
 * and the vignette stay on every level because they are one cheap compose pass and define the
 * mood.
 *
 * @param app - The application.
 * @param lighting - The sun light and camera frame to tune.
 * @param initial - The level to apply now.
 * @returns The quality handle.
 */
export const createQuality = (app: AppBase, lighting: Lighting, initial: QualityLevel): Quality => {
    let level = initial;

    const apply = (next: QualityLevel) => {
        const preset = PRESETS[next];
        const device = app.graphicsDevice;
        device.maxPixelRatio = Math.min(window.devicePixelRatio, preset.pixelRatio);
        app.resizeCanvas();

        const sun = lighting.sun.light!;
        sun.castShadows = preset.shadows;
        sun.shadowResolution = preset.shadowResolution;
        sun.numCascades = preset.cascades;

        const frame = lighting.cameraFrame;
        frame.rendering.samples = preset.samples;
        frame.bloom.intensity = preset.bloom;
        frame.bloom.blurLevel = preset.bloomBlurLevel;
        frame.update();
    };

    apply(level);

    return {
        get level() {
            return level;
        },
        set(next) {
            if (next === level) {
                return;
            }
            level = next;
            apply(next);
            saveQualityLevel(next);
        }
    };
};
