export type MemoryBlobLoader = (signal?: AbortSignal) => Promise<{ blob: Blob; objectUrl: string; managed?: boolean }>;

export type Memory = {
    /** Image URL, or null for a placeholder or not-yet-loaded remote photo. */
    url: string | null;
    /** Display caption rendered on the 3D frame and read-only lightbox. */
    caption: string;
    /** Raw date string from the manifest or Neon. */
    date: string;
    /** Human date in Spanish, e.g. "14 de febrero de 2024". */
    dateLabel: string;
    /** Optional Neon photo ID for persisted remote photos. */
    photoId?: string;
    /** Stored caption in Neon (empty string if unset), used when editing in-game. */
    photoCaption?: string;
    /** Stored title in Neon, used as display fallback when `photoCaption` is empty. */
    photoTitle?: string;
    /** Optional lazy blob loader; PhotoWall populates `url` once loaded. */
    loadBlob?: MemoryBlobLoader;
};

type ManifestEntry = { file?: string; caption?: string; date?: string };

const PLACEHOLDER_CAPTIONS = [
    'Aquí va una foto',
    'Nuestro primer viaje',
    'Esa tarde en el parque',
    'Tu risa favorita',
    'Un domingo cualquiera',
    'La cena de tu cumple',
    'Bailando en la cocina',
    'Atardecer contigo',
    'Café de la mañana',
    'Aventura improvisada',
    'Selfie con el sol',
    'Y las que faltan…'
];

export const formatDate = (raw: string) => {
    if (!raw) {
        return '';
    }
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T12:00:00`) : new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
        return raw;
    }
    return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }).format(parsed);
};

/** Resolves the display caption shown on a polaroid frame and read-only lightbox. */
export const displayCaptionFor = (photoCaption: string, photoTitle?: string) =>
    photoCaption.trim() || photoTitle?.trim() || 'Un recuerdo';

/** Maximum caption length shown below a polaroid frame. */
export const CAPTION_MAX = 40;
/** The wall never shows fewer cards than this; empty slots get pastel placeholders. */
export const MIN_CARDS = 12;
/** Beyond this the cards get too small to read. */
export const MAX_CARDS = 24;

export const placeholderMemories = (count = MIN_CARDS, from = 0): Memory[] =>
    Array.from({ length: count }, (_, i) => ({
        url: null,
        caption: PLACEHOLDER_CAPTIONS[(from + i) % PLACEHOLDER_CAPTIONS.length],
        date: '',
        dateLabel: ''
    }));

/**
 * The wall's cards: the manifest's memories, then persisted Neon memories, then placeholders up
 * to {@link MIN_CARDS}, capped at {@link MAX_CARDS}.
 *
 * @param manifest - Memories from `memories.json`.
 * @param remote - Persisted remote memories (e.g. Neon).
 * @returns The cards in wall order.
 */
export const mergeMemories = (manifest: Memory[], remote: Memory[]): Memory[] => {
    const cards = [...manifest, ...remote].slice(0, MAX_CARDS);
    return cards.length >= MIN_CARDS
        ? cards
        : [...cards, ...placeholderMemories(MIN_CARDS - cards.length, cards.length)];
};

/**
 * Loads `public/memories/memories.json`. A missing or broken manifest yields an empty list;
 * {@link mergeMemories} fills the wall with placeholders so the scene works before the photos
 * are added.
 */
export const loadManifest = async (): Promise<Memory[]> => {
    try {
        const response = await fetch('/memories/memories.json', { cache: 'no-cache' });
        if (!response.ok) {
            throw new Error(`memories.json: HTTP ${response.status}`);
        }
        const raw = (await response.json()) as unknown;
        if (!Array.isArray(raw)) {
            throw new Error('memories.json must be an array');
        }
        const memories = (raw as ManifestEntry[])
            .filter((entry) => entry && typeof entry === 'object')
            .map<Memory>((entry) => ({
                url: entry.file ? `/memories/${encodeURIComponent(entry.file)}` : null,
                caption: entry.caption ?? '',
                date: entry.date ?? '',
                dateLabel: formatDate(entry.date ?? '')
            }));
        if (memories.length > MAX_CARDS) {
            console.warn(`[memories] memories.json has ${memories.length} entries; only the first ${MAX_CARDS} fit`);
        }
        return memories;
    } catch (error) {
        console.warn('[memories] using placeholders:', error);
        return [];
    }
};
