import { Download, ShieldAlert, X } from 'lucide-react';

interface ApkDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  apkUrl: string;
}

export function ApkDownloadModal({ isOpen, onClose, apkUrl }: ApkDownloadModalProps) {
  if (!isOpen) return null;

  const hasValidUrl = Boolean(apkUrl && apkUrl.trim().length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="apk-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="شعار يمن عون"
              className="h-12 w-12 shrink-0 rounded-xl border border-amber-400/35 bg-[#10182B] object-cover"
            />
            <div>
              <h2 id="apk-modal-title" className="text-lg font-extrabold text-[#0F172A]">
                تطبيق يمن عون للأندرويد
              </h2>
              <p className="text-xs font-medium text-slate-500">
                نسخة أندرويد مباشرة وخفيفة (APK)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-sm leading-relaxed text-slate-700">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <p className="text-xs sm:text-sm leading-6">
              عند تنزيل التطبيق، قد يطلب منك الهاتف السماح بالتثبيت من{' '}
              <span className="font-bold text-[#0F172A]">المصادر الخارجية (غير المعروفة)</span>.
              <br />
              فعّل الخيار من إعدادات الأمان لمرة واحدة ثم افتح الملف واضغط «تثبيت».
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          {hasValidUrl ? (
            <a
              href={apkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-5 py-3.5 text-base font-extrabold text-[#0F172A] shadow-sm transition hover:bg-amber-400 active:scale-[0.99]"
            >
              <Download className="h-5 w-5" />
              <span>تحميل ملف التطبيق (APK)</span>
            </a>
          ) : (
            <div className="rounded-xl bg-slate-100 px-4 py-3 text-center text-sm font-medium text-slate-600">
              رابط التحميل غير متاح حالياً، يرجى التواصل مع الإدارة.
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
