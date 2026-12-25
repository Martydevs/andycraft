import { Color, Vec3 } from 'playcanvas';

import { createApp, loadAmmo } from './app';
import { createAudio, createFootsteps } from './audio/audio';
import { createGameState } from './game-state';
import { loadManifest } from './memories/manifest';
import { createMemories } from './memories/memories';
import { createNeonMemoryService } from './memories/neon-memories';
import { createAvatar } from './player/avatar';
import { createPlayer } from './player/controller';
import { loadSkins } from './player/skins';
import { createViews } from './player/view';
import { CAKE_HEIGHT, createBirthdayCake } from './scene/birthday-cake';
import { createDesk } from './scene/desk';
import { setupLighting } from './scene/lighting';
import { createLoveSign } from './scene/love-sign';
import { createMenuCamera } from './scene/menu-camera';
import { createCakeSparkles, createEmbers, createHeartParticles, createMeadowParticles } from './scene/particles';
import { createQuality, loadQualityLevel } from './scene/quality';
import { createGiftCover } from './ui/gift-cover';
import { createHolidayState } from './ui/holiday';
import { createHud } from './ui/hud';
import { createInputMode } from './ui/input-mode';
import type { MenuScreen } from './ui/menu';
import { createMenu } from './ui/menu';
import { createOrientationGuard } from './ui/orientation';
import { createPwa } from './ui/pwa';
import { isBirthday } from './ui/splashes';
import { createBlockMaterials } from './world/atlas';
import { buildColliders } from './world/colliders';
import { buildHouse, HOUSE, isInsideHouse } from './world/house';
import { meshGrid } from './world/mesher';
import { createFairyLights, createPointLights } from './world/props';
import { applySway } from './world/sway';
import { buildTerrain, WORLD } from './world/terrain';
import './ui/style.css';

const params = new URLSearchParams(location.search);
const inputMode = createInputMode();
const orientation = createOrientationGuard();
const pwa = createPwa();
const holiday = createHolidayState(params);
// mount the first-open present cover immediately so the 3D world loads seamlessly behind it
const giftCover = createGiftCover({
    initialOpen: holiday.shouldShowGift,
    inputMode: inputMode.mode,
    unlocked: holiday.giftUnlocked
});

await loadAmmo();

const canvas = document.getElementById('application-canvas') as HTMLCanvasElement;
const app = await createApp(canvas);
const device = app.graphicsDevice;

const hud = createHud();
const state = createGameState(app, canvas, { isTouchMode: () => inputMode.isTouch });
const audio = createAudio();

giftCover.onUnlock(() => {
    holiday.markGiftUnlocked();
});

giftCover.onUnwrap(() => {
    audio.unlock();
    audio.unwrap();
    holiday.markGiftOpened();
});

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
// the game opens on the title screen: the menu camera owns the view until she presses Jugar
player.setInputEnabled(false);
const lighting = setupLighting(app, player.camera);
const quality = createQuality(app, lighting, loadQualityLevel());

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

// a desk in the middle of the room; on her birthday a cake waits on it with sparkles, the cut
// slice towards the door (`?cake` forces it)
const desk = createDesk(app, materials, house.deskSpot);
if (isBirthday() || params.has('cake')) {
    createBirthdayCake(app, materials, desk.top);
    createCakeSparkles(app, desk.top, CAKE_HEIGHT);
}

// ---- avatar and views -------------------------------------------------------------------------

const skins = await loadSkins();
let skinIndex = Math.max(0, Math.min(skins.length - 1, Number(params.get('skin') ?? 1) - 1 || 0));
const avatar = createAvatar(app, skins[skinIndex]);
// the capsule's centre is 0.9 above its bottom
avatar.root.setLocalPosition(0, -0.9, 0);
player.entity.addChild(avatar.root);
const views = createViews(app, player, avatar);

// ---- memories -------------------------------------------------------------------------------

const neonService = createNeonMemoryService();
const [manifest, initialNeonRows] = await Promise.all([loadManifest(), neonService.fetchMetadata()]);
await Promise.race([document.fonts.load("500 34px 'Caveat'"), new Promise((r) => setTimeout(r, 2500))]);
let viewing = -1;
let viewingPhotoId: string | null = null;
let captionSaveSeq = 0;

