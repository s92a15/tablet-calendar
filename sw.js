const CACHE_NAME = 'tablet-cal-shell-v49';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css?v=49',
  './css/app.css?v=49',
  './css/pet.css?v=49',
  './js/app.js?v=49',
  './js/auto-fit.js',
  './js/auto-focus.js',
  './js/api.js?v=49',
  './js/google-auth.js?v=49',
  './js/pet-overlay.js',
  './assets/pet/anim/idle_sit.webp',
  './assets/pet/anim/walk.webp',
  './assets/pet/anim/doze_nod.webp',
  './assets/pet/anim/sleep_curl.webp',
  './assets/pet/anim/groom_lick.webp',
  './assets/pet/anim/jump_up.webp',
  './assets/pet/anim/fall_down.webp',
  './assets/pet/anim/pounce_bat.webp',
  './assets/pet/anim/eat.webp',
  './assets/pet/anim/drink.webp',
  './assets/pet/anim/box.webp',
  './assets/pet/anim/wheel.webp',
  './assets/pet/anim/plush.webp',
  './assets/pet/anim/wand.webp',
  './assets/pet/anim/catnip.webp',
  './assets/pet/anim/glass_walk.webp',
  './assets/pet/anim/glass_tap.webp',
  './assets/pet/anim/glass_walk_back.webp',
  './assets/pet/sprites/yarn_ball.webp',
  './assets/bg/watercolor_study.webp',
  './js/pet-physics.js',
  './js/pet-scenarios.js',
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
