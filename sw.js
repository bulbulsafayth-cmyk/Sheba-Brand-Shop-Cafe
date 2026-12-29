// Sheba Brand Shop Cafe — Service Worker v4.61
// পেজ (index.html) সবসময় আগে ইন্টারনেট থেকে আনে, তাই নতুন ভার্সন আপলোড করলেই ফোনে নতুনটা চলে আসে।
// ইন্টারনেট না থাকলে শেষ ক্যাশ-করা পেজ দেখায়। ডেটা (Supabase) কখনো ক্যাশ হয় না।
const CACHE = 'sanguine-shell-v4.61';
const SHELL = ['./', './index.html', './manifest.webmanifest', './brandshop-icon.svg', './brandshop-icon-maskable.svg', './sanguine-icon.svg', './sanguine-icon-maskable.svg'];

self.addEventListener('install', e => {
  // v4.53 force update: do not take over automatically. The page shows
  // a blocking "New version available" screen and only sends
  // SKIP_WAITING when the user taps Update Now.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Supabase বা অন্য কোনো বাইরের API — কখনো ক্যাশ নয়
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('supabase.in')) return;

  const sameOrigin = url.origin === self.location.origin;
  const isCdnScript = /(^|\.)(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)$/.test(url.hostname);
  if (!sameOrigin && !isCdnScript) return;

  // v4.53 hang fix: update-check reads are network-only and never cached
  // (each check used to cache another full copy of index.html).
  if (url.searchParams.has('update-check') || url.searchParams.has('v') || url.pathname.endsWith('/version.json')) { e.respondWith(fetch(req)); return; }
  const isPage = req.mode === 'navigate' || /\/index\.html$/.test(url.pathname) || url.pathname.endsWith('/');
  if (!isPage) {
    // Icons, manifest and CDN libraries: cache-first (they only change
    // with a new service worker), so startup does not wait on network.
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
        return res;
      }))
    );
    return;
  }
  // Page: network-first so a new version loads at once — but with a hard
  // 4.5s timeout (v4.61 mobile): a hanging network used to leave managers on an
  // endless loading screen. On timeout/offline the cached page opens and
  // the in-app force-update check still brings the new version.
  e.respondWith(
    Promise.race([
      fetch(req),
      new Promise((_, reject) => setTimeout(() => reject(new Error('page fetch timeout')), 4500))
    ])
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match('./index.html').then(hit => hit || fetch(req)))
  );
});
