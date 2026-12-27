import { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { dataAdapter } from '../services/dataService';
import type { AppSettings } from '../types';
import { readCatalogCache } from '../utils/catalogCache';

/**
 * Loads public platform settings for maintenance mode & APK update checks,
 * staying synced on admin edits, tab focus, and native app resume.
 */
export function usePlatformSettings(enabled = true): AppSettings | null {
  const [settings, setSettings] = useState<AppSettings | null>(() =>
    enabled ? readCatalogCache<AppSettings>('settings') : null
  );

  useEffect(() => {
    if (!enabled) return;

    let active = true;
    const sync = () => {
      void dataAdapter
        .getSettings()
        .then((next) => {
          if (active) setSettings(next);
        })
        .catch(() => {
          // Ignore transient network errors
        });
    };

    sync();

    const handleUpdated = (event: Event) => {
      const detail = (event as CustomEvent<AppSettings | undefined>).detail;
      if (detail && typeof detail === 'object') {
        setSettings(detail);
        return;
      }
      sync();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        sync();
      }
    };

    window.addEventListener('awn-settings-updated', handleUpdated);
    document.addEventListener('visibilitychange', handleVisibility);

    let appStateHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) sync();
      }).then((handle) => {
        if (!active) {
          void handle.remove();
          return;
        }
        appStateHandle = handle;
      });
    }

    return () => {
      active = false;
      window.removeEventListener('awn-settings-updated', handleUpdated);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (appStateHandle) {
        void appStateHandle.remove();
      }
    };
  }, [enabled]);

  return enabled ? settings : null;
}
