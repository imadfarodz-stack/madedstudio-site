// Keeps MS ARM Studio working without internet. The network always comes first,
// so a new release shows up on the next load; the saved copy is the fallback.
const CACHE = 'arm-38';
const FILES = [
  '/arm-studio', '/arm-mini.html', '/arm.enc', '/arm-talk.enc', '/arm-studio-model.js', '/images/arm/in-lab-d.webp', '/images/arm/app-drive.webp', '/arm-login.txt', '/images/arm/hero.webp', '/images/arm/film.webp', '/arm-go.js', '/arm-math.js', '/arm-valid.js', '/arm-build.js', '/arm-anim.js', '/arm-fx.js', '/arm-hand.js', '/arm-hand-worker.js', '/files/ms-parts.bin', '/arm.webmanifest', '/images/arm/icon-192.png',
  '/images/arm/ui/sort.webp', '/images/arm/ui/hand.webp', '/images/arm/ui/build.webp', '/fonts/montserrat-latin-var.woff2',
  '/vendor/three/three.module.min.js',
  '/vendor/three/addons/controls/OrbitControls.js',
  '/vendor/three/addons/environments/RoomEnvironment.js',
  '/vendor/three/addons/geometries/RoundedBoxGeometry.js',
  '/vendor/fonts/plex.css',
  '/vendor/fonts/ibm-plex-mono-latin-400-normal.woff2',
  '/vendor/fonts/ibm-plex-mono-latin-500-normal.woff2',
  '/vendor/fonts/ibm-plex-sans-latin-400-normal.woff2',
  '/vendor/fonts/ibm-plex-sans-latin-500-normal.woff2',
  '/vendor/fonts/ibm-plex-sans-latin-600-normal.woff2',
  '/vendor/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2',
  '/vendor/fonts/ibm-plex-sans-arabic-arabic-500-normal.woff2',
  '/vendor/fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2',
  '/vendor/katex/katex.min.css', '/vendor/katex/katex.min.js',
  '/vendor/katex/fonts/KaTeX_AMS-Regular.woff2',
  '/vendor/katex/fonts/KaTeX_Main-Bold.woff2',
  '/vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2',
  '/vendor/katex/fonts/KaTeX_Main-Italic.woff2',
  '/vendor/katex/fonts/KaTeX_Main-Regular.woff2',
  '/vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2',
  '/vendor/katex/fonts/KaTeX_Math-Italic.woff2',
  '/vendor/katex/fonts/KaTeX_Size1-Regular.woff2',
  '/vendor/katex/fonts/KaTeX_Size2-Regular.woff2',
  '/vendor/katex/fonts/KaTeX_Size3-Regular.woff2',
  '/vendor/katex/fonts/KaTeX_Size4-Regular.woff2',
  '/files/ms_arm.ino',
  '/files/uno/avr8js.js', '/files/uno/uno-worker.js',
  '/files/uno/ms_arm.hex',
  '/files/i18n/fr.json', '/files/i18n/ar.json'
];

// The hand tracking files (17 MB) never change under these names. They are kept the first time they are used, for both apps.
const HAND = /^\/vendor\/hand\//;
const keptHand = async req => { const c = await caches.open('hand-1'), k = new URL(req.url).pathname, s = await c.match(k); if (s) return s; const r = await fetch(req); if (r.ok) c.put(k, r.clone()); return r; };

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'no-cache'})))).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('arm-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('message', e => { if (e.data === 'arm-ready?') e.source.postMessage('arm-ready'); });

// a slow network gives way to the saved copy after a few seconds
async function fresh(req, key) {
  const cache = await caches.open(CACHE), saved = await cache.match(key);
  const net = fetch(req).then(r => { if (r.ok) cache.put(key, r.clone()); return r; });
  if (!saved) return net;
  net.catch(() => {});
  return Promise.race([net.then(r => r.ok ? r : saved), new Promise(k => setTimeout(k, 4000, saved))]).catch(() => saved);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (HAND.test(u.pathname)) { e.respondWith(keptHand(e.request)); return; }
  // /arm is the landing page. It needs the internet; without it, the saved studio opens instead.
  if (/^\/arm(\.html)?$/.test(u.pathname)) { if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => Response.redirect('/arm-studio' + u.search))); return; }
  const path = u.pathname === '/arm-studio.html' ? '/arm-studio' : u.pathname;
  if (FILES.includes(path)) e.respondWith(fresh(e.request, path));
});
