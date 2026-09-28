import type { Memory } from './manifest';
import { formatDate } from './manifest';

export type Upload = {
    id: number;
    name: string;
    /** Object URL of the file; serves both the wall loader and the thumbnails. */
    url: string;
    caption: string;
    /** `AAAA-MM-DD` from the file's modification time. */
    date: string;
};

/**
 * Where photos added from the menu live. The session store keeps them in memory until the page
 * reloads; a backend store can implement the same shape later (upload on `add`, list on
 * start-up).
 */
export type MemoryStore = {
    readonly items: readonly Upload[];
    /** Space left before the wall is full. */
    readonly remaining: number;
    /**
     * Adds image files, skipping non-images and anything past the limit.
     *
     * @returns How many were added.
     */
    add(files: Iterable<File>): number;
    remove(id: number): void;
    setCaption(id: number, caption: string): void;
    /** The uploads as wall memories, in upload order. */
    memories(): Memory[];
};

export const CAPTION_MAX = 40;

const isoDate = (ms: number) => {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Keeps uploaded photos for this session only.
 *
 * @param capacity - How many uploads fit (the wall's free cards).
 * @returns The store.
 */
export const createSessionStore = (capacity: () => number): MemoryStore => {
    const items: Upload[] = [];
    let nextId = 1;

    return {
        get items() {
            return items;
        },
        get remaining() {
            return Math.max(0, capacity() - items.length);
        },
        add(files) {
            let added = 0;
            for (const file of files) {
                if (!file.type.startsWith('image/') || items.length >= capacity()) {
                    continue;
                }
                items.push({
                    id: nextId++,
                    name: file.name,
                    url: URL.createObjectURL(file),
                    caption: '',
                    date: isoDate(file.lastModified || Date.now())
                });
                added++;
            }
            return added;
        },
        remove(id) {
            const i = items.findIndex((item) => item.id === id);
            if (i >= 0) {
                URL.revokeObjectURL(items[i].url);
                items.splice(i, 1);
            }
        },
        setCaption(id, caption) {
            const item = items.find((it) => it.id === id);
            if (item) {
                item.caption = caption.slice(0, CAPTION_MAX);
            }
        },
        memories() {
            return items.map((item) => ({
                url: item.url,
                caption: item.caption || 'Un recuerdo',
                date: item.date,
                dateLabel: formatDate(item.date)
            }));
        }
    };
};
