/* Service Worker for Baza - full offline SPA, reliable updates, NetworkOnly /api/* */
const CACHE_NAME = 'baza-cache-__BUILD_HASH__';
const FONT_CACHE_NAME = 'baza-fonts-v1';
const IMAGE_CACHE_NAME = 'baza-images-v1';
const MAX_IMAGE_CACHE_ENTRIES = 300;
const PRECACHE_URLS = __PRECACHE_URLS__;

function isHashedAsset(pathname) {
  return pathname.startsWith('/assets/');
}

function isNetworkFirstStatic(pathname) {
  return (
    pathname === '/manifest.webmanifest' ||
    pathname === '/icon.svg' ||
    pathname === '/apple-touch-icon.png' ||
    pathname.startsWith('/pwa-')
  );
}

async function putImageWithLimit(cache, request, response) {
  await cache.put(request, response);
  const keys = await cache.keys();
  if (keys.length > MAX_IMAGE_CACHE_ENTRIES) {
    const excess = keys.length - MAX_IMAGE_CACHE_ENTRIES;
    for (let i = 0; i < excess; i += 1) {
      await cache.delete(keys[i]);
    }
  }
}

async function precacheApp(cache) {
  const results = await Promise.allSettled(
    PRECACHE_URLS.map(async (url) => {
      const request = isHashedAsset(url)
        ? new Request(url, { cache: 'default' })
        : new Request(url, { cache: 'no-store' });
      const response = await fetch(request);
      if (!response.ok) {
        throw new Error(`Precache failed: ${url} (${response.status})`);
      }
      await cache.put(url, response);
    }),
  );

  // Only abort install if critical shell or JS/CSS bundle failed
  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    if (result.status === 'rejected') {
      const url = PRECACHE_URLS[i];
      if (
        url === '/' ||
        url === '/index.html' ||
        (url.startsWith('/assets/') && !url.startsWith('/assets/aistudio/'))
      ) {
        throw result.reason;
      }
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => precacheApp(cache)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key !== CACHE_NAME &&
                key !== FONT_CACHE_NAME &&
                key !== IMAGE_CACHE_NAME,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: false }))
      .then((clients) => {
        for (const client of clients) {
          client.postMessage({ type: 'SW_UPDATED', version: CACHE_NAME });
        }
      }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // Sync API, version probe, and Vite internal virtual module paths must always bypass cache
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/version.json' ||
    url.pathname.startsWith('/@')
  ) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  // Google Fonts: cache-first after first fetch
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.open(FONT_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response.ok || response.type === 'opaque') {
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          return cached || Response.error();
        }
      }),
    );
    return;
  }

  // Only handle same-origin assets and navigations
  if (url.origin !== self.location.origin) {
    return;
  }

  // Lazy Cache-First caching for /images/* with bounded entry count (never precached)
  if (url.pathname.startsWith('/images/')) {
    event.respondWith(
      caches.open(IMAGE_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) {
          return cached;
        }
        try {
          const response = await fetch(request);
          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          if (response.ok && !contentType.includes('text/html')) {
            await putImageWithLimit(cache, request, response.clone());
          }
          return response;
        } catch {
          return Response.error();
        }
      }),
    );
    return;
  }

  // SPA navigation: network-first bypassing HTTP cache, updating both '/' and '/index.html'
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response.ok) {
            const copyForIndex = response.clone();
            const copyForRoot = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('/index.html', copyForIndex);
              cache.put('/', copyForRoot);
            });
          }
          return response;
        })
        .catch(async () => {
          const cachedIndex = await caches.match('/index.html');
          if (cachedIndex) return cachedIndex;
          const cachedRoot = await caches.match('/');
          return cachedRoot || Response.error();
        }),
    );
    return;
  }

  // Unhashed manifest & icons: network-first so branding/manifest updates show up immediately
  if (isNetworkFirstStatic(url.pathname)) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || Response.error();
        }),
    );
    return;
  }

  // Hashed Vite assets & remaining static files: cache-first, never cache HTML fallbacks for code/data files
  const isCodeOrDataAsset =
    url.pathname.startsWith('/assets/') &&
    /\.(js|mjs|css|json)$/i.test(url.pathname);

  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) {
        const cachedType = (cached.headers.get('content-type') || '').toLowerCase();
        if (isCodeOrDataAsset && cachedType.includes('text/html')) {
          caches.open(CACHE_NAME).then((cache) => cache.delete(request));
        } else {
          return cached;
        }
      }
      try {
        const response = await fetch(request);
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (isCodeOrDataAsset && contentType.includes('text/html')) {
          return Response.error();
        }
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      } catch {
        return Response.error();
      }
    }),
  );
});
