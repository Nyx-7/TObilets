import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light';
export type ThemePreference = 'system' | 'dark' | 'light';

export const THEME_STORAGE_KEY = 'studium_theme_v1';
const THEME_CHANGE_EVENT = 'studium:theme-changed';

export function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'dark';
  }
}

export function getSavedThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light' || raw === 'system') {
      return raw;
    }
    return 'system';
  } catch {
    return 'system';
  }
}

export function resolveTheme(
  pref: ThemePreference,
  systemTheme: ThemeMode = getSystemTheme(),
): ThemeMode {
  return pref === 'system' ? systemTheme : pref;
}

export function getSavedTheme(): ThemeMode {
  return resolveTheme(getSavedThemePreference());
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'light' ? '#F3F5F9' : '#040406');
  }
}

export function setSavedThemePreference(pref: ThemePreference): void {
  applyThemeToDocument(resolveTheme(pref));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, pref);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent<ThemePreference>(THEME_CHANGE_EVENT, { detail: pref }));
  }
}

export function setSavedTheme(theme: ThemeMode): void {
  setSavedThemePreference(theme);
}

export function useTheme(): {
  theme: ThemeMode;
  themePreference: ThemePreference;
  setThemePreference: (next: ThemePreference) => void;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
} {
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(() =>
    getSavedThemePreference(),
  );
  const [systemTheme, setSystemTheme] = useState<ThemeMode>(() => getSystemTheme());

  const theme = resolveTheme(themePreference, systemTheme);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    const onSystemChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };

    const onThemeChange = (e: Event) => {
      const detail = (e as CustomEvent<ThemePreference>).detail;
      if (detail === 'system' || detail === 'dark' || detail === 'light') {
        setThemePreferenceState(detail);
      } else {
        setThemePreferenceState(getSavedThemePreference());
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
        const next: ThemePreference =
          e.newValue === 'dark' || e.newValue === 'light' || e.newValue === 'system'
            ? e.newValue
            : 'system';
        setThemePreferenceState(next);
      }
    };

    if (mq) {
      setSystemTheme(mq.matches ? 'dark' : 'light');
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onSystemChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onSystemChange);
      }
    }

    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange);
    window.addEventListener('storage', onStorage);

    return () => {
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onSystemChange);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(onSystemChange);
        }
      }
      window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setThemePreference = useCallback((next: ThemePreference) => {
    setThemePreferenceState(next);
    setSavedThemePreference(next);
  }, []);

  const setTheme = useCallback(
    (next: ThemeMode) => {
      setThemePreference(next);
    },
    [setThemePreference],
  );

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setThemePreference(next);
  }, [theme, setThemePreference]);

  return {
    theme,
    themePreference,
    setThemePreference,
    setTheme,
    toggleTheme,
  };
}
