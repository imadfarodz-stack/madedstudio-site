// Opens the phone app from the saved copy, at once and without internet, and fetches changes in the background.
// Raise CACHE with every update: the open app then offers the new version. Only the password file asks the network first.
const CACHE = 'msphone-23';
const FILES = [
  '/ms-arm/', '/ms-arm/app.js', '/ms-arm/anim.js', '/ms-arm/native.js', '/ms-arm/hand-worker.js', '/ms-arm/light.js', '/ms-arm/bake.js', '/ms-arm/arm-light.bin', '/ms-arm/style.css', '/ms-arm/words.js', '/ms-arm/login.js', '/ms-arm/hero.webp', '/ms-arm/app.webmanifest', '/arm-login.txt',
  '/vendor/qrcode/qrcode.js', '/arm-studio-model.js', '/arm-hand.js', '/arm-hand-worker.js', '/arm-build.js', '/files/ms-parts.bin',
  '/vendor/three/three.module.min.js', '/vendor/three/addons/controls/OrbitControls.js',
  '/vendor/three/addons/environments/RoomEnvironment.js', '/vendor/three/addons/geometries/RoundedBoxGeometry.js',
  '/fonts/montserrat-latin-var.woff2', '/vendor/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2',
  '/vendor/fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2', '/images/arm/icon-192.png'
];
// The hand tracking files (17 MB) never change under these names. They are kept the first time they are used, for both apps.
const HAND = /^\/vendor\/hand\//;
const keptHand = async req => { const c = await caches.open('hand-1'), k = new URL(req.url).pathname, s = await c.match(k); if (s) return s; const r = await fetch(req); if (r.ok) c.put(k, r.clone()); return r; };
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'no-cache'})))).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('msphone-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (HAND.test(u.pathname)) { e.respondWith(keptHand(e.request)); return; }
  const path = u.pathname === '/ms-arm/index.html' ? '/ms-arm/' : u.pathname;
  if (!FILES.includes(path)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(path);
    const net = fetch(e.request, {cache: 'no-cache'}).then(r => { if (r.ok) cache.put(path, r.clone()); return r; });
    if (!saved) return net;
    if (path !== '/arm-login.txt') { e.waitUntil(net.catch(() => {})); return saved; }
    return Promise.race([net.then(r => r.ok ? r : saved), new Promise(k => setTimeout(k, 4000, saved))]).catch(() => saved);
  })());
});
