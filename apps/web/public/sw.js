/*
 * Service worker de Reactmon: lo justo para poder instalarla como app y que abra rápido.
 * - Páginas: primero la red (siempre la última versión); sin conexión, la última guardada.
 * - /assets/ (con hash en el nombre, no cambian): de la caché si están.
 * - Resto de archivos propios (imágenes, iconos): de la caché y se actualizan por detrás.
 * La API y el socket van a otro dominio y no se tocan; tampoco nada de otros dominios.
 * Al cambiar VERSION se borran las cachés anteriores.
 */
const VERSION = 'v1';
const CACHE = `reactmon-${VERSION}`;

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['/', '/manifest.webmanifest'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k.startsWith('reactmon-') && k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

const put = async (request, response) => {
    if (response.ok && response.type === 'basic') {
        const cache = await caches.open(CACHE);
        await cache.put(request, response.clone());
    }
    return response;
};

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return;

    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).then((r) => put('/', r)).catch(() => caches.match('/')));
        return;
    }
    if (url.pathname.startsWith('/assets/')) {
        event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((r) => put(request, r))));
        return;
    }
    event.respondWith(caches.match(request).then((hit) => {
        const fresh = fetch(request).then((r) => put(request, r)).catch(() => hit);
        return hit || fresh;
    }));
});
