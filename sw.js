/* Each build has its own complete, saved copy of the game. A new build downloads in full in the
   background and only then takes over, so nobody ever runs a mix of old and new files. */
const NAME = 'gouda-luck-74ae067f';
const FILES = ["./", "app.js", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "lilita.woff2", "main.js", "manifest.webmanifest", "nunito-700.woff2", "nunito-900.woff2", "shop.js", "sim.js", "sound.js", "three.min.js", "view.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('gouda-luck-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
