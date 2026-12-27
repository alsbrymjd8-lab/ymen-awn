import { AlertTriangle } from 'lucide-react';
import type { AppSettings } from '../types';
import { DEFAULT_PAUSE_ORDERS_MESSAGE } from '../utils/constants';

interface PauseOrdersBannerProps {
  settings: AppSettings | null;
}

/**
 * شريط تنبيه لطيف في الأعلى عند تفعيل وضع إيقاف الطلبات الجديدة مؤقتاً (pause_orders).
 */
export function PauseOrdersBanner({ settings }: PauseOrdersBannerProps) {
  if (!settings || settings.maintenance_mode !== 'pause_orders') {
    return null;
  }

  const message =
    settings.maintenance_message?.trim() || DEFAULT_PAUSE_ORDERS_MESSAGE;

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative z-40 w-full max-w-full border-b border-amber-300/80 bg-amber-50 text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/75 dark:text-amber-100"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-center gap-2 px-3.5 py-2 text-center text-[11px] font-bold leading-5 sm:px-6 sm:text-xs">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>{message}</span>
      </div>
    </div>
  );
}
