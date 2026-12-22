// Keeps the phone app working without internet. The network comes first, the saved copy is the fallback.
// Raise CACHE when a file in the list is added or renamed.
const CACHE = 'msphone-2';
const FILES = [
  '/ms-arm/', '/ms-arm/app.js', '/ms-arm/anim.js', '/ms-arm/style.css', '/ms-arm/words.js', '/ms-arm/login.js', '/ms-arm/hero.webp', '/ms-arm/app.webmanifest', '/arm-login.txt',
  '/arm-studio-model.js', '/arm-build.js', '/files/ms-parts.bin',
  '/vendor/three/three.module.min.js', '/vendor/three/addons/controls/OrbitControls.js',
  '/vendor/three/addons/environments/RoomEnvironment.js', '/vendor/three/addons/geometries/RoundedBoxGeometry.js',
  '/fonts/montserrat-latin-var.woff2', '/vendor/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2',
  '/vendor/fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2', '/images/arm/icon-192.png'
];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'no-cache'})))).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('msphone-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const path = u.pathname === '/ms-arm/index.html' ? '/ms-arm/' : u.pathname;
  if (!FILES.includes(path)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(path);
    const net = fetch(e.request).then(r => { if (r.ok) cache.put(path, r.clone()); return r; });
    if (!saved) return net;
    net.catch(() => {});
    return Promise.race([net.then(r => r.ok ? r : saved), new Promise(k => setTimeout(k, 4000, saved))]).catch(() => saved);
  })());
});
