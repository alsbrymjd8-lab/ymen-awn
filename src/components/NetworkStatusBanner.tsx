import { useEffect, useRef, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useAppFeedback } from '../context/app-feedback-context';

/**
 * شريط حالة الاتصال الذكي — يظهر في أعلى الشاشة فقط عند انقطاع الإنترنت
 * ويختفي تلقائياً عند عودة الشبكة مع إشعار سريع «تمت استعادة الاتصال».
 */
export function NetworkStatusBanner() {
  const { showToast } = useAppFeedback();
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const wasOfflineRef = useRef(!isOnline);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        showToast('تمت استعادة الاتصال');
      }
    };

    const handleOffline = () => {
      wasOfflineRef.current = true;
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showToast]);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative z-50 w-full max-w-full border-b border-amber-400/50 bg-amber-50 px-3 py-2 text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/85 dark:text-amber-100 sm:px-6"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-center gap-2 text-center text-[11px] font-bold sm:text-xs">
        <WifiOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>لا يوجد اتصال بالإنترنت — قد تتأخر بعض العمليات</span>
      </div>
    </div>
  );
}
