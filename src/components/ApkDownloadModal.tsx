import { Download, ShieldAlert, X } from 'lucide-react';
import { Logo } from './Logo';

interface ApkDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  apkUrl: string;
}

const DEFAULT_APK_URL =
  'https://github.com/alsbrymjd8-lab/ymen-awn/releases/download/latest/awn.apk';

const ENV_APK_URL =
  typeof import.meta.env.VITE_APK_DOWNLOAD_URL === 'string'
    ? import.meta.env.VITE_APK_DOWNLOAD_URL.trim()
    : '';

export function ApkDownloadModal({ isOpen, onClose, apkUrl }: ApkDownloadModalProps) {
  if (!isOpen) return null;

  const resolvedUrl = (apkUrl?.trim() || ENV_APK_URL || DEFAULT_APK_URL).trim();
  const hasValidUrl = /^https?:\/\//i.test(resolvedUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="apk-modal-title"
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 shadow-[var(--shadow-float)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <Logo size="lg" />
            <div>
              <h2
                id="apk-modal-title"
                className="text-lg font-black text-[var(--text-primary)]"
              >
                تطبيق عون للأندرويد
              </h2>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                نسخة أندرويد مباشرة وخفيفة (APK)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 rounded-2xl border border-[var(--brand-accent)]/30 bg-[var(--brand-accent-soft)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)]">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-accent)]" />
            <p className="text-xs leading-6 sm:text-sm">
              عند تنزيل التطبيق، قد يطلب منك الهاتف السماح بالتثبيت من{' '}
              <span className="font-extrabold">المصادر الخارجية (غير المعروفة)</span>.
              <br />
              فعّل الخيار من إعدادات الأمان لمرة واحدة ثم افتح الملف واضغط «تثبيت».
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          {hasValidUrl ? (
            <a
              href={resolvedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-5 py-3.5 text-sm font-black text-white shadow-xs transition hover:bg-[var(--brand-accent-hover)] active:scale-[0.99]"
            >
              <Download className="h-5 w-5" />
              <span>تحميل ملف التطبيق (APK)</span>
            </a>
          ) : (
            <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-4 py-3 text-center text-xs font-semibold leading-5 text-[var(--text-secondary)]">
              لم يُنشر إصدار APK بعد أو لم يُحدد رابط GitHub Releases في إعدادات المنصة. يرجى المحاولة لاحقاً أو التواصل مع الدعم عبر واتساب.
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-2xl border border-[var(--border-soft)] px-4 py-2.5 text-sm font-bold text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
