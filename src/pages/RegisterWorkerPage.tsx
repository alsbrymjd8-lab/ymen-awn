import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, UserCircle2 } from 'lucide-react';
import { Logo } from '../components/Logo';
import { WorkerRegistrationForm } from '../components/WorkerRegistrationForm';

export function RegisterWorkerPage() {
  const [created, setCreated] = useState<{
    id: string;
    fullName: string;
    phone: string;
  } | null>(null);
  const [bannerFailed, setBannerFailed] = useState(false);

  if (created) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-emerald-500/35 bg-[var(--surface-card)] p-6 text-center shadow-[var(--shadow-card)] sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500 text-white">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-xl font-black text-[var(--text-primary)]">
            تم إرسال طلب تسجيلك بنجاح!
          </h1>
          <p className="mt-2 text-xs leading-6 text-[var(--text-secondary)] sm:text-sm">
            أهلاً بك يا <strong className="text-[var(--text-primary)]">{created.fullName}</strong>.
            حسابك الآن بحالة <strong>قيد المراجعة</strong> وسيقوم فريق عون بالتحقق من الهوية والتواصل معك قريباً.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              to="/worker"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
            >
              <UserCircle2 className="h-4.5 w-4.5 text-white" />
              <span>دخول لحسابي المهني</span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-5 py-3 text-sm font-bold text-[var(--text-primary)]"
            >
              العودة للرئيسية
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-28 pt-4 sm:px-6 sm:pt-6 md:pb-12">
      <div className="mb-5 flex items-center justify-between gap-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <Logo size="lg" />
          <div className="min-w-0">
            <h1 className="text-xl font-black text-[var(--text-primary)] sm:text-2xl">
              انضم كمقدّم خدمة
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              سجّل بياناتك مرة واحدة لاستقبال طلبات مستمرة مضمونة من عون
            </p>
          </div>
        </div>
        {!bannerFailed && (
          <img
            src="/assets/awn-banner.png"
            alt="شخصية مقدّم خدمة عون"
            onError={() => setBannerFailed(true)}
            className="hidden h-20 w-20 shrink-0 rounded-2xl object-contain sm:block"
          />
        )}
      </div>

      <WorkerRegistrationForm
        mode="self"
        onSuccess={(result) => setCreated(result)}
      />
    </div>
  );
}
