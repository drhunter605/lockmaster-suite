const CACHE_NAME = 'ji-lockmaster-v14';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/j_or_joe.webp',
  '/games/flappy-diver.js',
  '/games/frogger.js',
  '/games/whack.js',
  '/games/invaders.js',
  '/games/packer.js',
  '/games/retiring.js',
  '/games/nightshift.js',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/lockmaster_bg.webp',
  '/assets/lockmaster_char.webp',
  '/assets/lockmaster_walk.webp',
  '/assets/drip_pan.webp',
  '/assets/boxing_arena.webp',
  '/assets/boxing_boss.webp',
  '/assets/boss_windup.webp',
  '/assets/boss_hit.webp',
  '/assets/boxing_player.webp',
  '/assets/player_punch.webp',
  '/assets/kart_yellow.webp',
  '/assets/kart_red.webp',
  '/assets/kart_silver.webp',
  '/assets/meeting_pc.webp',
  '/assets/meeting_landline.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/')) return;
  const isAsset = url.pathname.startsWith('/assets/');
  if (isAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const net = fetch(event.request).then((resp) => {
          if (resp && resp.status === 200 && resp.type === 'basic') {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return resp;
        }).catch(() => cached);
        return cached || net;
      })
    );
    return;
  }
  // Network-first for HTML & JS so game updates always load immediately
  event.respondWith(
    fetch(event.request)
      .then((resp) => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return resp;
      })
      .catch(() => caches.match(event.request))
  );
});
