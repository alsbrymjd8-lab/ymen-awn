import { Smartphone, X } from 'lucide-react';

interface AgentPwaShortcutModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * نافذة إرشادية اختيارية تشرح للمندوب خطوات تثبيت بوابته كاختصار PWA مستقل على الشاشة الرئيسية.
 */
export function AgentPwaShortcutModal({ open, onClose }: AgentPwaShortcutModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="إضافة بوابة المندوب للشاشة الرئيسية"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <Smartphone className="h-4.5 w-4.5" />
            </span>
            <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
              إضافة البوابة للشاشة الرئيسية
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <p className="text-xs leading-6 text-[var(--text-secondary)]">
          يمكنك حفظ رابط <strong dir="ltr">/agent/login</strong> كأيقونة مستقلّة على شاشة جوالك للوصول السريع دون الحاجة للبحث عن الرابط كل مرة:
        </p>

        <div className="space-y-3 text-xs leading-6">
          <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3">
            <h3 className="font-black text-[var(--text-primary)]">أندرويد (متصفح Chrome)</h3>
            <ol className="mt-1 list-inside list-decimal space-y-1 text-[var(--text-secondary)]">
              <li>افتح الرابط <span dir="ltr" className="font-bold text-[var(--text-primary)]">/agent/login</span> في Chrome.</li>
              <li>اضغط زر القائمة (الثلاث نقاط ⋮) أعلى المتصفح.</li>
              <li>اختر «الإضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».</li>
            </ol>
          </div>

          <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3">
            <h3 className="font-black text-[var(--text-primary)]">آيفون (متصفح Safari)</h3>
            <ol className="mt-1 list-inside list-decimal space-y-1 text-[var(--text-secondary)]">
              <li>افتح الرابط <span dir="ltr" className="font-bold text-[var(--text-primary)]">/agent/login</span> في Safari.</li>
              <li>اضغط زر المشاركة (Share) أسفل الشاشة.</li>
              <li>اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة».</li>
            </ol>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
        >
          حسناً، فهمت
        </button>
      </div>
    </div>
  );
}
