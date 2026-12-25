const CACHE_NAME = 'andycraft-v1';

const APP_SHELL = [
    '/',
    '/index.html',
    '/manifest.webmanifest',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/icon-maskable-512.png',
    '/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        self.caches
            .open(CACHE_NAME)
            .then((cache) => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        self.caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key.startsWith('andycraft-') && key !== CACHE_NAME)
                        .map((key) => self.caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

const isImmutableAsset = (pathname) =>
    pathname.startsWith('/assets/') || pathname.startsWith('/ammo/') || pathname.startsWith('/icons/');

const putInCache = async (request, response) => {
    if (!response || response.status !== 200 || response.type !== 'basic') {
        return response;
    }
    const cache = await self.caches.open(CACHE_NAME);
    cache.put(request, response.clone());
    return response;
};

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') {
        return;
    }

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) {
        return;
    }

    if (request.mode === 'navigate') {
        event.respondWith(
            self
                .fetch(request)
                .then((response) => putInCache(request, response))
                .catch(
                    async () =>
                        (await self.caches.match(request)) ||
                        (await self.caches.match('/index.html')) ||
                        (await self.caches.match('/'))
                )
        );
        return;
    }

    if (isImmutableAsset(url.pathname)) {
        event.respondWith(
            self.caches
                .match(request)
                .then((cached) => cached || self.fetch(request).then((response) => putInCache(request, response)))
        );
        return;
    }

    event.respondWith(
        self
            .fetch(request)
            .then((response) => putInCache(request, response))
            .catch(() => self.caches.match(request))
    );
});
