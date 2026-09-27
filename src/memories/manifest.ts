export type Memory = {
    /** Image URL, or null for a placeholder card. */
    url: string | null;
    caption: string;
    /** Raw date string from the manifest. */
    date: string;
    /** Human date in Spanish, e.g. "14 de febrero de 2024". */
    dateLabel: string;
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

const formatDate = (raw: string) => {
    if (!raw) {
        return '';
    }
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T12:00:00`) : new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
        return raw;
    }
    return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }).format(parsed);
};

export const placeholderMemories = (count = 12): Memory[] =>
    Array.from({ length: count }, (_, i) => ({
        url: null,
        caption: PLACEHOLDER_CAPTIONS[i % PLACEHOLDER_CAPTIONS.length],
        date: '',
        dateLabel: ''
    }));

/**
 * Loads `public/memories/memories.json`. A missing or empty manifest yields pastel placeholder
 * cards so the scene still works before the photos are added.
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
        if (memories.length === 0) {
            return placeholderMemories();
        }
        return memories;
    } catch (error) {
        console.warn('[memories] using placeholders:', error);
        return placeholderMemories();
    }
};