const showMemory = (index: number, options?: { preserveInput?: boolean }) => {
    const list = memories.list;
    if (list.length === 0) {
        viewing = -1;
        viewingPhotoId = null;
        return;
    }
    viewing = (index + list.length) % list.length;
    const memory = list[viewing];
    viewingPhotoId = memory.photoId ?? null;
    hud.showMemory(memory, viewing, list.length, {
        editable: Boolean(memory.photoId) && neonService.configured,
        preserveInput: options?.preserveInput
    });
};

const memories = createMemories(
    app,
    house.photoWall,
    manifest,
    initialNeonRows ?? [],
    player.camera,
    canvas,
    {
        active: () => state.state === 'playing' && (inputMode.isTouch || document.pointerLockElement === canvas),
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
    },
    {
        neon: neonService,
        isEditing: () => hud.isEditingCaption(),
        onSync: (event) => {
            let notifiedDeletion = false;
            if (state.state === 'viewing') {
                if (viewingPhotoId) {
                    const nextIndex = memories.list.findIndex((memory) => memory.photoId === viewingPhotoId);
                    if (nextIndex >= 0) {
                        showMemory(nextIndex, { preserveInput: true });
                    } else {
                        notifiedDeletion = true;
                        hud.toast('Esta foto fue eliminada de la pared');
                        if (memories.list.length > 0) {
                            showMemory(Math.min(Math.max(viewing, 0), memories.list.length - 1));
                        } else {
                            state.closeViewer();
                        }
                    }
                } else if (memories.list.length > 0) {
                    showMemory(Math.min(Math.max(viewing, 0), memories.list.length - 1));
                } else {
                    state.closeViewer();
                }
            }
            if (!notifiedDeletion && event.kind === 'structure' && (event.added > 0 || event.removed > 0)) {
                hud.toast('Pared de recuerdos actualizada');
            }
        }
    }
);

// ---- title menu -------------------------------------------------------------------------------

const menu = createMenu();
const feet = new Vec3();
const menuCamera = createMenuCamera(app, player.camera, {
    center: new Vec3(HOUSE.centerX, WORLD.ground, HOUSE.centerZ),
    lookAt: new Vec3(HOUSE.centerX, house.ridgeY + 1.5, HOUSE.centerZ),
    radius: 29,
    height: 12,
    lap: 150,
    yawOffset: 26,
    avatarFeet: () => feet.copy(avatar.root.getPosition()),
    ignore: player.entity
});
menuCamera.snap();

/** Extra turn of the avatar on the picker screen, in degrees. */
let avatarSpin = 0;
let lastDrag = -Infinity;
let clock = 0;

const showSkin = () => menu.setSkin(skins[skinIndex].name, skinIndex, skins.length);
showSkin();

menu.onButton(() => {
    audio.unlock();
    audio.click();
});
menu.onScreen((screen: MenuScreen) => {
    menuCamera.setShot(screen === 'avatar' ? 'avatar' : 'orbit');
    avatarSpin = 0;
});
menu.onSkinStep((step) => {
    skinIndex = (skinIndex + step + skins.length) % skins.length;
    avatar.setSkin(skins[skinIndex]);
    showSkin();
});
menu.onAvatarDrag((dx) => {
    avatarSpin += dx * 0.6;
    lastDrag = clock;
});
menu.setQuality(quality.level);
menu.onQuality((level) => quality.set(level));
menu.onPlay(() => {
    if (inputMode.isTouch) {
        orientation.lockLandscape();
    }
    audio.start();
    state.start();
    window.setTimeout(() => hud.setMusic(audio.musicEnabled, audio.musicAvailable), 1500);
});
menu.onQuit(() => {
    audio.fadeOut();
    // browsers only let a script close a tab it opened; otherwise say goodbye instead
    window.close();
    window.setTimeout(() => menu.showScreen('goodbye'), 150);
});
menu.setInstallBanner(pwa.mode);
pwa.onChange((mode) => menu.setInstallBanner(mode));
menu.onInstall(() => {
    void pwa.install();
});
menu.onInstallDismiss(() => pwa.dismiss());

menu.setHoliday(holiday.enabled);
menu.onHolidayToggle(() => holiday.toggle());
holiday.onChange((enabled) => menu.setHoliday(enabled));
menu.onReplayGift(() => {
    menu.showScreen('title');
    giftCover.show();
});
giftCover.setReady();

// ---- interface and state ----------------------------------------------------------------------

let shownControls = false;

