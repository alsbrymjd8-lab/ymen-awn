import { Capacitor } from '@capacitor/core';

export const ROLE_STORAGE_KEY = 'awn-selected-role';
export type SelectedRole = 'customer' | 'worker';

export function isNativeAppPlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export function getSelectedRole(): SelectedRole | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(ROLE_STORAGE_KEY);
    if (val === 'customer' || val === 'worker') return val;
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function setSelectedRole(role: SelectedRole): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ROLE_STORAGE_KEY, role);
  } catch {
    // Ignore storage write errors
  }
  window.dispatchEvent(new CustomEvent('awn-role-changed', { detail: role }));
}

export function clearSelectedRole(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ROLE_STORAGE_KEY);
  } catch {
    // Ignore storage remove errors
  }
  window.dispatchEvent(new CustomEvent('awn-role-changed', { detail: null }));
}
