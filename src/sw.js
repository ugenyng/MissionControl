// Offline copy of the web app. A test checks that the version matches
// package.json and that every file of the app is listed.
const CACHE = 'mission-control-6.0.0';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './icons.js',
  './dates.js',
  './state.js',
  './text.js',
  './core.js',
  './themes.js',
  './sync-engine.js',
  './sync.js',
  './views-overview.js',
  './views-tasks.js',
  './views-finances.js',
  './views-content.js',
  './app.js',
  './sw-register.js',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  // `reload` skips the browser cache: a release never mixes old and new files.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => /^(mc-|mission-control-)/.test(k) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Only files of the app come from the cache. Requests to GitHub and
// anything else go straight to the network and are never stored.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
