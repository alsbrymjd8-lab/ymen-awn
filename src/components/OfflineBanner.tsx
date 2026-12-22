import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

/**
 * شريط لطيف بالعربي يظهر تلقائياً عند انقطاع الاتصال بالإنترنت مع زر إعادة المحاولة.
 */
export function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="alert"
      className="relative z-50 border-b border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-3 py-2 text-[var(--brand-emergency)] sm:px-6"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 text-xs font-bold">
        <span className="inline-flex items-center gap-2">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>لا يوجد اتصال بالإنترنت حالياً — يرجى التحقق من الشبكة والمحاولة مجدداً.</span>
        </span>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--brand-emergency)] px-2.5 py-1 text-[11px] font-black text-white transition hover:bg-[var(--brand-emergency-hover)]"
        >
          <RefreshCw className="h-3 w-3" />
          <span>إعادة المحاولة</span>
        </button>
      </div>
    </div>
  );
}
