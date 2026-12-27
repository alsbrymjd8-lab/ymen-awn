import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

interface AlertItem {
  id: number;
  title: string;
  message: string;
}

interface ToastItem {
  id: number;
  message: string;
}

interface AppFeedbackContextValue {
  showAlert: (message: string, title?: string) => void;
  showToast: (message: string) => void;
}

const DEFAULT_ALERT_TITLE = 'تنبيه';
const DEFAULT_TECHNICAL_MESSAGE =
  'تعذّر إتمام العملية حالياً. يرجى المحاولة مرة أخرى بعد قليل.';
const TOAST_DURATION_MS = 3000;

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/;
const TECHNICAL_ERROR_RE =
  /\b(PGRST\d*|SQLSTATE|JWT|CORS|TypeError|ReferenceError|SyntaxError|NetworkError|Edge Function|status code|non-2xx|schema cache|permission denied|row-level security|violates|duplicate key|foreign key|syntax error|unexpected token|internal server error|bad gateway|service unavailable|invalid input syntax|function .* does not exist|relation ".*" does not exist|column ".*" does not exist|42501|42883|22P02|23505|23503|P0001|Failed to fetch|Load failed|fetch failed|timed out|timeout|AbortError|ETIMEDOUT|ECONN\w*|Invalid login credentials)\b/i;

/**
 * يحوّل رسائل الأخطاء التقنية إلى رسالة عربية واضحة ومبسّطة للمستخدم النهائي،
 * مع إبقاء التفاصيل التقنية ورموز الخادم في console فقط.
 */
function sanitizeUserAlertMessage(raw: string): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return DEFAULT_TECHNICAL_MESSAGE;

  const lower = trimmed.toLowerCase();
  const hasArabic = ARABIC_CHAR_RE.test(trimmed);
  const looksTechnical = TECHNICAL_ERROR_RE.test(trimmed);

  if (looksTechnical || !hasArabic) {
    console.error('[Awn Feedback]', trimmed);

    if (
      lower.includes('failed to fetch') ||
      lower.includes('networkerror') ||
      lower.includes('load failed') ||
      lower.includes('fetch failed') ||
      lower.includes('timeout') ||
      lower.includes('timed out') ||
      lower.includes('aborterror') ||
      lower.includes('etimedout')
    ) {
      return 'تعذّر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.';
    }
    if (lower.includes('jwt') || lower.includes('token') || lower.includes('unauthorized')) {
      return 'انتهت جلسة الدخول. يرجى تسجيل الدخول مرة أخرى.';
    }
    if (lower.includes('invalid login credentials')) {
      return 'بيانات الدخول غير صحيحة. يرجى التأكد وإعادة المحاولة.';
    }
    if (lower.includes('duplicate key') || lower.includes('23505') || lower.includes('already')) {
      return 'هذه البيانات مسجّلة مسبقاً.';
    }
    if (lower.includes('permission denied') || lower.includes('42501') || lower.includes('row-level security')) {
      return 'ليس لديك صلاحية لتنفيذ هذا الإجراء.';
    }
    if (lower.includes('edge function') || lower.includes('cors')) {
      return 'تعذّر إتمام الاتصال بالخدمة حالياً. يرجى المحاولة مرة أخرى.';
    }

    // إذا كانت الرسالة عربية أصلاً لكن مع لاحقة تقنية بين قوسين، نعرض الجزء العربي فقط.
    if (hasArabic) {
      const stripped = trimmed
        .replace(/\([^()]*[A-Za-z_]{3,}[^()]*\)/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (stripped && ARABIC_CHAR_RE.test(stripped) && !TECHNICAL_ERROR_RE.test(stripped)) {
        return stripped;
      }
    }

    return DEFAULT_TECHNICAL_MESSAGE;
  }

  return trimmed;
}

