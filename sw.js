var CACHE_NAME = 'mein-backbuch-shell-v11';
var SHELL_ASSETS = [
    './',
    './index.html',
    './styles.css',
    './config.js',
    './manifest.webmanifest',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './js/data-seed.js',
    './js/sync-merge.js',
    './js/gdrive.js',
    './js/api.js',
    './js/math-baking.js',
    './js/parser.js',
    './js/importer.js',
    './js/shopping.js',
    './js/timer.js',
    './js/ui-bake-mode.js',
    './js/ui-views.js',
    './js/app.js'
];

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(CACHE_NAME).then(function (cache) {
            return cache.addAll(SHELL_ASSETS).catch(function () { });
        }).then(function () {
            return self.skipWaiting();
        })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) {
                if (k !== CACHE_NAME && k.indexOf('mein-backbuch-shell-') === 0) {
                    return caches.delete(k);
                }
            }));
        }).then(function () {
            return self.clients.claim();
        })
    );
});

self.addEventListener('fetch', function (event) {
    var req = event.request;
    if (req.method !== 'GET') return;
    var url = new URL(req.url);

    // Never cache local backend APIs, local uploaded images, or Google APIs
    if (url.pathname.indexOf('/api/') === 0 ||
        url.pathname.indexOf('/images/') === 0 ||
        url.origin !== self.location.origin) {
        return;
    }

    // Network-first for App Shell so updates arrive immediately, offline cache as fallback
    event.respondWith(
        fetch(req).then(function (networkRes) {
            if (networkRes && networkRes.ok) {
                var copy = networkRes.clone();
                caches.open(CACHE_NAME).then(function (cache) {
                    cache.put(req, copy).catch(function () { });
                });
            }
            return networkRes;
        }).catch(function () {
            return caches.match(req).then(function (cached) {
                return cached || caches.match('./index.html');
            });
        })
    );
});
