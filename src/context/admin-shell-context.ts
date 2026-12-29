import { createContext, useContext } from 'react';
import type { AdminRealtimeConnectionMode } from '../hooks/useAdminRealtime';
import type { AuthSession } from '../types';

export type AdminTabKey = 'dashboard' | 'orders' | 'profiles' | 'agents' | 'more';
export type AdminMoreSection = 'catalog' | 'notifications' | 'safety' | 'settings';

export interface AdminShellBadges {
  ordersActionCount: number;
  profilesReviewCount: number;
  safetyAlertCount: number;
  unreviewedViolationsCount: number;
  pendingDeletionsCount: number;
}

export interface AdminShellContextValue {
  authChecked: boolean;
  hasAdminSession: boolean;
  session: AuthSession | null;
  badges: AdminShellBadges;
  setBadges: (badges: AdminShellBadges) => void;
  realtimeStatus: AdminRealtimeConnectionMode;
  setRealtimeStatus: (mode: AdminRealtimeConnectionMode) => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  refreshSession: () => Promise<AuthSession | null>;
  signOutAdmin: () => Promise<void>;
}

export const AdminShellContext = createContext<AdminShellContextValue | null>(null);

export function useAdminShell(): AdminShellContextValue {
  const ctx = useContext(AdminShellContext);
  if (!ctx) {
    throw new Error('useAdminShell must be used within AdminShell');
  }
  return ctx;
}
