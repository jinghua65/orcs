/* ORCS Service Worker · 离线可打开（页面与文档站的一次性预缓存）
   策略：
   - 导航请求（HTML）：network-first，失败回落到缓存，再回落到首页 —— 联网时永远拿最新页面
   - 静态资源：cache-first，命中即返回，未命中再取并写入缓存
   - 版本号由 CI 在部署前写成 commit 短哈希，每次发布自动换缓存名并清掉旧缓存
*/
const BUILD = '__BUILD__';
const CACHE = 'orcs-shell-' + BUILD;

/* 站点根路径由「注册作用域」推出，而不是写死 /orcs/：
   GitHub Pages 部署在子路径 /orcs/，Vercel 部署在根 /，两者用同一份代码。 */
const BASE = new URL(self.registration.scope).pathname.replace(/\/?$/, '/');

const CORE_PATHS = [
  '',
  'index.html',
  'en/',
  'en/index.html',
  'en/manifest.webmanifest',
  'en/docs/',
  'en/docs/index.html',
  'en/docs/privacy.html',
  'en/docs/listing-copy.html',
  '404.html',
  'manifest.webmanifest',
  'docs/',
  'docs/index.html',
  'docs/listing-kit.html',
  'docs/listing-copy.html',
  'docs/value-review.html',
  'docs/roadmap.html',
  'docs/hypothesis.html',
  'docs/kc-calibration.html',
  'docs/sensitivity.html',
  'docs/privacy.html',
  'assets/icon-320.png',
  'assets/icon-512.png'
];
const CORE = CORE_PATHS.map((u) => BASE + u);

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