const toggleMusic = () => {
    const enabled = audio.toggleMusic();
    hud.setMusic(enabled, audio.musicAvailable);
    hud.toast(
        audio.musicAvailable ? (enabled ? 'Música encendida' : 'Música apagada') : 'No hay música (audio/music.mp3)'
    );
};

hud.setState(state.state);
hud.setInputMode(inputMode.mode);
hud.setMusic(audio.musicEnabled, audio.musicAvailable);
inputMode.onChange((mode) => {
    hud.setInputMode(mode);
    giftCover.setInputMode(mode);
});
orientation.onChange((isPortrait) => {
    if (isPortrait && state.state === 'playing') {
        state.pause();
    }
});
player.onJoystickLeft((bx, by, sx, sy) => hud.setJoystick(bx, by, sx, sy));

state.on((next, prev) => {
    hud.setState(next);
    if (next !== 'playing') {
        hud.setHover(false);
    }
    if (prev === 'viewing' && next !== 'viewing') {
        viewingPhotoId = null;
        memories.flushPendingSync();
    }
    // the engine controller's jump is an impulse, not scaled by dt, so it must not run while the
    // pause overlay or the lightbox is up either
    player.setInputEnabled(next === 'playing');
    if (next === 'menu') {
        menu.setVisible(true);
        menuCamera.enter();
    } else if (prev === 'menu') {
        menu.setVisible(false);
        menuCamera.leave();
        if (!shownControls) {
            shownControls = true;
            hud.toast(
                inputMode.isTouch
                    ? 'Izquierda mover · derecha mirar · botón saltar · cámara y pausa arriba'
                    : 'WASD caminar · ratón mirar · Espacio saltar · F5 cámara · Esc pausa',
                6000
            );
        }
    }
});
hud.onResume(() => {
    if (inputMode.isTouch) {
        orientation.lockLandscape();
    }
    state.resume();
});
hud.onToMenu(() => state.toMenu());
hud.onClose(() => state.closeViewer());
hud.onPrev(() => showMemory(viewing - 1));
hud.onNext(() => showMemory(viewing + 1));
hud.onInspect(() => {
    memories.interaction.openHovered();
});
hud.onJump(() => player.triggerJump());
hud.onPause(() => state.pause());
hud.onCameraToggle(() => {
    if (state.state === 'playing') {
        views.cycle();
    }
});
hud.onMusicToggle(() => {
    if (state.state !== 'menu') {
        toggleMusic();
    }
});
hud.onCaptionSave((nextCaption) => {
    const current = memories.list[viewing];
    const photoId = current?.photoId;
    if (!photoId || !neonService.configured) {
        return;
    }
    const previousCaption = current.photoCaption ?? '';
    const seq = ++captionSaveSeq;
    hud.setCaptionSaving(true);
    hud.setCaptionStatus('Guardando…', 'saving');

    void memories
        .saveCaption(photoId, nextCaption)
        .then((updated) => {
            if (viewingPhotoId === photoId && seq === captionSaveSeq) {
                hud.setCaptionSaving(false);
                hud.setCaptionValue(updated.photoCaption ?? '', { saved: true });
                hud.setCaptionStatus('Guardado ✓', 'saved', 2200);
            }
        })
        .catch((error) => {
            console.warn(`[memories] could not save caption for ${photoId}:`, error);
            if (viewingPhotoId === photoId && seq === captionSaveSeq) {
                hud.setCaptionSaving(false);
                hud.setCaptionValue(previousCaption, { saved: true });
                hud.setCaptionStatus('Error al guardar', 'error', 3500);
            }
            hud.toast('No se pudo guardar el texto. Se restauró el valor anterior.');
        });
});
hud.onCaptionEditEnd(() => {
    memories.flushPendingSync();
});

window.addEventListener('keydown', (event) => {
    const target = event.target;
    if (
        hud.isEditingCaption() ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
    ) {
        return;
    }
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
    if (event.code === 'F5' && state.state === 'playing') {
        // the camera key, not a page reload
        event.preventDefault();
        views.cycle();
        return;
    }
    if (event.code === 'KeyM' && state.state !== 'menu') {
        toggleMusic();
    }
});

const footsteps = createFootsteps(player, audio, (x, z) =>
    x >= HOUSE.x0 + 1 && x <= HOUSE.x1 && z >= HOUSE.z0 + 1 && z <= HOUSE.z1 ? 'wood' : 'grass'
);

