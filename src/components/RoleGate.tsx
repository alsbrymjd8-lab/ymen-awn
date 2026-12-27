import type { CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Briefcase, LogIn, UserPlus, Wrench } from 'lucide-react';
import { setSelectedRole } from '../utils/rolePreference';
import { Logo } from './Logo';

interface RoleGateProps {
  onSelectRole: () => void;
}

const delayStyle = (ms: number): CSSProperties => ({
  ['--role-delay' as string]: `${ms}ms`,
});

/**
 * شاشة اختيار الدور ببطاقتين فقط — تظهر داخل تطبيق أندرويد (APK) عند أول فتح على (/)
 * أو عند فتح المنصة بالمعامل الاختياري ?preview_app=1 للاختبار على اللابتوب.
 * الموقع العادي بدون هذا المعامل يفتح الصفحة الرئيسية فوراً.
 */
export function RoleGate({ onSelectRole }: RoleGateProps) {
  const navigate = useNavigate();

  const chooseCustomer = () => {
    setSelectedRole('customer');
    onSelectRole();
    navigate('/', { replace: true });
  };

  const chooseWorkerPath = (path: '/register-worker' | '/worker/login') => {
    setSelectedRole('worker');
    onSelectRole();
    navigate(path);
  };

  return (
    <section
      aria-label="اختيار الدور"
      className="perspective-stage mx-auto flex w-full min-w-0 max-w-md flex-1 flex-col justify-center overflow-x-clip px-4 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-[max(1.75rem,env(safe-area-inset-top))]"
    >
      {/* الترويسة والشعار مع هالة قرمزية ناعمة وعبارة ترحيبية */}
      <header
        style={delayStyle(0)}
        className="role-enter mb-7 flex w-full min-w-0 flex-col items-center text-center"
      >
        <div className="relative flex items-center justify-center">
          <span
            aria-hidden="true"
            className="role-logo-glow pointer-events-none absolute h-40 w-40 rounded-full"
          />
          <Logo size="lg" className="role-logo-frame relative" />
        </div>

        <h1 className="mt-3 text-[2rem] font-black leading-none tracking-tight text-[var(--text-primary)]">
          عون
        </h1>

        <div className="mt-3 flex w-full max-w-[290px] items-center justify-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-px flex-1 bg-gradient-to-l from-[#D6192C]/45 to-transparent dark:from-[#E52B3E]/55"
          />
          <p className="shrink-0 text-[15px] font-extrabold text-[var(--text-primary)] sm:text-base">
            مرحباً بكم في عون
          </p>
          <span
            aria-hidden="true"
            className="h-px flex-1 bg-gradient-to-r from-[#D6192C]/45 to-transparent dark:from-[#E52B3E]/55"
          />
        </div>

        <p className="mt-1 text-xs font-medium text-[var(--text-secondary)] sm:text-[13px]">
          منصتك الموثوقة للكفاءات والخدمات
        </p>
      </header>

      {/* البطاقتان فقط بدون أي شريط تنقل سفلي أو روابط إضافية */}
      <div className="flex w-full min-w-0 flex-col gap-4">
        {/* البطاقة 1 — مسار العميل (الأكبر والأقوى بصرياً) */}
        <div style={delayStyle(120)} className="role-enter w-full min-w-0">
          <button
            type="button"
            onClick={chooseCustomer}
            className="role-card-primary group flex w-full min-w-0 cursor-pointer flex-col items-stretch gap-5 rounded-[28px] p-5 text-right text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D6192C] active:scale-[0.985] sm:p-6"
          >
            {/* لمعة علوية داخلية هادئة */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -left-10 -top-12 h-36 w-36 rounded-full bg-white/[0.12] blur-2xl"
            />

            <div className="relative z-10 flex w-full min-w-0 items-center gap-3.5">
              <span className="inline-flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/18 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_6px_14px_-4px_rgba(90,6,14,0.38)] transition-transform duration-200 group-hover:-translate-y-0.5 group-active:translate-y-0">
                <Wrench className="h-[26px] w-[26px]" strokeWidth={2.2} />
              </span>

              <div className="min-w-0 flex-1">
                <span className="block text-[21px] font-black leading-tight tracking-tight sm:text-2xl">
                  اختر كفاءتك الآن
                </span>
                <span className="mt-1.5 block text-[13px] font-medium leading-relaxed text-white/90 sm:text-sm">
                  نوفّر لك أمهر الحرفيين، الفنيين، وموظفي الشركات
                </span>
              </div>
            </div>

            <div className="relative z-10 flex w-full flex-col items-center gap-2.5">
              <span className="role-cta-pill inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-full bg-white px-5 py-2.5 text-[15px] font-black text-[#D6192C] group-hover:-translate-y-0.5 group-active:translate-y-0 sm:text-base">
                <span>اطلب الآن</span>
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#D6192C] text-white transition-transform duration-200 group-hover:-translate-x-0.5">
                  <ArrowLeft className="h-4 w-4" strokeWidth={2.6} />
                </span>
              </span>

              <span className="block text-center text-[11px] font-semibold text-white/90 sm:text-xs">
                وصول سريع • ضمان عون • سعر شامل
              </span>
            </div>
          </button>
        </div>

        {/* البطاقة 2 — مسار مقدّم الخدمة (الأهدأ والأصغر نسبياً) */}
        <div style={delayStyle(240)} className="role-enter w-full min-w-0">
          <div className="role-card-secondary flex w-full min-w-0 flex-col gap-4 rounded-[26px] p-4.5 text-right text-white sm:p-5">
            <div className="flex w-full min-w-0 items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-white/[0.07] text-white/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                <Briefcase className="h-5 w-5" strokeWidth={2.1} />
              </span>

              <div className="min-w-0 flex-1">
                <span className="block text-[18px] font-extrabold leading-tight sm:text-[19px]">
                  انضم كمقدّم خدمة
                </span>
                <span className="mt-1 block text-xs font-medium leading-5 text-white/72 sm:text-[13px]">
                  للحرفيين والفنيين وموظفي الشركات
                </span>
              </div>
            </div>

            <div className="grid w-full grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => chooseWorkerPath('/register-worker')}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-[#D6192C] px-2.5 py-2.5 text-[13px] font-black text-white shadow-[0_6px_14px_-6px_rgba(214,25,44,0.65)] transition hover:bg-[#BE1526] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-[0.985] sm:text-sm"
              >
                <UserPlus className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">تسجيل جديد</span>
              </button>

              <button
                type="button"
                onClick={() => chooseWorkerPath('/worker/login')}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/[0.07] px-2.5 py-2.5 text-[13px] font-extrabold text-white transition hover:border-white/30 hover:bg-white/[0.14] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-[0.985] sm:text-sm"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">دخول لحسابي</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
