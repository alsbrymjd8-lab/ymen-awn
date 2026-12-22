export const ADMIN_PREVIEW_STORAGE_KEY = 'awn-admin-worker-preview';
export const ADMIN_PREVIEW_EVENT = 'awn-admin-preview-changed';

export interface AdminPreviewState {
  previewWorkerId: string;
  previewQueueIds: string[];
}

function emitChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADMIN_PREVIEW_EVENT));
  }
}

export function getAdminPreviewSession(): AdminPreviewState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(ADMIN_PREVIEW_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminPreviewState>;
    if (
      typeof parsed?.previewWorkerId !== 'string' ||
      !parsed.previewWorkerId.trim()
    ) {
      return null;
    }
    const queue = Array.isArray(parsed.previewQueueIds)
      ? parsed.previewQueueIds.filter((id): id is string => typeof id === 'string' && Boolean(id.trim()))
      : [parsed.previewWorkerId];
    return {
      previewWorkerId: parsed.previewWorkerId,
      previewQueueIds: queue.includes(parsed.previewWorkerId)
        ? queue
        : [parsed.previewWorkerId, ...queue],
    };
  } catch {
    return null;
  }
}

export function setAdminPreviewSession(
  previewWorkerId: string,
  previewQueueIds: string[]
): void {
  if (typeof window === 'undefined') return;
  const deduped = Array.from(
    new Set(previewQueueIds.filter((id) => typeof id === 'string' && id.trim().length > 0))
  );
  if (!deduped.includes(previewWorkerId)) {
    deduped.unshift(previewWorkerId);
  }
  const state: AdminPreviewState = {
    previewWorkerId,
    previewQueueIds: deduped,
  };
  try {
    window.sessionStorage.setItem(ADMIN_PREVIEW_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
  emitChange();
}

export function updateAdminPreviewWorkerId(nextWorkerId: string): AdminPreviewState | null {
  const current = getAdminPreviewSession();
  if (!current || !nextWorkerId.trim()) return null;
  setAdminPreviewSession(nextWorkerId, current.previewQueueIds);
  return getAdminPreviewSession();
}

export function clearAdminPreviewSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(ADMIN_PREVIEW_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  emitChange();
}
