const CACHE_NAME = 'tablet-cal-shell-v26';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css?v=26',
  './css/app.css?v=26',
  './css/pet.css?v=26',
  './js/app.js?v=26',
  './js/auto-fit.js',
  './js/auto-focus.js',
  './js/api.js',
  './js/google-auth.js',
  './js/pet-overlay.js',
  './js/pet-physics.js',
  './js/pet-scenarios.js',
  './js/pet-rig-data.js',
  './js/pet-props.js',
  './js/pet-rig-renderer.js',
  './js/pet-brain.js',
  './js/store.js',
  './js/timetable-engine.js',
  './js/ui-helpers.js',
  './js/views/today.js',
  './js/views/calendar.js',
  './js/views/timetable.js',
  './js/views/tasks.js',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        SHELL_ASSETS.map((url) =>
          fetch(url, { cache: 'reload' }).then((res) => {
            if (res && res.ok) return cache.put(url, res);
          })
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  if (event.request.method !== 'GET') {
    return;
  }

  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
