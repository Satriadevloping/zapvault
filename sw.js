/* ==================================================================
   ZAPVAULT SERVICE WORKER
   Caches the app shell so screens work offline after one online visit.
   It never touches localStorage, so wallet data survives updates.
   Bump CACHE_VERSION whenever files change.
   ================================================================== */
const CACHE_VERSION = 'v1.0.0';
const CACHE = `zapvault-shell-${CACHE_VERSION}`;
const SHELL = [
  './', './index.html', './app.webmanifest', './favicon.ico', './css/styles.css',
  './js/app.js', './js/config.js', './js/store.js', './js/money.js', './js/i18n.js', './js/ui.js',
  './js/common.js', './js/router.js', './js/chart.js', './js/pwa.js',
  './js/views/home.js', './js/views/transfer.js', './js/views/cards.js', './js/views/vault.js',
  './js/views/crypto.js', './js/views/activity.js', './js/views/settings.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png', './icons/favicon-16.png',
  './assets/wordmark.webp', './assets/z-mark.webp', './assets/vaultcoin.webp',
  './assets/bg-home.webp', './assets/bg-cards.webp', './assets/bg-vault.webp',
  './assets/card-obsidian-front.webp', './assets/card-obsidian-back.webp',
  './assets/card-amethyst-front.webp', './assets/card-amethyst-back.webp',
  './assets/card-volt-front.webp', './assets/card-volt-back.webp'
  // Campaign art (wide/portrait) is cached on first use, so a phone never downloads the desktop banner.
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('zapvault-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pages: try the network first so updates arrive, fall back to the cached shell offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); }
        return res;
      }).catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Files: cache first, then network (and remember it for next time).
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
