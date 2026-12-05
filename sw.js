const CACHE = 'mushafi-v26';
const SHELL = ['icons/icon-192.png', 'icons/icon-512.png', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});

// أول ما النسخة الجديدة تمسك، نمسح كل كاشات التطبيق القديمة ونعيد تحميل أي صفحة مفتوحة مرة واحدة
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.indexOf('mushafi-') === 0 && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      try { await c.navigate(c.url); } catch (err) {}
    }
  })());
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // صوت الآيات والإذاعة والمواقيت: من الشبكة دايمًا
  if (url.hostname !== location.hostname) return;
  // الصفحة والبيانات والمانيفست: من الشبكة الأول دايمًا (no-store) علشان أي تحديث يوصل فورًا
  const isFresh = e.request.mode === 'navigate' ||
    url.pathname.endsWith('index.html') || url.pathname.endsWith('/') ||
    url.pathname.endsWith('data.json') || url.pathname.endsWith('manifest.webmanifest') ||
    url.pathname.endsWith('sw.js');
  if (isFresh) {
    e.respondWith(
      fetch(e.request, { cache: 'no-store' }).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(e.request).then(hit => hit || caches.match('index.html')))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