const noopFeedback: AppFeedbackContextValue = {
  showAlert: (message, title) => {
    console.warn('[Awn Feedback] Provider missing for alert:', title ?? DEFAULT_ALERT_TITLE, message);
  },
  showToast: (message) => {
    console.warn('[Awn Feedback] Provider missing for toast:', message);
  },
};

const AppFeedbackContext = createContext<AppFeedbackContextValue>(noopFeedback);

export function AppFeedbackProvider({ children }: { children: ReactNode }) {
  const [alertQueue, setAlertQueue] = useState<AlertItem[]>([]);
  const [toast, setToast] = useState<ToastItem | null>(null);
  const nextIdRef = useRef(1);
  const toastTimerRef = useRef<number | null>(null);
  const okButtonRef = useRef<HTMLButtonElement | null>(null);

  const activeAlert = alertQueue[0] ?? null;

  const dismissAlert = useCallback(() => {
    setAlertQueue((prev) => prev.slice(1));
  }, []);

  const showAlert = useCallback((message: string, title?: string) => {
    const cleanMessage = sanitizeUserAlertMessage(message);
    const cleanTitle = title?.trim() || DEFAULT_ALERT_TITLE;

    setAlertQueue((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.message === cleanMessage && last.title === cleanTitle) {
        return prev;
      }
      const id = nextIdRef.current++;
      return [...prev, { id, title: cleanTitle, message: cleanMessage }];
    });
  }, []);

  const showToast = useCallback((message: string) => {
    const cleanMessage = String(message ?? '').trim();
    if (!cleanMessage) return;

    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }

    const id = nextIdRef.current++;
    setToast({ id, message: cleanMessage });

    toastTimerRef.current = window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
      toastTimerRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!activeAlert) return;
    okButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter') {
        event.preventDefault();
        dismissAlert();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeAlert, dismissAlert]);

  const value = useMemo<AppFeedbackContextValue>(
    () => ({ showAlert, showToast }),
    [showAlert, showToast]
  );

  return (
    <AppFeedbackContext.Provider value={value}>
      {children}

      {/* إشعار نجاح عائم فوق الشريط السفلي ويختفي تلقائياً بعد 3 ثوانٍ */}
      {toast && (
        <div
          key={toast.id}
          dir="rtl"
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] z-[90] flex justify-center px-4 md:bottom-6"
        >
          <div className="animate-fade-up flex max-w-[min(100%,26rem)] items-center gap-2 rounded-2xl border border-emerald-500/35 bg-[var(--surface-elevated)] px-4 py-2.5 text-xs font-extrabold text-[var(--text-primary)] shadow-[var(--shadow-float)]">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words leading-relaxed">{toast.message}</span>
          </div>
        </div>
      )}

      {/* نافذة تنبيه/خطأ واضحة في وسط الشاشة فوق جميع الأشرطة والنوافذ */}
      {activeAlert && (
        <div
          key={activeAlert.id}
          dir="rtl"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="awn-feedback-alert-title"
          aria-describedby="awn-feedback-alert-message"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <div className="animate-fade-up w-full max-w-sm overflow-hidden rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-elevated)] p-5 text-center shadow-[var(--shadow-float)]">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>

            <h3
              id="awn-feedback-alert-title"
              className="text-base font-black text-[var(--text-primary)]"
            >
              {activeAlert.title}
            </h3>

            <p
              id="awn-feedback-alert-message"
              className="mt-2 break-words text-sm font-semibold leading-relaxed text-[var(--text-secondary)]"
            >
              {activeAlert.message}
            </p>

            <button
              ref={okButtonRef}
              type="button"
              onClick={dismissAlert}
              className="mt-5 w-full rounded-2xl bg-[var(--brand-primary)] px-4 py-3 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/40"
            >
              حسناً
            </button>
          </div>
        </div>
      )}
    </AppFeedbackContext.Provider>
  );
}

export function useAppFeedback(): AppFeedbackContextValue {
  return useContext(AppFeedbackContext);
}
