import {
    AppBase,
    AppOptions,
    CameraComponentSystem,
    CollisionComponentSystem,
    DEVICETYPE_WEBGL2,
    FILLMODE_FILL_WINDOW,
    LightComponentSystem,
    ParticleSystemComponentSystem,
    RenderComponentSystem,
    RESOLUTION_AUTO,
    RigidBodyComponentSystem,
    ScriptComponentSystem,
    WasmModule,
    createGraphicsDevice
} from 'playcanvas';

/**
 * Loads the Ammo physics module. Must complete before the application is created, because the
 * rigid body system needs the global at init time.
 */
export const loadAmmo = () => {
    WasmModule.setConfig('Ammo', {
        glueUrl: '/ammo/ammo.wasm.js',
        wasmUrl: '/ammo/ammo.wasm.wasm',
        fallbackUrl: '/ammo/ammo.js'
    });
    return new Promise<void>((resolve) => {
        WasmModule.getInstance('Ammo', () => resolve());
    });
};

/**
 * Creates the engine application with only the component systems the game uses.
 *
 * @param canvas - The canvas to render into.
 * @returns The started application.
 */
export const createApp = async (canvas: HTMLCanvasElement) => {
    const device = await createGraphicsDevice(canvas, {
        // WebGL2 only: the shader chunk overrides are written for it first
        deviceTypes: [DEVICETYPE_WEBGL2],
        antialias: false, // MSAA is handled by CameraFrame
        powerPreference: 'high-performance'
    });
    device.maxPixelRatio = Math.min(window.devicePixelRatio, 2);

    const options = new AppOptions();
    options.graphicsDevice = device;
    options.componentSystems = [
        RenderComponentSystem,
        CameraComponentSystem,
        LightComponentSystem,
        ScriptComponentSystem,
        CollisionComponentSystem,
        RigidBodyComponentSystem,
        ParticleSystemComponentSystem
    ];

    const app = new AppBase(canvas);
    app.init(options);
    app.setCanvasFillMode(FILLMODE_FILL_WINDOW);
    app.setCanvasResolution(RESOLUTION_AUTO);

    // a backgrounded tab must not inject one giant step into physics or timers
    app.maxDeltaTime = 1 / 20;

    const resize = () => app.resizeCanvas();
    window.addEventListener('resize', resize);
    app.on('destroy', () => window.removeEventListener('resize', resize));

    app.start();
    return app;
};