/** Set by `?shot=` for gameplay views: the camera stays where the preset put it. */
let fixedShot = false;

app.on('update', (dt) => {
    clock += dt;
    updateSway(dt);
    updateLights(dt);
    fairyLights.update(dt);
    sign.update(dt);
    memories.wall.update(dt);

    const look = player.getLook();
    if (state.state === 'menu' && !fixedShot) {
        avatar.root.enabled = true;
        if (menu.screen === 'avatar') {
            // a slow turn on the picker, paused for a moment after she drags
            if (clock - lastDrag > 2.5) {
                avatarSpin += dt * 18;
            }
            avatar.update(dt, 0, 225 + avatarSpin, 0);
        } else {
            avatar.update(dt, 0, look.yaw, look.pitch * 0.3);
        }
        menuCamera.update(dt);
        return;
    }

    if (state.state === 'playing' || fixedShot) {
        views.update(dt);
        avatar.update(dt, player.speed(), look.yaw, look.pitch);
    }
    // still blending out of the menu for the first second of play
    menuCamera.update(dt);
    if (state.state !== 'playing') {
        return;
    }
    memories.interaction.update();
    footsteps(dt);
    if (isInsideHouse(player.entity.getPosition())) {
        memories.develop();
    }
});

// ---- debugging helpers ------------------------------------------------------------------------

if (params.has('stats')) {
    console.info(
        `[andycraft] world draw calls: ${world.drawCalls}, collider boxes: ${colliders.boxCount}, ` +
            `polaroids: ${memories.wall.polaroids.length}`
    );
    window.setInterval(() => console.info(`[andycraft] draw calls: ${app.stats.drawCalls.total}`), 3000);
}

/**
 * `?shot=` for screenshots while tuning the look:
 *
 * - `spawn|path|door|wall|room|sign|third`: a fixed gameplay view with the HUD and menu hidden
 *   (`third` is the F5 view from behind at the spawn).
 * - `menu|avatar`: that menu screen over the live world (`&skin=1..n` picks the skin).
 */
const shot = params.get('shot');
if (!shot) {
    memories.startSync();
}
if (shot) {
    const menuScreens: Record<string, MenuScreen> = {
        menu: 'title',
        avatar: 'avatar',
        settings: 'settings',
        gift: 'title'
    };
    if (menuScreens[shot]) {
        menu.showScreen(menuScreens[shot]);
        // hold the avatar still at a chosen turn (`&turn=degrees`) for comparable shots
        avatarSpin = Number(params.get('turn') ?? 0);
        lastDrag = Infinity;
        menuCamera.snap();
    } else {
        const poses: Record<string, { position: Vec3; yaw: number; pitch: number }> = {
            spawn: { position: WORLD.spawn, yaw: 0, pitch: 2 },
            path: { position: new Vec3(2.5, WORLD.ground, 18), yaw: -8, pitch: 0 },
            door: { position: new Vec3(HOUSE.centerX, WORLD.ground, HOUSE.z1 + 2.5), yaw: 0, pitch: 0 },
            wall: { position: new Vec3(HOUSE.centerX, WORLD.ground, HOUSE.z0 + 5), yaw: 0, pitch: -2 },
            room: { position: new Vec3(HOUSE.x1 - 0.8, WORLD.ground, HOUSE.z1 - 0.6), yaw: 45, pitch: -8 },
            sign: { position: new Vec3(HOUSE.centerX + 6, WORLD.ground, 14), yaw: -20, pitch: 28 },
            third: { position: WORLD.spawn, yaw: 0, pitch: -8 }
        };
        const pose = poses[shot] ?? poses.spawn;
        fixedShot = true;
        document.querySelector('.hud')?.remove();
        document.querySelector('.menu')?.remove();
        document.querySelector('.gift-cover')?.remove();
        menuCamera.leave(0.001);
        player.entity.rigidbody!.teleport(pose.position.x, pose.position.y + 0.95, pose.position.z);
        player.setLook(pose.pitch, pose.yaw);
        if (shot === 'third') {
            views.cycle();
        }
        if (shot === 'wall' || shot === 'room') {
            memories.develop();
            memories.wall.update(60);
        }
    }
    (window as unknown as { __rc: unknown }).__rc = {
        app,
        lighting,
        player,
        memories,
        menu,
        menuCamera,
        state,
        avatar,
        views,
        holiday,
        giftCover
    };
}
