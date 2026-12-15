const CACHE_NAME = 'tablet-cal-shell-v33';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css?v=33',
  './css/app.css?v=33',
  './css/pet.css?v=33',
  './js/app.js?v=33',
  './js/auto-fit.js',
  './js/auto-focus.js',
  './js/api.js',
  './js/google-auth.js',
  './js/pet-overlay.js',
  './js/pet-rig-renderer.js',
  './assets/pet-rig/rig_v2.json',
  './assets/pet-rig/parts_v2/head_normal.png',
  './assets/pet-rig/parts_v2/head_happy_purr.png',
  './assets/pet-rig/parts_v2/head_sleepy.png',
  './assets/pet-rig/parts_v2/head_curious.png',
  './assets/pet-rig/parts_v2/torso.png',
  './assets/pet-rig/parts_v2/tail.png',
  './assets/pet-rig/parts_v2/leg_front_l.png',
  './assets/pet-rig/parts_v2/leg_front_r.png',
  './assets/pet-rig/parts_v2/leg_back_l.png',
  './assets/pet-rig/parts_v2/leg_back_r.png',
  './assets/pet-rig/props/box_back.png',
  './assets/pet-rig/props/box_front.png',
  './assets/pet-rig/props/wheel_ring.png',
  './assets/pet-rig/props/wheel_stand.png',
  './assets/pet-rig/props/food_bowl.png',
  './assets/pet-rig/props/water_bowl.png',
  './assets/pet-rig/props/feather_wand.png',
  './assets/pet/gifs/groom_lick.gif',
  './assets/pet/gifs/sleep_curl.gif',
  './assets/pet/gifs/plush.gif',
  './assets/pet/gifs/catnip.gif',
  './assets/pet/gifs/glass_walk.gif',
  './assets/pet/gifs/glass_tap.gif',
  './assets/pet/gifs/glass_walk_back.gif',
  './assets/pet/sprites/yarn_ball.webp',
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
