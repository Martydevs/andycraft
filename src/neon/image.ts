import type { AllowedImageType } from './types';
import { isAllowedImageType, MAX_DIMENSION, MAX_RAW_BYTES, MAX_UPLOAD_BYTES } from './types';

export type PreparedImage = {
    contentType: AllowedImageType;
    byteSize: number;
    sha256: string;
    /** Lowercase hex-encoded image bytes ready for `public.upload_photo`. */
    hexData: string;
    /** Optimized image blob for immediate local preview without re-fetching. */
    previewBlob: Blob;
};

export class ImageValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ImageValidationError';
    }
}

const HEX_CHARS = '0123456789abcdef';

/** Encodes raw bytes to lowercase hexadecimal without a prefix. */
export const bytesToHex = (bytes: Uint8Array): string => {
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i];
        out += HEX_CHARS[b >> 4] + HEX_CHARS[b & 0x0f];
    }
    return out;
};

/** Encodes raw bytes to PostgreSQL `bytea` hex format (`\x...`). */
export const bytesToPgHex = (bytes: Uint8Array): string => `\\x${bytesToHex(bytes)}`;

/**
 * Parses a PostgreSQL `bytea` hex string (`\x...` or raw hex) into raw bytes.
 * Throws if the input is not valid even-length hexadecimal.
 */
export const pgHexToBytes = (raw: string): Uint8Array => {
    const hex = raw.startsWith('\\x') || raw.startsWith('\\X') ? raw.slice(2) : raw;
    if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
        throw new Error('Invalid PostgreSQL bytea hex payload');
    }
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
};

/** Computes the lowercase SHA-256 hex digest of a byte array via Web Crypto. */
export const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
    const slice = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const digest = await crypto.subtle.digest('SHA-256', slice);
    return bytesToHex(new Uint8Array(digest));
};

/**
 * Decodes a stored `bytea` hex string into a validated `Blob` after verifying `contentType`
 * against the explicit image MIME allowlist.
 */
export const decodeStoredImageBlob = (
    contentType: string,
    rawHex: string,
    expectedByteSize?: number
): { blob: Blob; contentType: AllowedImageType } => {
    if (!isAllowedImageType(contentType)) {
        throw new Error(`Disallowed image MIME type: ${contentType}`);
    }
    const bytes = pgHexToBytes(rawHex);
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD_BYTES) {
        throw new Error(`Invalid image byte size: ${bytes.byteLength}`);
    }
    if (expectedByteSize !== undefined && bytes.byteLength !== expectedByteSize) {
        throw new Error(`Image byte size mismatch: expected ${expectedByteSize}, got ${bytes.byteLength}`);
    }
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return {
        blob: new Blob([copy], { type: contentType }),
        contentType
    };
};

/** Decodes a stored `bytea` hex string into a validated object URL. */
export const decodeStoredImageUrl = (contentType: string, rawHex: string, expectedByteSize?: number): string => {
    const { blob } = decodeStoredImageBlob(contentType, rawHex, expectedByteSize);
    return URL.createObjectURL(blob);
};

const canvasToBlob = (canvas: HTMLCanvasElement, mime: AllowedImageType, quality: number): Promise<Blob | null> =>
    new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), mime, quality);
    });

const drawScaled = (bitmap: ImageBitmap, maxSide: number): HTMLCanvasElement => {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new ImageValidationError('No se pudo procesar la imagen en este navegador.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas;
};

const encodeUnderLimit = async (canvas: HTMLCanvasElement): Promise<Blob | null> => {
    const attempts: readonly [AllowedImageType, number][] = [
        ['image/webp', 0.82],
        ['image/webp', 0.72],
        ['image/webp', 0.65],
        ['image/jpeg', 0.85],
        ['image/jpeg', 0.75],
        ['image/jpeg', 0.65]
    ];
    for (const [mime, quality] of attempts) {
        const blob = await canvasToBlob(canvas, mime, quality);
        if (!blob) {
            continue;
        }
        // Some browsers silently fall back to PNG when WebP encoding is unsupported.
        if (mime === 'image/webp' && blob.type !== 'image/webp') {
            continue;
        }
        if (isAllowedImageType(blob.type) && blob.size > 0 && blob.size <= MAX_UPLOAD_BYTES) {
            return blob;
        }
    }
    return null;
};

/**
 * Validates, decodes (honoring EXIF orientation), resizes to `<= 1280px`, re-encodes to
 * WebP/JPEG under 1 MiB (stripping EXIF metadata), and computes the SHA-256 hex digest.
 */
export const prepareImageForUpload = async (file: File): Promise<PreparedImage> => {
    if (!isAllowedImageType(file.type)) {
        throw new ImageValidationError('Formato no permitido. Usa fotos JPG, PNG o WebP.');
    }
    if (file.size <= 0) {
        throw new ImageValidationError('El archivo está vacío.');
    }
    if (file.size > MAX_RAW_BYTES) {
        throw new ImageValidationError('La foto supera el máximo de 15 MB antes de optimizarse.');
    }

    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
        throw new ImageValidationError('No se pudo leer la imagen. Asegúrate de que sea un archivo válido.');
    }

    try {
        if (bitmap.width <= 0 || bitmap.height <= 0) {
            throw new ImageValidationError('La imagen no tiene dimensiones válidas.');
        }

        let encoded = await encodeUnderLimit(drawScaled(bitmap, MAX_DIMENSION));
        if (!encoded) {
            encoded = await encodeUnderLimit(drawScaled(bitmap, Math.round(MAX_DIMENSION * 0.75)));
        }
        if (!encoded || !isAllowedImageType(encoded.type) || encoded.size > MAX_UPLOAD_BYTES) {
            throw new ImageValidationError('La foto es demasiado grande incluso después de comprimirla (máximo 1 MB).');
        }

        const bytes = new Uint8Array(await encoded.arrayBuffer());
        const sha256 = await sha256Hex(bytes);
        const hexData = bytesToHex(bytes);

        return {
            contentType: encoded.type,
            byteSize: bytes.byteLength,
            sha256,
            hexData,
            previewBlob: encoded
        };
    } finally {
        bitmap.close();
    }
};
