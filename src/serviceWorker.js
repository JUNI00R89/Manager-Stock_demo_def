// Guarda la app en el equipo para que abra aunque no haya internet.
// Vite reemplaza PRECACHE y VERSION al compilar (plugin offlineShell en vite.config.ts).
// Las llamadas al servidor (/api y otros dominios) nunca pasan por aquí: siempre van a la red.
const PRECACHE = self.__PRECACHE__;
const CACHE = `manager-stock-${self.__VERSION__}`;

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys.filter(key => key.startsWith('manager-stock-') && key !== CACHE).map(key => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Páginas: primero la red (para recibir la versión nueva); sin red, la app guardada.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html', { ignoreVary: true })));
    return;
  }
  // Archivos de la app: tienen el hash en el nombre, así que la copia guardada nunca queda vieja.
  // ignoreVary: el servidor responde "Vary: Origin" y Vite pide estos archivos con crossorigin.
  event.respondWith(caches.match(request, { ignoreVary: true }).then(saved => saved || fetch(request)));
});
