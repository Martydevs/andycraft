import { Color, Vec3 } from 'playcanvas';

import { createApp, loadAmmo } from './app';
import { createAudio, createFootsteps } from './audio/audio';
import { createGameState } from './game-state';
import { createInteraction } from './memories/interact';
import { loadManifest } from './memories/manifest';
import { PhotoWall } from './memories/photo-wall';
import { createPlayer } from './player/controller';
import { setupLighting } from './scene/lighting';
import { createLoveSign } from './scene/love-sign';
import { createEmbers, createHeartParticles, createMeadowParticles } from './scene/particles';
import { createHud } from './ui/hud';
import { createBlockMaterials } from './world/atlas';
import { buildColliders } from './world/colliders';
import { buildHouse, HOUSE, isInsideHouse } from './world/house';
import { meshGrid } from './world/mesher';
import { createFairyLights, createPointLights } from './world/props';
import { applySway } from './world/sway';
import { buildTerrain, WORLD } from './world/terrain';
import './ui/style.css';

await loadAmmo();

const canvas = document.getElementById('application-canvas') as HTMLCanvasElement;
const app = await createApp(canvas);
const device = app.graphicsDevice;

const hud = createHud();
const state = createGameState(app, canvas);
const audio = createAudio();

// ---- world ----------------------------------------------------------------------------------

const materials = createBlockMaterials(device);
const updateSway = applySway(device, materials.cutout);
const terrain = buildTerrain();
const house = buildHouse(terrain.grid);

const world = meshGrid(terrain.grid, device, materials);
app.root.addChild(world.root);

const colliders = buildColliders(terrain.grid);
app.root.addChild(colliders.root);

const player = createPlayer(app, WORLD.spawn, WORLD.spawnYaw);
const lighting = setupLighting(app, player.camera);

const lanternLights = terrain.lanterns.map((position) => ({
    position,
    color: new Color(1, 0.78, 0.45),
    intensity: 1.6,
    range: 6,
    flicker: 0.08
}));
const updateLights = createPointLights(app, [...house.lights, ...lanternLights]);
const fairyLights = createFairyLights(app, house.fairyLights.from, house.fairyLights.to);

const sign = createLoveSign(app, new Vec3(HOUSE.centerX, house.ridgeY + 3.6, HOUSE.centerZ));
createHeartParticles(app, sign.center, sign.width);
createEmbers(app, house.furnace);
createMeadowParticles(app, WORLD.ground, HOUSE.z0 - 3, HOUSE.z1 + 3, WORLD.size / 2);

// ---- memories -------------------------------------------------------------------------------

const memories = await loadManifest();
await Promise.race([document.fonts.load("500 34px 'Caveat'"), new Promise((r) => setTimeout(r, 2500))]);
const wall = new PhotoWall(app, house.photoWall, memories);
let viewing = -1;

const showMemory = (index: number) => {
    viewing = (index + memories.length) % memories.length;
    hud.showMemory(memories[viewing], viewing, memories.length);
};

const interaction = createInteraction(player.camera, canvas, wall, {
    active: () => state.state === 'playing' && document.pointerLockElement === canvas,
    onHover: (index) => {
        hud.setHover(index >= 0);
        if (index >= 0) {
            audio.tick();
        }
    },
    onClick: (index) => {
        showMemory(index);
        audio.chime();
        state.openViewer();
    }
});

// ---- interface and state ----------------------------------------------------------------------

hud.setState(state.state);
hud.setMusic(audio.musicEnabled, audio.musicAvailable);
state.on((next) => {
    hud.setState(next);
    if (next !== 'playing') {
        hud.setHover(false);
    }
});
hud.onStart(() => {
    audio.start();
    state.start();
    window.setTimeout(() => hud.setMusic(audio.musicEnabled, audio.musicAvailable), 1500);
});
hud.onResume(() => state.resume());
hud.onClose(() => state.closeViewer());
hud.onPrev(() => showMemory(viewing - 1));
hud.onNext(() => showMemory(viewing + 1));

window.addEventListener('keydown', (event) => {
    if (state.state === 'viewing') {
        if (event.code === 'Escape') {
            state.closeViewer();
        } else if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
            showMemory(viewing - 1);
        } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
            showMemory(viewing + 1);
        }
        return;
    }
    if (event.code === 'KeyM' && state.state !== 'intro') {
        const enabled = audio.toggleMusic();
        hud.setMusic(enabled, audio.musicAvailable);
        hud.toast(
            audio.musicAvailable ? (enabled ? 'Música encendida' : 'Música apagada') : 'No hay música (audio/music.mp3)'
        );
    }
});

const footsteps = createFootsteps(player, audio, (x, z) =>
    x >= HOUSE.x0 + 1 && x <= HOUSE.x1 && z >= HOUSE.z0 + 1 && z <= HOUSE.z1 ? 'wood' : 'grass'
);

app.on('update', (dt) => {
    updateSway(dt);
    updateLights(dt);
    fairyLights.update(dt);
    sign.update(dt);
    wall.update(dt);
    if (state.state !== 'playing') {
        return;
    }
    interaction.update();
    footsteps(dt);
    if (isInsideHouse(player.entity.getPosition())) {
        wall.develop();
    }
});

// photos load only now that the world is up
void wall.loadPhotos();

// ---- debugging helpers ------------------------------------------------------------------------

const params = new URLSearchParams(location.search);
if (params.has('stats')) {
    console.info(
        `[romanticraft] world draw calls: ${world.drawCalls}, collider boxes: ${colliders.boxCount}, ` +
            `polaroids: ${wall.polaroids.length}`
    );
    window.setInterval(() => console.info(`[romanticraft] draw calls: ${app.stats.drawCalls.total}`), 3000);
}

/**
 * `?shot=spawn|door|wall` places the camera at a preset view with the HUD hidden and the game
 * running, for headless screenshots while tuning the look.
 */
const shot = params.get('shot');
if (shot) {
    const poses: Record<string, { position: Vec3; yaw: number; pitch: number }> = {
        spawn: { position: WORLD.spawn, yaw: 0, pitch: 2 },
        path: { position: new Vec3(2.5, WORLD.ground, 18), yaw: -8, pitch: 0 },
        door: { position: new Vec3(HOUSE.centerX, WORLD.ground, HOUSE.z1 + 2.5), yaw: 0, pitch: 0 },
        wall: { position: new Vec3(HOUSE.centerX, WORLD.ground, HOUSE.z0 + 5), yaw: 0, pitch: -2 },
        room: { position: new Vec3(HOUSE.x1 - 0.8, WORLD.ground, HOUSE.z1 - 0.6), yaw: 45, pitch: -8 },
        sign: { position: new Vec3(HOUSE.centerX + 6, WORLD.ground, 14), yaw: -20, pitch: 28 }
    };
    const pose = poses[shot] ?? poses.spawn;
    document.querySelector('.hud')?.remove();
    player.entity.rigidbody!.teleport(pose.position.x, pose.position.y + 0.95, pose.position.z);
    (player.controller as unknown as { _angles: Vec3 })._angles.set(pose.pitch, pose.yaw, 0);
    player.camera.setLocalEulerAngles(pose.pitch, pose.yaw, 0);
    app.timeScale = 1;
    if (shot === 'wall' || shot === 'room') {
        wall.develop();
        wall.update(60);
    }
    (window as unknown as { __rc: unknown }).__rc = { app, lighting, player, wall };
}
