/// <reference types="vite/client" />

/* eslint-disable @typescript-eslint/consistent-type-definitions */
interface ImportMetaEnv {
    readonly VITE_NEON_AUTH_URL?: string;
    readonly VITE_NEON_DATA_API_URL?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
/* eslint-enable @typescript-eslint/consistent-type-definitions */
