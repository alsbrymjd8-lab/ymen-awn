import { useNavigate } from 'react-router-dom';
import { Briefcase, LogIn, UserPlus, Wrench } from 'lucide-react';
import { setSelectedRole } from '../utils/rolePreference';
import { Logo } from './Logo';
import { TiltCard } from './TiltCard';

interface RoleGateProps {
  onSelectRole: () => void;
}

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
      className="perspective-stage mx-auto flex w-full min-w-0 max-w-md flex-1 flex-col justify-center overflow-x-clip px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))]"
    >
      {/* الأعلى: الشعار واسم المنصة */}
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <div>
          <Logo size="lg" className="h-16 w-16 shadow-[var(--shadow-float)]" />
        </div>
        <h1 className="text-3xl font-black tracking-tight text-[var(--text-primary)]">
          عون
        </h1>
      </div>

      {/* البطاقتان فقط بدون أي روابط أو أزرار إضافية أسفلهما */}
      <div className="space-y-4">
        {/* البطاقة 1 — العميل */}
        <TiltCard className="rounded-3xl" maxTilt={5}>
          <button
            type="button"
            onClick={chooseCustomer}
            className="card-3d card-3d-primary flex w-full flex-col items-start gap-4 rounded-3xl bg-[var(--brand-primary)] p-6 text-right text-white transition hover:bg-[var(--brand-primary-hover)]"
          >
            <span className="icon-3d-layered inline-flex h-13 w-13 items-center justify-center rounded-2xl bg-white/20 text-white">
              <Wrench className="h-6.5 w-6.5" strokeWidth={2.2} />
            </span>

            <div className="card-3d-pop w-full">
              <span className="block text-2xl font-extrabold leading-tight sm:text-[26px]">
                أطلب خدمة
              </span>
              <span className="mt-1.5 block text-sm font-medium opacity-90">
                فنيون، حرفيون، وأعمال يومية
              </span>
            </div>
          </button>
        </TiltCard>

        {/* البطاقة 2 — مقدّم الخدمة */}
        <TiltCard className="min-w-0 rounded-3xl" maxTilt={4}>
          <div className="card-3d card-3d-secondary flex w-full min-w-0 flex-col items-start gap-4 rounded-3xl bg-[var(--brand-secondary)] p-5 text-right text-white dark:border dark:border-[var(--border-soft)] sm:p-6">
            <span className="icon-3d-layered inline-flex h-13 w-13 items-center justify-center rounded-2xl bg-[var(--brand-primary)]/25 text-white ring-1 ring-white/15">
              <Briefcase className="h-6.5 w-6.5" strokeWidth={2.2} />
            </span>

            <div className="card-3d-pop w-full">
              <span className="block text-xl font-bold leading-tight">
                انضم كمقدّم خدمة
              </span>
              <span className="mt-1.5 block text-xs leading-5 opacity-85 sm:text-sm">
                لأصحاب الحرف والفنيين والأعمال اليومية — سجّل أو تابع طلباتك ومستحقاتك.
              </span>
            </div>

            {/* الزران الفرعيان ظاهران مباشرة جنباً إلى جنب */}
            <div className="card-3d-pop grid w-full grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => chooseWorkerPath('/register-worker')}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[var(--brand-primary)] px-3 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-[var(--brand-primary-hover)] active:scale-95 sm:text-sm"
              >
                <UserPlus className="h-4 w-4 shrink-0" />
                <span>تسجيل جديد</span>
              </button>

              <button
                type="button"
                onClick={() => chooseWorkerPath('/worker/login')}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-white/25 bg-white/10 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-white/20 active:scale-95 sm:text-sm"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                <span>دخول لحسابي</span>
              </button>
            </div>
          </div>
        </TiltCard>
      </div>
    </section>
  );
}
