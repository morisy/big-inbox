/**
 * Service Worker for Open Inbox
 * Provides offline caching for chunks and static assets
 */

const CACHE_VERSION = 'v1';
const STATIC_CACHE = `open-inbox-static-${CACHE_VERSION}`;
const CHUNK_CACHE = `open-inbox-chunks-${CACHE_VERSION}`;

// Static assets to cache on install
const STATIC_ASSETS = [
    './',
    './index.html',
    './collections.html',
    './js/chunk-loader.js',
    'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/sql-wasm.js',
    'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/sql-wasm.wasm',
    'https://cdnjs.cloudflare.com/ajax/libs/pako/2.1.0/pako.min.js',
    'https://cdn.jsdelivr.net/npm/flexsearch@0.7.43/dist/flexsearch.bundle.min.js'
];

// Install event - cache static assets
self.addEventListener('install', (event) => {
    console.log('[SW] Installing service worker...');
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then((cache) => {
                console.log('[SW] Caching static assets');
                return cache.addAll(STATIC_ASSETS);
            })
            .then(() => {
                console.log('[SW] Static assets cached');
                return self.skipWaiting();
            })
            .catch((error) => {
                console.error('[SW] Failed to cache static assets:', error);
            })
    );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
    console.log('[SW] Activating service worker...');
    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames
                        .filter((name) => {
                            return name.startsWith('open-inbox-') &&
                                   name !== STATIC_CACHE &&
                                   name !== CHUNK_CACHE;
                        })
                        .map((name) => {
                            console.log('[SW] Deleting old cache:', name);
                            return caches.delete(name);
                        })
                );
            })
            .then(() => {
                console.log('[SW] Old caches cleaned');
                return self.clients.claim();
            })
    );
});

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // Handle chunk requests (content/*.json.gz or content/*.json)
    if (url.pathname.includes('/content/') &&
        (url.pathname.endsWith('.json') || url.pathname.endsWith('.json.gz'))) {
        event.respondWith(handleChunkRequest(event.request));
        return;
    }

    // Handle database requests
    if (url.pathname.includes('/databases/') &&
        (url.pathname.endsWith('.db') || url.pathname.endsWith('.json'))) {
        event.respondWith(handleDatabaseRequest(event.request));
        return;
    }

    // Handle static assets
    event.respondWith(handleStaticRequest(event.request));
});

// Handle chunk requests with cache-first strategy
async function handleChunkRequest(request) {
    const cache = await caches.open(CHUNK_CACHE);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
        console.log('[SW] Serving chunk from cache:', request.url);
        return cachedResponse;
    }

    try {
        const networkResponse = await fetch(request);

        if (networkResponse.ok) {
            // Clone and cache the response
            const responseToCache = networkResponse.clone();
            cache.put(request, responseToCache);
            console.log('[SW] Cached chunk:', request.url);
        }

        return networkResponse;
    } catch (error) {
        console.error('[SW] Failed to fetch chunk:', request.url, error);
        throw error;
    }
}

// Handle database requests with cache-first strategy
async function handleDatabaseRequest(request) {
    const cache = await caches.open(CHUNK_CACHE);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
        console.log('[SW] Serving database from cache:', request.url);
        return cachedResponse;
    }

    try {
        const networkResponse = await fetch(request);

        if (networkResponse.ok) {
            const responseToCache = networkResponse.clone();
            cache.put(request, responseToCache);
            console.log('[SW] Cached database:', request.url);
        }

        return networkResponse;
    } catch (error) {
        console.error('[SW] Failed to fetch database:', request.url, error);
        throw error;
    }
}

// Handle static requests with stale-while-revalidate strategy
async function handleStaticRequest(request) {
    const cache = await caches.open(STATIC_CACHE);
    const cachedResponse = await cache.match(request);

    // Return cached version immediately if available
    if (cachedResponse) {
        // Revalidate in background
        fetch(request)
            .then((networkResponse) => {
                if (networkResponse.ok) {
                    cache.put(request, networkResponse);
                }
            })
            .catch(() => {
                // Ignore network errors during revalidation
            });

        return cachedResponse;
    }

    // No cache, try network
    try {
        const networkResponse = await fetch(request);

        if (networkResponse.ok) {
            const responseToCache = networkResponse.clone();
            cache.put(request, responseToCache);
        }

        return networkResponse;
    } catch (error) {
        console.error('[SW] Failed to fetch:', request.url, error);
        throw error;
    }
}

// Handle messages from the main thread
self.addEventListener('message', (event) => {
    if (event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }

    if (event.data.type === 'CLEAR_CHUNK_CACHE') {
        caches.delete(CHUNK_CACHE).then(() => {
            console.log('[SW] Chunk cache cleared');
            event.ports[0].postMessage({ success: true });
        });
    }

    if (event.data.type === 'GET_CACHE_SIZE') {
        getCacheSize().then((size) => {
            event.ports[0].postMessage({ size });
        });
    }
});

// Calculate total cache size
async function getCacheSize() {
    const cacheNames = await caches.keys();
    let totalSize = 0;

    for (const name of cacheNames) {
        if (!name.startsWith('open-inbox-')) continue;

        const cache = await caches.open(name);
        const keys = await cache.keys();

        for (const request of keys) {
            const response = await cache.match(request);
            if (response) {
                const blob = await response.clone().blob();
                totalSize += blob.size;
            }
        }
    }

    return totalSize;
}
