const VERSION = '1796813648';
const CACHE = 'mushaf-' + VERSION;
// كاش الأوفلاين منفصل تماماً: مش بيتمسح مع تحديث التطبيق، وبيتحدّث بس بزرار «تحديث البيانات»
const OFF = 'mushaf-offline-v1';
const SCOPE = self.registration.scope;

// الصفحة الأساسية + الملفات الثابتة + البيانات (عشان المصحف والتفسير يشتغلوا أوفلاين)
const SHELL = ['index.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/icon-180.png',
  'fonts/UthmanicHafs1Ver18.woff2', 'fonts/AmiriQuran.woff2'];
const DATA = ['data.json', 'tafsir.json', 'tafsir2.json', 'azkar.json', 'topics.json', 'links.json', 'stories.json'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const urls = SHELL.concat(DATA);
    await Promise.allSettled(urls.map(u => c.add(new Request(u, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

// أي نسخة جديدة تمسك: امسح كل الكاشات القديمة (بما فيها mushafi-* القديمة) واستلم الصفحات المفتوحة
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // المسح محصور في كاشات التطبيق ده بس (mushaf-*) — التطبيقات التانية على نفس الأصل مش بتتأثر
    await Promise.all(keys
      .filter(k => k !== CACHE && k !== OFF && !k.startsWith('mushaf-offline-') &&
        (k.startsWith('mushaf-') || k.startsWith('mushafi-')))
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

function inScope(url) {
  return url.origin === location.origin && url.pathname.indexOf(new URL(SCOPE).pathname) === 0;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (!inScope(url)) return;   // ما يتدخلش في mushaf2 ولا أي مسار تاني

  // طلبات التحميل الأوفلاين بتيجي بـ raw=1: دي لازم تروح للشبكة على طول،
  // من غير كاش الأوفلاين ولا كاش التطبيق (وإلا الملف القديم هو اللي يرجع)
  if (url.searchParams.has('raw')) {
    e.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  // المانيفست: من الشبكة الأول دايماً — لو اتخد من الكاش، التطبيق مايشوفش التحديث أبداً
  if (url.pathname.endsWith('offline-manifest.json')) {
    e.respondWith((async () => {
      try { return await fetch(req, { cache: 'no-store' }); }
      catch (err) {
        const off = await caches.open(OFF);
        const hit = await off.match(req, { ignoreSearch: true });
        if (hit) return hit;
        throw err;
      }
    })());
    return;
  }

  const isPage = req.mode === 'navigate' || /\/$/.test(url.pathname) || /\.html$/.test(url.pathname);

  if (isPage) {
    // الصفحة: من الشبكة الأول، ولو مفيش نت نرجّع النسخة المتخزنة من كاش التطبيق بس
    // (مش كاش الأوفلاين — عشان ما نرجعش شلّ قديم)
    e.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.ok) {
          const c = await caches.open(CACHE);
          c.put('index.html', res.clone()).catch(() => {});
        }
        return res;
      } catch (err) {
        const c = await caches.open(CACHE);
        const hit = (await c.match(req, { ignoreSearch: true })) || (await c.match('index.html'));
        if (hit) return hit;
        throw err;
      }
    })());
    return;
  }

  // البيانات والصور: الأوفلاين الأول (من غير نت خالص)، وبعده كاش التطبيق، وبعده الشبكة
  e.respondWith((async () => {
    const off = await caches.open(OFF);
    const offHit = await off.match(req, { ignoreSearch: true });
    if (offHit) return offHit;
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) {
      fetch(req).then(res => {
        if (res && res.ok) caches.open(CACHE).then(c => c.put(req, res.clone())).catch(() => {});
      }).catch(() => {});
      return hit;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        const c = await caches.open(CACHE);
        c.put(req, res.clone()).catch(() => {});
      }
      return res;
    } catch (err) {
      const fb = await caches.match('index.html');
      if (fb) return fb;
      throw err;
    }
  })());
});
