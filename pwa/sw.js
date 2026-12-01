 upgrade/react-pwa
const CACHE_NAME = 'le-rustique-pwa-shell-v6';
const CACHE_NAME = 'le-rustique-pwa-shell-v5';
 main
const APP_SHELL = ['./', './manifest.webmanifest', './icons/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never cache Apps Script, Turnstile, OpenAI, or other cross-origin/API traffic.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./', copy));
        }
        return response;
      }).catch(() => caches.match('./'))
    );
    return;
  }

 upgrade/react-pwa
  // Network-first for same-origin assets so a deployment cannot remain
  // hidden behind an old cached JavaScript bundle.
  // Network-first for same-origin assets so updated JS/CSS bundles are not
  // trapped behind an old cache after a GitHub Pages deployment.
 main
  event.respondWith(
    fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match(request))
  );
});
