import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Capacitor,
  SystemBars,
  SystemBarsStyle,
  SystemBarType,
  registerPlugin,
} from '@capacitor/core';
import {
  THEME_STORAGE_KEY,
  ThemeContext,
  type ResolvedTheme,
  type ThemeMode,
} from './theme-context';

interface AwnSystemBarPlugin {
  setTheme(options: { isDark: boolean; followSystem: boolean }): Promise<void>;
}

const AwnSystemBar = registerPlugin<AwnSystemBarPlugin>('AwnSystemBar');

function readInitialMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // Ignore storage read failures
  }
  return 'system';
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyThemeToDocument(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = resolved === 'dark';
  root.classList.toggle('dark', isDark);
  root.style.colorScheme = resolved;
  const themeColor = isDark ? '#0E1014' : '#F4F5F7';
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((meta) => {
    meta.setAttribute('content', themeColor);
  });
}

async function syncNativeSystemBars(
  resolved: ResolvedTheme,
  followSystem: boolean
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const isDark = resolved === 'dark';
  const barStyle = isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  try {
    await SystemBars.setStyle({ bar: SystemBarType.StatusBar, style: barStyle });
    await SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: barStyle });
  } catch {
    // Ignore if built-in SystemBars plugin is unavailable
  }
  try {
    await AwnSystemBar.setTheme({ isDark, followSystem });
  } catch {
    // Ignore if native theme bridge is unavailable
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readInitialMode);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);

  const resolvedTheme: ResolvedTheme = mode === 'system' ? systemTheme : mode;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
    void syncNativeSystemBars(resolvedTheme, mode === 'system');
  }, [resolvedTheme, mode]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage write failures
    }
  }, []);

  const cycleMode = useCallback(() => {
    setModeState((prev) => {
      const next: ThemeMode =
        prev === 'system' ? 'light' : prev === 'light' ? 'dark' : 'system';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage write failures
      }
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ mode, resolvedTheme, setMode, cycleMode }),
    [mode, resolvedTheme, setMode, cycleMode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
