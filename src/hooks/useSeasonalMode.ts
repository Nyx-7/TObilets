import { useCallback, useEffect, useState } from 'react';
import { isWinterSeasonActive, WINTER_SEASON_CONFIG } from '../config/season';

export const WINTER_MODE_STORAGE_KEY = 'studium_winter_mode_v1';
const WINTER_CHANGE_EVENT = 'studium:winter-changed';

function readWinterPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(WINTER_MODE_STORAGE_KEY);
    if (raw === 'off') return false;
    if (raw === 'on') return true;
    return true;
  } catch {
    return true;
  }
}

export function useSeasonalMode(): {
  available: boolean;
  enabled: boolean;
  setEnabled: (next: boolean) => void;
} {
  const available = isWinterSeasonActive(new Date(), WINTER_SEASON_CONFIG);
  const [prefEnabled, setPrefEnabled] = useState<boolean>(() => readWinterPreference());

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') {
        setPrefEnabled(detail);
      } else {
        setPrefEnabled(readWinterPreference());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === WINTER_MODE_STORAGE_KEY) {
        setPrefEnabled(e.newValue !== 'off');
      }
    };
    window.addEventListener(WINTER_CHANGE_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(WINTER_CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    setPrefEnabled(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(WINTER_MODE_STORAGE_KEY, next ? 'on' : 'off');
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent<boolean>(WINTER_CHANGE_EVENT, { detail: next }));
    }
  }, []);

  return {
    available,
    enabled: available && prefEnabled,
    setEnabled,
  };
}
