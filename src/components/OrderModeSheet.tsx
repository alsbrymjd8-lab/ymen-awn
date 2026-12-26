import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Clock, Zap, X, ChevronLeft } from 'lucide-react';

interface OrderModeSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Bottom Sheet سريع لاختيار نوع الطلب (طلب عادي / طوارئ 24 ساعة).
 */
export function OrderModeSheet({ isOpen, onClose }: OrderModeSheetProps) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const choose = (path: string) => {
    onClose();
    navigate(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-mode-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 pb-7 shadow-[var(--shadow-float)] sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* مقبض السحب للجوال */}
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[var(--border-soft)] sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="order-mode-sheet-title"
              className="text-lg font-black text-[var(--text-primary)]"
            >
              كيف تحب أن نخدمك؟
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              اختر نوع الطلب للمتابعة مباشرة
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {/* خيار 1: طلب عادي */}
          <button
            type="button"
            onClick={() => choose('/order')}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-4 text-right transition hover:border-[var(--brand-primary)]/40 hover:bg-[var(--brand-primary-soft)] active:scale-[0.99]"
          >
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary)] text-white shadow-xs">
              <Clock className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <span className="block text-sm font-black text-[var(--text-primary)] sm:text-base">
                طلب عادي
              </span>
              <span className="mt-0.5 block text-xs font-medium text-[var(--text-secondary)]">
                5:00 ص – 10:00 م
              </span>
            </div>
            <ChevronLeft className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" />
          </button>

          {/* خيار 2: طوارئ 24 ساعة */}
          <button
            type="button"
            onClick={() => choose('/order?emergency=1')}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-[var(--brand-emergency)]/30 bg-[var(--brand-emergency-soft)] p-4 text-right transition hover:border-[var(--brand-emergency)] active:scale-[0.99]"
          >
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-emergency)] text-white shadow-xs">
              <Zap className="h-6 w-6 fill-white" />
            </span>
            <div className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-black text-[var(--brand-emergency)] sm:text-base">
                <span>طوارئ 24 ساعة</span>
                <span className="animate-emergency-pulse rounded-full bg-[var(--brand-emergency)] px-2 py-0.5 text-[10px] font-black text-white">
                  عاجل
                </span>
              </span>
              <span className="mt-0.5 block text-xs font-semibold text-[var(--text-primary)]/80">
                خلال 1–2 ساعة
              </span>
            </div>
            <ChevronLeft className="h-5 w-5 shrink-0 text-[var(--brand-emergency)]" />
          </button>

          {/* خيار 3: توظيف موظف رسمي للشركات (B2B) */}
          <button
            type="button"
            onClick={() => choose('/order?type=employee')}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-indigo-500/30 bg-indigo-500/8 p-4 text-right transition hover:border-indigo-500 active:scale-[0.99]"
          >
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-xs">
              <Briefcase className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <span className="block text-sm font-black text-indigo-700 dark:text-indigo-300 sm:text-base">
                موظف لشركة / جهة
              </span>
              <span className="mt-0.5 block text-xs font-semibold text-[var(--text-secondary)]">
                توظيف رسمي للشركات (B2B) — دوام كامل أو جزئي
              </span>
            </div>
            <ChevronLeft className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
          </button>
        </div>
      </div>
    </div>
  );
}
