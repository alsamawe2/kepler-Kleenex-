const V = 'kepler-kleenex-v15';
const SHELL = ['app.js', 'rep.html', 'admin.html', './', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'img/logo.webp', 'img/fayf.webp', 'img/bag.webp', 'img/sp.webp', 'img/big.webp', 'img/ph1.webp', 'img/ph2.webp', 'img/tsA.webp', 'img/tsB.webp', 'img/tote0.webp', 'img/tote1.webp', 'img/tote2.webp'];
const FONTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    const home = url.pathname.endsWith('/') || url.pathname.endsWith('index.html');
    const key = home ? 'index.html' : req;
    e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(key, c)); } return r; })
      .catch(() => caches.match(key).then(h => h || caches.match('index.html'))));
    return;
  }
  if (url.origin === location.origin || FONTS.includes(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(req, c)); } return r; }).catch(() => hit);
      return hit || net;
    }));
  }
});
