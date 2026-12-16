const CACHE_NAME = 'ji-lockmaster-v3';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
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
  if (new URL(event.request.url).pathname.startsWith('/api/')) return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((resp) => {
          if (resp && resp.status === 200 && resp.type === 'basic') {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return resp;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
