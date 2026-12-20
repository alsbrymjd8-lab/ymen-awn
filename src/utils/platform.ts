import { Capacitor } from '@capacitor/core';

/**
 * Returns true when running inside the installed Android/iOS native app
 * or an installed standalone PWA, so web-only app download prompts are hidden.
 */
export function isRunningInsideApp(): boolean {
  if (Capacitor.isNativePlatform()) {
    return true;
  }

  if (typeof window !== 'undefined') {
    const isStandaloneMedia = window.matchMedia?.('(display-mode: standalone)').matches;
    const isIosStandalone =
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandaloneMedia || isIosStandalone) {
      return true;
    }
  }

  return false;
}
