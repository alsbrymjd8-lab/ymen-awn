import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, LogIn } from 'lucide-react';
import { Logo } from '../components/Logo';
import { WorkerRegistrationForm } from '../components/WorkerRegistrationForm';
import { useWorkerShell } from '../context/worker-shell-context';
import { setSelectedRole } from '../utils/rolePreference';

export function RegisterWorkerPage() {
  const navigate = useNavigate();
  const { switchToCustomerUI } = useWorkerShell();
  const [fallbackCreated, setFallbackCreated] = useState<{
    id: string;
    fullName: string;
    phone: string;
  } | null>(null);
  const [bannerFailed, setBannerFailed] = useState(false);

  if (fallbackCreated) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-emerald-500/35 bg-[var(--surface-card)] p-6 text-center shadow-[var(--shadow-card)] sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500 text-white">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-xl font-black text-[var(--text-primary)]">
            تم استلام بياناتك ووثائقك للمراجعة
          </h1>
          <p className="mt-2 text-xs leading-6 text-[var(--text-secondary)] sm:text-sm">
            أهلاً بك يا <strong className="text-[var(--text-primary)]">{fallbackCreated.fullName}</strong>.
            حسابك الآن بحالة <strong>قيد المراجعة</strong> لدى فريق عون. يرجى تسجيل الدخول لمتابعة حالة حسابك وتنسيق ملفك المهني.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              to="/worker/login"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
            >
              <LogIn className="h-4.5 w-4.5 text-white" />
              <span>دخول لحسابي المهني</span>
            </Link>
            <button
              type="button"
              onClick={switchToCustomerUI}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-5 py-3 text-sm font-bold text-[var(--text-primary)]"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة إلى واجهة العميل</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl space-y-4 overflow-x-clip px-3.5 pb-28 pt-4 sm:px-6 sm:pt-6">
      <div className="flex min-w-0 items-center justify-between gap-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <Logo size="lg" />
          <div className="min-w-0">
            <h1 className="text-xl font-black text-[var(--text-primary)] sm:text-2xl">
              انضم كمقدّم خدمة
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              سجّل بياناتك ووثائقك الإجبارية مرة واحدة، ثم نسّق ملفك المهني السرّي لدى فريق عون
            </p>
          </div>
        </div>
        {!bannerFailed && (
          <img
            src="/assets/awn-banner.webp"
            alt="شخصية مقدّم خدمة عون"
            onError={() => setBannerFailed(true)}
            className="hidden h-20 w-20 shrink-0 rounded-2xl object-contain sm:block"
          />
        )}
      </div>

      <WorkerRegistrationForm
        mode="self"
        onSuccess={(result) => {
          setSelectedRole('worker');
          if (result.autoSignedIn !== false) {
            navigate('/worker?tab=profile', {
              replace: true,
              state: { justRegistered: true },
            });
            return;
          }
          setFallbackCreated(result);
        }}
      />

      {/* روابط مساعدة أسفل شاشة التسجيل */}
      <div className="flex flex-col gap-2 pt-2 sm:flex-row">
        <Link
          to="/worker/login"
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-4 py-3 text-xs font-extrabold text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45"
        >
          <LogIn className="h-4 w-4 text-[var(--brand-primary)]" />
          <span>لديك حساب بالفعل؟ دخول لحسابي</span>
        </Link>
        <button
          type="button"
          onClick={switchToCustomerUI}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-4 py-3 text-xs font-extrabold text-[var(--text-secondary)] transition hover:border-[var(--brand-primary)]/40 hover:text-[var(--text-primary)]"
        >
          <ArrowRight className="h-4 w-4" />
          <span>التبديل إلى واجهة العميل — طلب خدمة</span>
        </button>
      </div>
    </div>
  );
}
