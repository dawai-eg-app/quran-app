/* عامل خدمة مؤقت لنسخة الجذر.
   التطبيق بقى في /mushaf/ والجذر بيحوّل عليه، فالعامل ده بيمسح كاشات النسخة القديمة
   اللي باسم mushafi-* بس، وبيلغي تسجيل نفسه. مش بيمس أي كاش تاني على نفس النطاق. */
self.addEventListener('install', () => { self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => k.indexOf('mushafi-') === 0).map(k => caches.delete(k)));
    } catch (err) {}
    try { await self.clients.claim(); } catch (err) {}
    const target = new URL('mushaf/', self.registration.scope).href;
    try {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of list) {
        try { if (c.url.indexOf('/mushaf/') === -1) await c.navigate(target); } catch (err) {}
      }
    } catch (err) {}
    try { await self.registration.unregister(); } catch (err) {}
  })());
});

self.addEventListener('fetch', () => {});
