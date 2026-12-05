const CACHE_NAME = 'chequeo-app-v3';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  'https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(ASSETS).catch(err => console.log("Error al precargar assets:", err));
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.map(key => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = event.request.url;

  // Ignorar métodos distintos a GET (como POST hacia Apps Script)
  if (event.request.method !== 'GET') {
    return;
  }

  // Google Apps Script: siempre red primero; si falla, devolvemos [] para que la app use localStorage
  if (url.includes('script.google.com')) {
    event.respondWith(
      fetch(event.request).catch(() => {
        return new Response(JSON.stringify([]), {
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }

  const esPaginaHtml = event.request.mode === 'navigate' ||
    (event.request.headers.get('accept') || '').includes('text/html');

  // HTML / navegación: Network First para tomar siempre el index.html nuevo de GitHub
  if (esPaginaHtml) {
    event.respondWith(
      fetch(event.request)
        .then(networkResponse => {
          const copia = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copia));
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then(cached => cached || caches.match('./index.html'));
        })
    );
    return;
  }

  // Otros recursos estáticos (CSS, manifest, imágenes): Cache First con respaldo en red
  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      return cachedResponse || fetch(event.request).then(networkResponse => {
        if (networkResponse && networkResponse.status === 200 && url.startsWith(self.location.origin)) {
          const copia = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copia));
        }
        return networkResponse;
      }).catch(() => undefined);
    })
  );
});
