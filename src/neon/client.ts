import { createClient } from '@neondatabase/neon-js';

import type { Database } from './types';

export type NeonConfig = {
    authUrl: string;
    dataApiUrl: string;
};

export type NeonConfigResult = { ok: true; config: NeonConfig } | { ok: false; reason: string };

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const validateEndpointUrl = (raw: string | undefined): string | null => {
    const trimmed = raw?.trim() ?? '';
    if (!trimmed) {
        return null;
    }
    let parsed: URL;
    try {
        parsed = new URL(trimmed);
    } catch {
        return null;
    }
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
        return null;
    }
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp = parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname);
    if (!isHttps && !isLocalHttp) {
        return null;
    }
    return parsed.toString().replace(/\/+$/, '');
};

/**
 * Reads and validates the public Neon Auth and Data API URLs from Vite environment variables.
 * Never reads or expects database credentials or secret keys.
 */
export const getNeonConfig = (): NeonConfigResult => {
    const rawAuth = import.meta.env.VITE_NEON_AUTH_URL;
    const rawDataApi = import.meta.env.VITE_NEON_DATA_API_URL;
    if (!rawAuth?.trim() || !rawDataApi?.trim()) {
        return {
            ok: false,
            reason: 'Faltan VITE_NEON_AUTH_URL o VITE_NEON_DATA_API_URL en la configuración.'
        };
    }

    const authUrl = validateEndpointUrl(rawAuth);
    const dataApiUrl = validateEndpointUrl(rawDataApi);
    if (!authUrl || !dataApiUrl) {
        return {
            ok: false,
            reason: 'Las URLs de Neon deben usar HTTPS válido (o http://localhost en desarrollo).'
        };
    }

    return { ok: true, config: { authUrl, dataApiUrl } };
};

export type CreateNeonClientOptions = {
    /**
     * When true (default), requests use an anonymous Neon Auth JWT when no user session exists.
     */
    allowAnonymous?: boolean;
};

const instantiateClient = (config: NeonConfig, allowAnonymous: boolean) =>
    createClient<Database>({
        auth: {
            url: config.authUrl,
            allowAnonymous
        },
        dataApi: {
            url: config.dataApiUrl
        }
    });

export type NeonDatabaseClient = ReturnType<typeof instantiateClient>;

/**
 * Creates a typed `@neondatabase/neon-js` client if Neon env vars are validly configured, or
 * returns `null` when unconfigured/invalid.
 */
export const createNeonClient = (options: CreateNeonClientOptions = {}): NeonDatabaseClient | null => {
    const result = getNeonConfig();
    if (!result.ok) {
        return null;
    }
    return instantiateClient(result.config, options.allowAnonymous ?? true);
};
