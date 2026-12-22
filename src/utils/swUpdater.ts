const RELOAD_HASH_KEY = 'baza_sw_reload_hash';
const DISMISSED_HASH_KEY = 'studium_sw_dismissed_hash';
const JUST_UPDATED_KEY = 'baza_just_updated';
const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const MIN_CHECK_GAP_MS = 15 * 1000;

export interface VersionPayload {
  hash: string;
  builtAt?: string;
}

export interface AppUpdateState {
  available: boolean;
  hash: string | null;
}

type AppUpdateListener = (state: AppUpdateState) => void;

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

/**
 * Returns true when an update should be shown in the Yes/No prompt banner.
 * Suppresses prompting again for a hash the user already dismissed in this session.
 */
export function shouldShowUpdatePrompt(
  updateHash: string | null,
  dismissedHash: string | null,
): boolean {
  if (!updateHash) return true;
  if (dismissedHash && dismissedHash === updateHash) return false;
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

function askWaitingWorkerToActivate(registration: ServiceWorkerRegistration): boolean {
  if (registration.waiting) {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    return true;
  }
  return false;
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

// Module-level state so UI can subscribe at any time without losing early update events
let currentState: AppUpdateState = { available: false, hash: null };
let activeRegistrationRef: ServiceWorkerRegistration | null = null;
let userAcceptedUpdate = false;
let hasReloaded = false;
let isInitialized = false;
const listeners = new Set<AppUpdateListener>();

function emitState(next: AppUpdateState): void {
  currentState = next;
  for (const listener of listeners) {
    listener(next);
  }
}

function notifyUpdateAvailable(hash: string | null): void {
  if (userAcceptedUpdate) return;
  const normalizedHash = hash && isValidBuildHash(hash) ? hash.trim() : hash;
  const dismissedHash = safeSessionGet(DISMISSED_HASH_KEY);
  if (!shouldShowUpdatePrompt(normalizedHash ?? null, dismissedHash)) {
    return;
  }
  if (currentState.available && currentState.hash === (normalizedHash ?? null)) {
    return;
  }
  emitState({ available: true, hash: normalizedHash ?? null });
}

function performReload(hash?: string): void {
  if (hasReloaded) return;
  const effectiveHash = hash ?? currentState.hash ?? undefined;
  if (effectiveHash && safeSessionGet(RELOAD_HASH_KEY) === effectiveHash) {
    return;
  }
  hasReloaded = true;
  reloadOnceForUpdate(effectiveHash);
}

/**
 * Subscribes React UI to app update availability (Yes/No prompt).
 */
export function subscribeAppUpdate(listener: AppUpdateListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Triggered when user clicks "Да" on the update banner.
 */
export function applyAppUpdate(): void {
  userAcceptedUpdate = true;
  const targetHash = currentState.hash ?? undefined;
  emitState({ available: false, hash: currentState.hash });

  if (activeRegistrationRef) {
    const sent = askWaitingWorkerToActivate(activeRegistrationRef);
    if (!sent) {
      // If SW wasn't waiting (e.g. version.json changed before SW finished installing),
      // trigger one update check and fall back to reloading promptly.
      void activeRegistrationRef.update().catch(() => undefined);
    }
    window.setTimeout(() => {
      if (!hasReloaded) {
        performReload(targetHash);
      }
    }, sent ? 1200 : 800);
    return;
  }

  performReload(targetHash);
}

/**
 * Triggered when user clicks "Нет" on the update banner.
 */
export function dismissAppUpdate(): void {
  const hashToDismiss = currentState.hash ?? 'sw-waiting';
  safeSessionSet(DISMISSED_HASH_KEY, hashToDismiss);
  emitState({ available: false, hash: currentState.hash });
}

/**
 * Registers /sw.js with updateViaCache: 'none' and checks for new builds on boot,
 * resume, focus, reconnect, and periodically. Always asks user (Yes/No) before reloading.
 */
export function setupServiceWorkerUpdates(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || isInitialized) {
    return;
  }
  isInitialized = true;

  let lastCheckAt = 0;
  const hadController = Boolean(navigator.serviceWorker.controller);

  const checkForUpdates = async (force = false) => {
    if (typeof navigator.onLine === 'boolean' && !navigator.onLine) return;
    const now = Date.now();
    if (!force && now - lastCheckAt < MIN_CHECK_GAP_MS) return;
    lastCheckAt = now;

    if (activeRegistrationRef) {
      try {
        await activeRegistrationRef.update();
        if (activeRegistrationRef.waiting && hadController) {
          notifyUpdateAvailable(currentState.hash ?? 'sw-waiting');
        }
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

    notifyUpdateAvailable(serverVersion.hash);
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    // Only reload automatically once the user explicitly confirmed "Да"
    if (userAcceptedUpdate) {
      performReload();
    } else {
      notifyUpdateAvailable(currentState.hash ?? 'sw-waiting');
    }
  });

  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    if (event.data && event.data.type === 'SW_UPDATED' && hadController) {
      const version = typeof event.data.version === 'string' ? event.data.version : '';
      const hash = version.startsWith('baza-cache-') ? version.slice('baza-cache-'.length) : null;
      if (userAcceptedUpdate) {
        performReload(hash ?? undefined);
      } else {
        notifyUpdateAvailable(hash ?? 'sw-waiting');
      }
    }
  });

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none', scope: '/' })
      .then((registration) => {
        activeRegistrationRef = registration;

        if (registration.waiting && hadController) {
          notifyUpdateAvailable(currentState.hash ?? 'sw-waiting');
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdateAvailable(currentState.hash ?? 'sw-waiting');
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
