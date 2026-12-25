import type { Player } from '../player/controller';

export type Surface = 'grass' | 'wood';

export type Audio = {
    /** Creates the audio context and starts (or resumes) the music. Call from a user gesture. */
    start(): void;
    /** Creates the audio context without the music, so menu clicks can sound. User gesture. */
    unlock(): void;
    /** Fades the music out, e.g. when leaving the game. */
    fadeOut(): void;
    click(): void;
    toggleMusic(): boolean;
    readonly musicEnabled: boolean;
    readonly musicAvailable: boolean;
    footstep(surface: Surface): void;
    chime(): void;
    /** Celebratory paper rustle + festive chime played when opening the gift cover. */
    unwrap(): void;
    tick(): void;
};

const MUSIC_URL = '/audio/music.mp3';
const MUSIC_VOLUME = 0.55;

/** Music from a file plus small synthesized effects, so no sound files are required. */
export const createAudio = (): Audio => {
    let ctx: AudioContext | null = null;
    let master: GainNode | null = null;
    let noiseBuffer: AudioBuffer | null = null;
    let musicEnabled = true;
    let musicAvailable = true;
    let started = false;
    let fadeTimer = 0;

    const music = new window.Audio();
    music.loop = true;
    music.preload = 'auto';
    music.volume = 0;
    music.addEventListener('error', () => {
        musicAvailable = false;
    });
    music.src = MUSIC_URL;

    const fadeTo = (target: number, seconds: number) => {
        window.clearInterval(fadeTimer);
        const step = 1 / 20;
        const delta = (target - music.volume) * (step / seconds);
        if (Math.abs(delta) < 1e-6) {
            music.volume = target;
            if (target === 0) {
                music.pause();
            }
            return;
        }
        fadeTimer = window.setInterval(() => {
            const next = music.volume + delta;
            if ((delta > 0 && next >= target) || (delta < 0 && next <= target)) {
                music.volume = target;
                window.clearInterval(fadeTimer);
                if (target === 0) {
                    music.pause();
                }
                return;
            }
            music.volume = next;
        }, step * 1000);
    };

    const playMusic = () => {
        if (!musicAvailable || !musicEnabled) {
            return;
        }
        music
            .play()
            .then(() => fadeTo(MUSIC_VOLUME, 3))
            .catch(() => {
                musicAvailable = false;
            });
    };

    const ensureContext = () => {
        if (ctx) {
            return ctx;
        }
        ctx = new AudioContext();
        master = ctx.createGain();
        master.gain.value = 0.8;
        master.connect(ctx.destination);
        // one second of white noise, reused by every footstep
        noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        return ctx;
    };

    const noiseBurst = (duration: number, cutoff: number, q: number, volume: number, type: BiquadFilterType) => {
        if (!ctx || !master || !noiseBuffer) {
            return;
        }
        const now = ctx.currentTime;
        const source = ctx.createBufferSource();
        source.buffer = noiseBuffer;
        source.loop = true;
        source.loopStart = Math.random() * 0.8;
        source.loopEnd = source.loopStart + 0.2;
        const filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = cutoff;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        source.connect(filter).connect(gain).connect(master);
        source.start(now, source.loopStart);
        source.stop(now + duration + 0.05);
    };

    const tone = (freq: number, duration: number, volume: number, type: OscillatorType, delay = 0) => {
        if (!ctx || !master) {
            return;
        }
        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain).connect(master);
        osc.start(now);
        osc.stop(now + duration + 0.05);
    };

    return {
        get musicEnabled() {
            return musicEnabled;
        },
        get musicAvailable() {
            return musicAvailable;
        },
        start() {
            ensureContext();
            started = true;
            // also resumes after a fade-out from Salir, cancelling one still in progress
            playMusic();
        },
        unlock() {
            const context = ensureContext();
            if (context.state === 'suspended') {
                void context.resume();
            }
        },
        fadeOut() {
            if (!music.paused) {
                fadeTo(0, 1.2);
            }
        },
        click() {
            noiseBurst(0.035, 2600, 0.9, 0.05, 'bandpass');
            tone(520, 0.06, 0.035, 'triangle');
        },
        toggleMusic() {
            musicEnabled = !musicEnabled;
            if (started) {
                if (musicEnabled) {
                    playMusic();
                } else {
                    fadeTo(0, 0.8);
                }
            }
            return musicEnabled;
        },
        footstep(surface) {
            if (!ctx) {
                return;
            }
            const vary = 0.9 + Math.random() * 0.2;
            if (surface === 'grass') {
                noiseBurst(0.16, 850 * vary, 0.7, 0.1, 'lowpass');
            } else {
                noiseBurst(0.08, 1800 * vary, 1.2, 0.08, 'bandpass');
                tone(105 * vary, 0.09, 0.09, 'sine');
            }
        },
        chime() {
            tone(659.25, 1.2, 0.09, 'sine');
            tone(830.61, 1.1, 0.07, 'sine', 0.08);
            tone(987.77, 1.4, 0.06, 'sine', 0.16);
            tone(1318.5, 1.6, 0.03, 'triangle', 0.24);
        },
        unwrap() {
            // brief wrapping-paper rustle followed by a bright festive bell arpeggio
            noiseBurst(0.22, 3200, 0.8, 0.07, 'bandpass');
            noiseBurst(0.16, 5200, 1.1, 0.04, 'highpass');
            tone(523.25, 0.9, 0.08, 'sine', 0.04);
            tone(659.25, 1.0, 0.08, 'sine', 0.12);
            tone(783.99, 1.1, 0.08, 'sine', 0.2);
            tone(1046.5, 1.5, 0.07, 'triangle', 0.28);
            tone(1318.5, 1.7, 0.05, 'sine', 0.36);
            tone(1567.98, 1.9, 0.04, 'triangle', 0.44);
        },
        tick() {
            tone(1250, 0.05, 0.03, 'sine');
        }
    };
};

/**
 * Paces footsteps from the distance the player actually travels while grounded, so the rhythm
 * follows the walking speed.
 */
export const createFootsteps = (player: Player, audio: Audio, surfaceAt: (x: number, z: number) => Surface) => {
    let travelled = 0;
    let lastX = NaN;
    let lastZ = NaN;
    const STRIDE = 2.1;
    return (dt: number) => {
        const p = player.entity.getPosition();
        if (Number.isNaN(lastX) || dt <= 0) {
            lastX = p.x;
            lastZ = p.z;
            return;
        }
        const step = Math.hypot(p.x - lastX, p.z - lastZ);
        lastX = p.x;
        lastZ = p.z;
        if (!player.grounded() || player.speed() < 0.8) {
            travelled = Math.min(travelled, STRIDE * 0.6);
            return;
        }
        travelled += step;
        if (travelled >= STRIDE) {
            travelled -= STRIDE;
            audio.footstep(surfaceAt(p.x, p.z));
        }
    };
};
