import { Capacitor } from '@capacitor/core';

export const ROLE_STORAGE_KEY = 'awn-selected-role';
export const PREVIEW_APP_SESSION_KEY = 'awn-preview-app';
export type SelectedRole = 'customer' | 'worker';

export function isNativeAppPlatform(): boolean {
  return Capacitor.isNativePlatform();
}

function hasPreviewParamInUrl(search?: string): string | null {
  if (typeof window === 'undefined' && search === undefined) return null;
  try {
    const raw = search ?? window.location.search;
    return new URLSearchParams(raw).get('preview_app');
  } catch {
    return null;
  }
}

/**
 * Checks whether the optional ?preview_app=1 laptop test mode is active in this tab.
 * Passing ?preview_app=0 exits preview mode immediately.
 * Normal visits without this parameter always remain in standard web mode.
 */
export function syncPreviewAppMode(search?: string): boolean {
  if (typeof window === 'undefined') return false;
  const param = hasPreviewParamInUrl(search);
  try {
    if (param === '1') {
      window.sessionStorage.setItem(PREVIEW_APP_SESSION_KEY, '1');
      return true;
    }
    if (param === '0') {
      window.sessionStorage.removeItem(PREVIEW_APP_SESSION_KEY);
      return false;
    }
    return window.sessionStorage.getItem(PREVIEW_APP_SESSION_KEY) === '1';
  } catch {
    return param === '1';
  }
}

export function isPreviewAppMode(search?: string): boolean {
  return syncPreviewAppMode(search);
}

/**
 * True inside the native Android APK OR when ?preview_app=1 preview mode is active.
 */
export function isAppLikeRoleMode(search?: string): boolean {
  if (hasPreviewParamInUrl(search) === '0') return false;
  return isNativeAppPlatform() || isPreviewAppMode(search);
}

export function shouldShowRoleGate(
  pathname: string,
  search: string,
  selectedRole: SelectedRole | null
): boolean {
  if (pathname !== '/') return false;
  // Explicit ?preview_app=1 always displays the two role cards for laptop testing,
  // even if a role was previously stored in localStorage.
  if (hasPreviewParamInUrl(search) === '1') return true;
  if (!isAppLikeRoleMode(search)) return false;
  return selectedRole === null;
}

/**
 * Returns true when reopening the app (APK or ?preview_app=1 session) on `/`
 * while the user's saved role is 'worker', so we immediately redirect into WorkerShell
 * instead of flashing the customer homepage.
 */
export function shouldRedirectWorkerFromHome(
  pathname: string,
  search: string,
  selectedRole: SelectedRole | null
): boolean {
  if (pathname !== '/') return false;
  if (hasPreviewParamInUrl(search) === '1') return false;
  if (!isAppLikeRoleMode(search)) return false;
  return selectedRole === 'worker';
}

export function isWorkerRoute(pathname: string): boolean {
  return (
    pathname === '/register-worker' ||
    pathname.startsWith('/register-worker/') ||
    pathname === '/worker' ||
    pathname.startsWith('/worker/')
  );
}

/**
 * مسارات بوابة المناديب الميدانيين — معزولة تماماً عن واجهة العميل وعن قسم الحرفيين وعن RoleGate.
 */
export function isAgentRoute(pathname: string): boolean {
  return pathname === '/agent' || pathname.startsWith('/agent/');
}

/**
 * مسارات لوحة الإدارة — معزولة تماماً عن واجهة العميل وعن قسم الحرفيين وعن المناديب وعن RoleGate.
 */
export function isAdminRoute(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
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

/**
 * Target route after clearing the selected role (keeps ?preview_app=1 when testing on laptop).
 */
export function getRoleGateReturnPath(): string {
  if (!isNativeAppPlatform() && isPreviewAppMode()) {
    return '/?preview_app=1';
  }
  return '/';
}
