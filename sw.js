/* ORCS Service Worker · 离线可打开（页面与文档站的一次性预缓存）
   策略：
   - 导航请求（HTML）：network-first，失败回落到缓存，再回落到首页 —— 联网时永远拿最新页面
   - 静态资源：cache-first，命中即返回，未命中再取并写入缓存
   - 版本号由 CI 在部署前写成 commit 短哈希，每次发布自动换缓存名并清掉旧缓存
*/
const BUILD = '__BUILD__';
const CACHE = 'orcs-shell-' + BUILD;

const CORE = [
  '/orcs/',
  '/orcs/index.html',
  '/orcs/404.html',
  '/orcs/manifest.webmanifest',
  '/orcs/docs/',
  '/orcs/docs/index.html',
  '/orcs/docs/listing-kit.html',
  '/orcs/docs/listing-copy.html',
  '/orcs/docs/value-review.html',
  '/orcs/docs/roadmap.html',
  '/orcs/docs/hypothesis.html',
  '/orcs/docs/kc-calibration.html',
  '/orcs/docs/sensitivity.html',
  '/orcs/docs/privacy.html',
  '/orcs/assets/icon-320.png',
  '/orcs/assets/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(CORE.map((u) => c.add(new Request(u, { cache: 'reload' })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const isDoc = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

  if (isDoc) {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const cp = r.clone();
          caches.open(CACHE).then((c) => c.put(req, cp));
          return r;
        })
        .catch(() => caches.match(req).then((m) => m || caches.match('/orcs/')))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((m) => m || fetch(req).then((r) => {
      const cp = r.clone();
      caches.open(CACHE).then((c) => c.put(req, cp));
      return r;
    }))
  );
});
