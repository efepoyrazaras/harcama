const CACHE = 'harcama-cache-v10';
const FONT_CACHE = 'harcama-fonts-v1';

const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './js/logic.js',
  './js/store.js',
  './js/ui.js',
  './js/motion.js',
  './js/app.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Yazı tipleri: önbellekten ver, yoksa indir ve sakla (çevrimdışı da aynı görünsün)
  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.open(FONT_CACHE).then((cache) =>
        cache.match(request).then(
          (hit) =>
            hit ||
            fetch(request).then((res) => {
              if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
              return res;
            })
        )
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Uygulama dosyaları: önce ağ (güncelleme ilk yenilemede gelsin), ağ yoksa önbellek
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(request.mode === 'navigate' ? './index.html' : request, copy));
        }
        return res;
      })
      .catch(() =>
        caches
          .match(request)
          .then((r) => r || (request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))
      )
  );
});
