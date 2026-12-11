// Offline for the kiosk: on the first visit every file is saved on the iPad; after that the page never needs the internet.
const VERSION = 'kiosk-1583715558';
const FILES = [
 "./",
 "app.js",
 "content.js",
 "index.html",
 "mall.js",
 "manifest.webmanifest",
 "photos.js",
 "style.css",
 "viewer.js",
 "assets/viewer.glb",
 "assets/mall/mall_turn.json",
 "assets/mall/mall_turn.mp4",
 "assets/photos/s1_1.jpg",
 "assets/photos/s1_1_d.png",
 "assets/photos/s1_2.jpg",
 "assets/photos/s1_2_d.png",
 "assets/photos/s1_3.jpg",
 "assets/photos/s1_3_d.png",
 "assets/photos/s2_1.jpg",
 "assets/photos/s2_1_d.png",
 "assets/photos/s2_2.jpg",
 "assets/photos/s2_2_d.png",
 "assets/photos/s2_3.jpg",
 "assets/photos/s2_3_d.png",
 "assets/photos/s3_1.jpg",
 "assets/photos/s3_1_d.png",
 "assets/photos/s3_2.jpg",
 "assets/photos/s3_2_d.png",
 "assets/photos/s3_3.jpg",
 "assets/photos/s3_3_d.png",
 "assets/photos/s4_1.jpg",
 "assets/photos/s4_1_d.png",
 "assets/photos/s4_2.jpg",
 "assets/photos/s4_2_d.png",
 "assets/photos/s4_3.jpg",
 "assets/photos/s4_3_d.png",
 "assets/photos/s5_1.jpg",
 "assets/photos/s5_1_d.png",
 "assets/photos/s5_2.jpg",
 "assets/photos/s5_2_d.png",
 "assets/photos/s5_3.jpg",
 "assets/photos/s5_3_d.png",
 "assets/today/today_s1.jpg",
 "assets/today/today_s2.jpg",
 "assets/today/today_s3.jpg",
 "assets/today/today_s4.jpg",
 "assets/today/today_s5.jpg",
 "icons/icon-180.png",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "lib/three-LICENSE",
 "lib/three.core.js",
 "lib/three.module.js",
 "lib/controls/OrbitControls.js",
 "lib/environments/RoomEnvironment.js",
 "lib/loaders/GLTFLoader.js",
 "lib/utils/BufferGeometryUtils.js",
 "lib/utils/SkeletonUtils.js"
];
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    for (const f of FILES) {
      if (await c.match(f)) continue;
      for (let k = 0; k < 3; k++) {
        try { const r = await fetch(f, { cache: 'reload' }); if (r.ok) { await c.put(f, r); break; } } catch (err) {}
      }
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html') : null);
    if (hit) return hit;
    try { return await fetch(req); } catch (err) { return new Response('offline', { status: 504 }); }
  })());
});
self.addEventListener('message', async (e) => {
  if (e.data !== 'status') return;
  const c = await caches.open(VERSION);
  let have = 0; for (const f of FILES) if (await c.match(f)) have++;
  e.source && e.source.postMessage({ type: 'status', have, total: FILES.length, version: VERSION });
});
