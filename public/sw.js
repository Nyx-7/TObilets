/* Service Worker for Baza - full offline SPA, reliable updates, NetworkOnly /api/* */
const CACHE_NAME = 'baza-cache-__BUILD_HASH__';
const FONT_CACHE_NAME = 'baza-fonts-v1';
const IMAGE_CACHE_NAME = 'baza-images-v1';
const AUDIO_CACHE_NAME = 'baza-audio-v1';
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
                key !== IMAGE_CACHE_NAME &&
                key !== AUDIO_CACHE_NAME,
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

  // Audio assets under /audio/*: never precached; JSON manifests/timings use network-first with cache fallback;
  // MP3/OPUS/OGG support Range 206 responses served cleanly from full cached entries.
  if (url.pathname.startsWith('/audio/')) {
    if (url.pathname.endsWith('.json')) {
      event.respondWith(
        caches.open(AUDIO_CACHE_NAME).then(async (cache) => {
          try {
            const response = await fetch(request, { cache: 'no-store' });
            const contentType = (response.headers.get('content-type') || '').toLowerCase();
            if (response.ok && !contentType.includes('text/html')) {
              await cache.put(request, response.clone());
            }
            return response;
          } catch {
            const cached = await cache.match(request);
            return cached || Response.error();
          }
        }),
      );
      return;
    }

    const rangeHeader = request.headers.get('range');
    event.respondWith(
      caches.open(AUDIO_CACHE_NAME).then(async (cache) => {
        const cacheKey = new Request(url.origin + url.pathname);
        const cached = await cache.match(cacheKey);

        if (rangeHeader && cached) {
          const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
          if (!match) {
            return new Response(null, { status: 416 });
          }
          const buffer = await cached.arrayBuffer();
          const total = buffer.byteLength;
          if (total === 0) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': 'bytes */0' },
            });
          }
          const startRaw = match[1];
          const endRaw = match[2];
          let start = startRaw ? Number.parseInt(startRaw, 10) : 0;
          let end = endRaw ? Number.parseInt(endRaw, 10) : total - 1;
          if (!startRaw && endRaw) {
            const suffixLength = Number.parseInt(endRaw, 10);
            if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
              return new Response(null, {
                status: 416,
                headers: { 'Content-Range': `bytes */${total}` },
              });
            }
            start = Math.max(0, total - suffixLength);
            end = total - 1;
          }
          if (
            !Number.isFinite(start) ||
            !Number.isFinite(end) ||
            start < 0 ||
            start >= total ||
            end < start
          ) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': `bytes */${total}` },
            });
          }
          end = Math.min(end, total - 1);
          const sliced = buffer.slice(start, end + 1);
          const contentType =
            cached.headers.get('content-type') || 'audio/mpeg';
          return new Response(sliced, {
            status: 206,
            statusText: 'Partial Content',
            headers: {
              'Content-Type': contentType,
              'Content-Length': String(sliced.byteLength),
              'Content-Range': `bytes ${start}-${end}/${total}`,
              'Accept-Ranges': 'bytes',
            },
          });
        }

        if (rangeHeader && !cached) {
          // Pass Range requests directly to network; never cache 206 responses
          return fetch(request);
        }

        if (cached) {
          return cached;
        }

        try {
          const response = await fetch(request);
          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          if (response.status === 200 && !contentType.includes('text/html')) {
            await cache.put(cacheKey, response.clone());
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
