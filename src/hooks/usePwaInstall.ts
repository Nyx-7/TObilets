import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallOutcome = 'accepted' | 'dismissed' | 'manual';

interface PwaGlobalState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
  isMobile: boolean;
  guideOpen: boolean;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectPlatform(): { isIOS: boolean; isMobile: boolean } {
  if (typeof window === 'undefined') {
    return { isIOS: false, isMobile: false };
  }
  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isMobile = isIOS || /android|mobile/.test(ua);
  return { isIOS, isMobile };
}

const initialPlatform = detectPlatform();

const globalState: PwaGlobalState = {
  deferredPrompt: null,
  isInstalled: detectStandalone(),
  isIOS: initialPlatform.isIOS,
  isMobile: initialPlatform.isMobile,
  guideOpen: false,
};

const listeners = new Set<() => void>();
let initialized = false;

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function ensureGlobalListeners(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalState.deferredPrompt = e as BeforeInstallPromptEvent;
    globalState.isInstalled = false;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    globalState.deferredPrompt = null;
    globalState.isInstalled = true;
    globalState.guideOpen = false;
    emit();
  });

  const standaloneMq = window.matchMedia('(display-mode: standalone)');
  const onDisplayModeChange = () => {
    const next = detectStandalone();
    if (globalState.isInstalled !== next) {
      globalState.isInstalled = next;
      if (next) {
        globalState.deferredPrompt = null;
        globalState.guideOpen = false;
      }
      emit();
    }
  };
  standaloneMq.addEventListener('change', onDisplayModeChange);
}

if (typeof window !== 'undefined') {
  ensureGlobalListeners();
}

export function openInstallGuide(): void {
  ensureGlobalListeners();
  if (globalState.isInstalled || globalState.guideOpen) return;
  globalState.guideOpen = true;
  emit();
}

export function closeInstallGuide(): void {
  if (!globalState.guideOpen) return;
  globalState.guideOpen = false;
  emit();
}

export async function triggerPwaInstall(): Promise<InstallOutcome> {
  ensureGlobalListeners();
  const activePrompt = globalState.deferredPrompt;
  if (activePrompt) {
    try {
      await activePrompt.prompt();
      const { outcome } = await activePrompt.userChoice;
      if (outcome === 'accepted') {
        globalState.deferredPrompt = null;
        globalState.isInstalled = true;
        globalState.guideOpen = false;
        emit();
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      // Fallback to visual manual install instructions
    }
  }
  return 'manual';
}

export function usePwaInstall() {
  const [, setTick] = useState(0);

  useEffect(() => {
    ensureGlobalListeners();
    const onUpdate = () => setTick((t) => t + 1);
    listeners.add(onUpdate);

    // Sync current standalone state on mount
    const installedNow = detectStandalone();
    if (installedNow !== globalState.isInstalled) {
      globalState.isInstalled = installedNow;
      emit();
    }

    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  const triggerInstall = useCallback(async (openGuideOnManual = true): Promise<InstallOutcome> => {
    const result = await triggerPwaInstall();
    if (result === 'manual' && openGuideOnManual) {
      openInstallGuide();
    }
    return result;
  }, []);

  return {
    isInstalled: globalState.isInstalled,
    isIOS: globalState.isIOS,
    isMobile: globalState.isMobile,
    canPrompt: Boolean(globalState.deferredPrompt),
    guideOpen: globalState.guideOpen,
    triggerInstall,
    openInstallGuide,
    closeInstallGuide,
  };
}
