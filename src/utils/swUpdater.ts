const RELOAD_HASH_KEY = 'baza_sw_reload_hash';
const JUST_UPDATED_KEY = 'baza_just_updated';
const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const MIN_CHECK_GAP_MS = 15 * 1000;

export interface VersionPayload {
  hash: string;
  builtAt?: string;
}

export function isValidBuildHash(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8,64}$/i.test(value.trim());
}

export function parseVersionPayload(raw: unknown): VersionPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { hash?: unknown; builtAt?: unknown };
  if (!isValidBuildHash(candidate.hash)) return null;
  return {
    hash: candidate.hash.trim(),
    builtAt: typeof candidate.builtAt === 'string' ? candidate.builtAt : undefined,
  };
}

/**
 * Returns true only when a valid server hash differs from the running client hash
 * and we have not already reloaded once for this exact server hash.
 */
export function shouldTriggerUpdateReload(
  clientHash: string | null,
  serverHash: string | null,
  lastReloadedHash: string | null,
): boolean {
  if (!isValidBuildHash(clientHash) || !isValidBuildHash(serverHash)) return false;
  if (clientHash === serverHash) return false;
  if (lastReloadedHash && lastReloadedHash === serverHash) return false;
  return true;
}

function readClientBuildHash(): string | null {
  if (typeof document === 'undefined') return null;
  const meta = document.querySelector('meta[name="app-build"]');
  const value = meta?.getAttribute('content') ?? null;
  return isValidBuildHash(value) ? value.trim() : null;
}

function safeSessionGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage restrictions (e.g. private mode)
  }
}

function safeSessionRemove(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore storage restrictions
  }
}

export function consumeJustUpdatedFlag(): boolean {
  if (typeof window === 'undefined') return false;
  const value = safeSessionGet(JUST_UPDATED_KEY);
  if (value !== '1') return false;
  safeSessionRemove(JUST_UPDATED_KEY);
  return true;
}

function reloadOnceForUpdate(targetHash?: string): void {
  if (targetHash) {
    if (safeSessionGet(RELOAD_HASH_KEY) === targetHash) return;
    safeSessionSet(RELOAD_HASH_KEY, targetHash);
  }
  safeSessionSet(JUST_UPDATED_KEY, '1');
  window.location.reload();
}

function askWaitingWorkerToActivate(registration: ServiceWorkerRegistration): void {
  if (registration.waiting) {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }
}

async function fetchServerVersion(): Promise<VersionPayload | null> {
  try {
    const response = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const json: unknown = await response.json();
    return parseVersionPayload(json);
  } catch {
    return null;
  }
}

/**
 * Registers /sw.js with updateViaCache: 'none' and keeps already-installed PWAs fresh
 * by checking for updates on boot, resume, reconnect, and periodically, then reloading once.
 */
export function setupServiceWorkerUpdates(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  let hasReloaded = false;
  let lastCheckAt = 0;
  let activeRegistration: ServiceWorkerRegistration | null = null;
  let pendingServerHash: string | null = null;
  const hadController = Boolean(navigator.serviceWorker.controller);

  const performReload = (hash?: string) => {
    if (hasReloaded) return;
    const effectiveHash = hash ?? pendingServerHash ?? undefined;
    if (effectiveHash && safeSessionGet(RELOAD_HASH_KEY) === effectiveHash) {
      return;
    }
    hasReloaded = true;
    reloadOnceForUpdate(effectiveHash);
  };

  const checkForUpdates = async (force = false) => {
    if (typeof navigator.onLine === 'boolean' && !navigator.onLine) return;
    const now = Date.now();
    if (!force && now - lastCheckAt < MIN_CHECK_GAP_MS) return;
    lastCheckAt = now;

    if (activeRegistration) {
      try {
        await activeRegistration.update();
        askWaitingWorkerToActivate(activeRegistration);
      } catch {
        // Ignore transient offline/network failures
      }
    }

    const clientHash = readClientBuildHash();
    const serverVersion = await fetchServerVersion();
    if (!serverVersion) return;

    const lastReloadedHash = safeSessionGet(RELOAD_HASH_KEY);
    if (!shouldTriggerUpdateReload(clientHash, serverVersion.hash, lastReloadedHash)) {
      return;
    }

    pendingServerHash = serverVersion.hash;

    // Trigger SW fetch first; if an active SW takes over, controllerchange performs the reload.
    if (activeRegistration) {
      try {
        await activeRegistration.update();
        askWaitingWorkerToActivate(activeRegistration);
      } catch {
        // Ignore and fall back below
      }
      // Fallback for mobile WebViews (e.g. iOS standalone) that delay SW byte checks
      window.setTimeout(() => {
        if (!hasReloaded && navigator.onLine) {
          performReload(serverVersion.hash);
        }
      }, 2500);
    } else {
      performReload(serverVersion.hash);
    }
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    performReload();
  });

  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    if (event.data && event.data.type === 'SW_UPDATED' && hadController) {
      const version = typeof event.data.version === 'string' ? event.data.version : '';
      const hash = version.startsWith('baza-cache-') ? version.slice('baza-cache-'.length) : undefined;
      performReload(hash);
    }
  });

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none', scope: '/' })
      .then((registration) => {
        activeRegistration = registration;
        askWaitingWorkerToActivate(registration);

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              installing.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });

        void checkForUpdates(true);
      })
      .catch(() => {
        // Registration failure is non-fatal
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdates(true);
    }
  });

  window.addEventListener('pageshow', (event: PageTransitionEvent) => {
    if (event.persisted) {
      void checkForUpdates(true);
    }
  });

  window.addEventListener('focus', () => {
    void checkForUpdates(false);
  });

  window.addEventListener('online', () => {
    void checkForUpdates(true);
  });

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForUpdates(true);
    }
  }, CHECK_INTERVAL_MS);
}
