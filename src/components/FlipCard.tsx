import { useState } from 'react';
import { CheckCircle2, RotateCw, ShieldCheck } from 'lucide-react';

/**
 * بطاقة 3D قابلة للقلب (180 درجة بسلاسة) توضح كيف يضمن عون حق العميل ومقدّم الخدمة.
 */
export function FlipCard() {
  const [flipped, setFlipped] = useState(false);

  return (
    <div className="flip-card">
      <button
        type="button"
        onClick={() => setFlipped((prev) => !prev)}
        aria-pressed={flipped}
        aria-label="كيف يضمن عون حقك؟ اضغط لقلب البطاقة"
        className="block w-full cursor-pointer text-right outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] rounded-3xl"
      >
        <div className={`flip-card-inner min-h-[156px] sm:min-h-[144px] ${flipped ? 'is-flipped' : ''}`}>
          {/* الوجه الأمامي */}
          <div className="flip-card-face card-3d flex min-h-[156px] w-full flex-col justify-between rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 sm:min-h-[144px]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="icon-3d-badge inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
                  <ShieldCheck className="h-6 w-6" strokeWidth={2.2} />
                </span>
                <div>
                  <h3 className="text-base font-black text-[var(--text-primary)] sm:text-lg">
                    كيف يضمن عون حقك؟
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
                    حماية للعميل ومقدّم الخدمة في كل خطوة
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)]">
                <RotateCw className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                <span>اضغط للتفاصيل</span>
              </span>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[11px] font-bold text-[var(--brand-primary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-primary)]" />
              <span>توثيق الهوية • سعر شامل • تحويل مضمون بعد الإنجاز</span>
            </div>
          </div>

          {/* الوجه الخلفي */}
          <div className="flip-card-face flip-card-back card-3d card-3d-secondary flex flex-col justify-center gap-2 rounded-3xl bg-[var(--brand-secondary)] p-5 text-white dark:border dark:border-[var(--border-soft)]">
            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="text-xs font-black text-white">ضمان عون في 3 خطوات</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-300">
                <RotateCw className="h-3 w-3" />
                <span>عودة</span>
              </span>
            </div>
            <ul className="space-y-1.5 text-[11px] font-semibold leading-5 text-slate-100 sm:text-xs">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]" />
                <span>مقدّمو خدمة موثّقون بالبطاقة أو الجواز لدى فريق عون.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]" />
                <span>سعر واحد شامل وإخفاء أرقام التواصل لحماية الطرفين.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]" />
                <span>لا يُحوَّل الأجر إلا بعد إتمام العمل ومراجعة عون وتأكيدك.</span>
              </li>
            </ul>
          </div>
        </div>
      </button>
    </div>
  );
}
