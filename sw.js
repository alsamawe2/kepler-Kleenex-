const V = 'kepler-kleenex-v35';
const SHELL = ['index.html', 'rep.html', 'admin.html', 'app.css?v=35', 'app.js?v=35', 'manifest.json', 'icon-192.png', 'apple-touch-icon.png', 'fonts/readex-ar.woff2', 'fonts/readex-la.woff2',
  ...['logo', 'fayf', 'bag', 'sp', 'big', 'ph1', 'ph2', 'tsA', 'tsB', 'tote0', 'tote1', 'tote2'].map(n => `img/${n}.webp`)];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// الصفحات: الشبكة أولاً ثم الكاش. باقي ملفات الموقع: الكاش أولاً (رقم V و?v= يتغير مع كل نشر)
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const page = req.mode === 'navigate';
  const key = page ? url.pathname.split('/').pop() || 'index.html' : req;
  const net = () => fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(key, c)); } return r; });
  if (page) e.respondWith(net().catch(() => caches.match(key).then(h => h || caches.match('index.html'))));
  else if (!url.searchParams.has('t')) e.respondWith(caches.match(req).then(h => h || net()));
});

// إشعار الطلب الجديد من الدالة push
self.addEventListener('push', e => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(d.title || 'كيبلر', { body: d.body, icon: 'icon-192.png', tag: 'kk-order', data: { url: d.url || './admin.html' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data.url));
});
