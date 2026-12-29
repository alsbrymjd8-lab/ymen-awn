import { createContext, useContext } from 'react';
import type { WorkerStatusV2 } from '../types';
import type { AdminPreviewState } from '../utils/adminPreviewSession';
import type { WorkerPushState } from '../utils/pushNotifications';

export interface AdminPreviewMeta {
  workerId: string;
  fullName: string;
  status: WorkerStatusV2;
  hasAuthAccount: boolean;
  isEmployee?: boolean;
}

export interface WorkerShellContextValue {
  hasWorkerSession: boolean;
  isAdminPreview: boolean;
  previewState: AdminPreviewState | null;
  previewMeta: AdminPreviewMeta | null;
  setPreviewMeta: (meta: AdminPreviewMeta | null) => void;
  goToPreviewStep: (delta: -1 | 1) => void;
  exitAdminPreview: (targetPath?: string) => void;
  unreadCount: number;
  setUnreadCount: (count: number) => void;
  switchToCustomerUI: () => void;
  isNativePushSupported: boolean;
  pushState: WorkerPushState;
  pushBusy: boolean;
  refreshPushNotifications: () => Promise<WorkerPushState>;
}

export const WorkerShellContext = createContext<WorkerShellContextValue | null>(null);

export function useWorkerShell(): WorkerShellContextValue {
  const ctx = useContext(WorkerShellContext);
  if (!ctx) {
    throw new Error('useWorkerShell must be used within WorkerShell');
  }
  return ctx;
}
