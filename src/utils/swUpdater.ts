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

export interface AutoApplyDecisionInput {
  isBootOrReload: boolean;
  clientHash: string | null;
  serverHash: string | null;
  lastReloadedHash: string | null;
}

/**
 * Returns true when stale client assets should be auto-updated (without prompting)
 * during initial boot or explicit page reload (F5), respecting reload-loop guards.
 */
export function shouldAutoApplyUpdateOnCheck({
  isBootOrReload,
  clientHash,
  serverHash,
  lastReloadedHash,
}: AutoApplyDecisionInput): boolean {
  if (!isBootOrReload) return false;
  return shouldTriggerUpdateReload(clientHash, serverHash, lastReloadedHash);
}

/**
 * Detects browser page reload (F5 / Refresh) using Navigation Timing API.
 */
export function isReloadNavigation(): boolean {
  if (typeof window === 'undefined' || typeof performance === 'undefined') return false;
  try {
    const entries = performance.getEntriesByType?.('navigation');
    if (Array.isArray(entries) && entries.length > 0) {
      const nav = entries[0] as PerformanceNavigationTiming;
      return nav.type === 'reload';
    }
    const legacyNav = (performance as Performance & { navigation?: { type?: number } }).navigation;
    return legacyNav?.type === 1;
  } catch {
    return false;
  }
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
let silentSwActivation = false;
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

function autoApplyUpdate(hash: string, registration?: ServiceWorkerRegistration | null): void {
  if (userAcceptedUpdate || hasReloaded) return;
  userAcceptedUpdate = true;
  silentSwActivation = false;
  emitState({ available: false, hash });

  const reg = registration ?? activeRegistrationRef;
  if (reg) {
    const sent = askWaitingWorkerToActivate(reg);
    if (!sent) {
      void reg.update().catch(() => undefined);
    }
    window.setTimeout(() => {
      if (!hasReloaded) {
        performReload(hash);
      }
    }, sent ? 600 : 250);
    return;
  }

  performReload(hash);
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
  silentSwActivation = false;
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
 * Registers /sw.js with updateViaCache: 'none' and checks for new builds.
 * - On F5 reload / initial boot: automatically activates updates and reloads if stale HTML booted.
 * - During an already-open session: prompts the user (Yes/No) before reloading.
 */
export function setupServiceWorkerUpdates(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || isInitialized) {
    return;
  }
  isInitialized = true;

  const isReload = isReloadNavigation();
  if (isReload) {
    // Explicit F5 refresh clears any earlier "Нет" dismissal so latest site data always applies.
    safeSessionRemove(DISMISSED_HASH_KEY);
  }

  let lastCheckAt = 0;
  let bootAutoApplyPending = true;
  const hadController = Boolean(navigator.serviceWorker.controller);

  const handleWaitingWorker = async (
    registration: ServiceWorkerRegistration,
    allowAutoApply: boolean,
  ): Promise<void> => {
    if (userAcceptedUpdate || !registration.waiting || !hadController) return;

    const clientHash = readClientBuildHash();
    const serverVersion = await fetchServerVersion();

    // If this tab ALREADY loaded the newest HTML & data (e.g. via F5 network-first navigate),
    // promote the waiting SW silently so offline caches stay current without prompting or reloading.
    if (serverVersion && clientHash && clientHash === serverVersion.hash) {
      silentSwActivation = true;
      askWaitingWorkerToActivate(registration);
      return;
    }

    if (
      serverVersion &&
      shouldAutoApplyUpdateOnCheck({
        isBootOrReload: allowAutoApply,
        clientHash,
        serverHash: serverVersion.hash,
        lastReloadedHash: safeSessionGet(RELOAD_HASH_KEY),
      })
    ) {
      autoApplyUpdate(serverVersion.hash, registration);
      return;
    }

    const targetHash =
      serverVersion && clientHash !== serverVersion.hash
        ? serverVersion.hash
        : currentState.hash ?? 'sw-waiting';
    notifyUpdateAvailable(targetHash);
  };

  const checkForUpdates = async (force = false, isInitialBootCheck = false) => {
    try {
      if (typeof navigator.onLine === 'boolean' && !navigator.onLine) return;
      const now = Date.now();
      if (!force && now - lastCheckAt < MIN_CHECK_GAP_MS) return;
      lastCheckAt = now;

      const allowAutoApply = isInitialBootCheck || bootAutoApplyPending;

      if (activeRegistrationRef) {
        try {
          await activeRegistrationRef.update();
        } catch {
          // Ignore transient offline/network failures
        }
      }

      const clientHash = readClientBuildHash();
      const serverVersion = await fetchServerVersion();

      if (serverVersion) {
        if (clientHash && clientHash === serverVersion.hash) {
          if (activeRegistrationRef?.waiting && hadController && !userAcceptedUpdate) {
            silentSwActivation = true;
            askWaitingWorkerToActivate(activeRegistrationRef);
          }
          return;
        }

        const lastReloadedHash = safeSessionGet(RELOAD_HASH_KEY);
        if (!shouldTriggerUpdateReload(clientHash, serverVersion.hash, lastReloadedHash)) {
          return;
        }

        if (
          shouldAutoApplyUpdateOnCheck({
            isBootOrReload: allowAutoApply,
            clientHash,
            serverHash: serverVersion.hash,
            lastReloadedHash,
          })
        ) {
          autoApplyUpdate(serverVersion.hash, activeRegistrationRef);
          return;
        }

        notifyUpdateAvailable(serverVersion.hash);
        return;
      }

      if (activeRegistrationRef?.waiting && hadController) {
        await handleWaitingWorker(activeRegistrationRef, allowAutoApply);
      }
    } finally {
      if (isInitialBootCheck) {
        bootAutoApplyPending = false;
      }
    }
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    if (silentSwActivation) {
      silentSwActivation = false;
      return;
    }
    // Only reload automatically once accepted (user clicked "Да" or F5/boot auto-apply)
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
      if (silentSwActivation || (hash && readClientBuildHash() === hash)) {
        silentSwActivation = false;
        return;
      }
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
          void handleWaitingWorker(registration, bootAutoApplyPending);
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              void handleWaitingWorker(registration, bootAutoApplyPending);
            }
          });
        });

        void checkForUpdates(true, true);
      })
      .catch(() => {
        bootAutoApplyPending = false;
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdates(true, false);
    }
  });

  window.addEventListener('pageshow', (event: PageTransitionEvent) => {
    if (event.persisted) {
      void checkForUpdates(true, false);
    }
  });

  window.addEventListener('focus', () => {
    void checkForUpdates(false, false);
  });

  window.addEventListener('online', () => {
    void checkForUpdates(true, false);
  });

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForUpdates(true, false);
    }
  }, CHECK_INTERVAL_MS);
}
