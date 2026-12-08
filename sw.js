// Karaoke Wolf service worker: makes the app work offline and installable.
//
// App files are fetched network-first, so a fresh deploy shows up right away
// when you're online, and the cached copy is used when you're not. The deploy
// workflow stamps CACHE with the build number so old caches get cleaned up.

const CACHE = 'karaoke-wolf-dev';
const FONT_CACHE = 'karaoke-wolf-fonts';
const CORE = [
  './',
  'index.html',
  'css/style.css',
  'js/version.js',
  'js/songs.js',
  'js/audio.js',
  'js/pitch.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Google Fonts: the font files never change, the CSS rarely does.
  if (url.hostname === 'fonts.gstatic.com' || url.hostname === 'fonts.googleapis.com') {
    e.respondWith(
      caches.open(FONT_CACHE).then(async (c) => {
        const hit = await c.match(req);
        const fresh = fetch(req).then((res) => {
          if (res.ok || res.type === 'opaque') c.put(req, res.clone());
          return res;
        }).catch(() => hit);
        return hit || fresh;
      }),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          // store without the ?b= cache-buster so offline lookups still match
          caches.open(CACHE).then((c) => c.put(url.origin + url.pathname, copy));
        }
        return res;
      })
      .catch(async () => {
        const c = await caches.open(CACHE);
        const hit = (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await c.match('./') || await c.match('index.html') : null);
        return hit || Response.error();
      }),
  );
});
