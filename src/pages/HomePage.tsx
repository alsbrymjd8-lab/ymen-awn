import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  ClipboardList,
  PhoneCall,
  ShieldCheck,
  Star,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { CategoryIcon } from '../components/CategoryIcon';
import { SERVICE_CATEGORIES } from '../data/categories';

const HOW_IT_WORKS_STEPS = [
  {
    step: '1',
    title: 'اختر الخدمة وأرسل طلبك',
    description: 'حدد نوع الشغل والحي والموعد المناسب في أقل من دقيقة بدون الحاجة لتسجيل حساب.',
    icon: ClipboardList,
  },
  {
    step: '2',
    title: 'نتواصل معك ونرشح لك أفضل معلم قريب منك',
    description: 'تراجع إدارة يمن عون طلبك وتوجهه لأقرب عامل موثق ومتاح في منطقتك وتنسق الموعد.',
    icon: PhoneCall,
  },
  {
    step: '3',
    title: 'يتم الشغل وتقيّم الخدمة',
    description: 'ينفذ المعلم العمل بإتقان، ونتابع معك للتأكد من رضاك التام وجودة التنفيذ.',
    icon: Star,
  },
];

export function HomePage() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col">
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden bg-[#0F172A] px-4 py-12 text-white sm:px-6 sm:py-16">
        <div
          className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-amber-500/10 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-5xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-bold text-amber-300">
            <ShieldCheck className="h-4 w-4 text-[#F59E0B]" />
            <span>وساطة مُدارة وموثوقة في اليمن</span>
          </div>

          <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl">
            عَونك في كل شغل
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-lg sm:leading-8">
            اطلب مرنج، مبلط، عامل نظافة، زجاج، إخراج مخلفات، أو مقاول موثوق لباب بيتك بسرعة وأمان
          </p>

          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Link
              to="/order"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-7 py-3.5 text-base font-extrabold text-[#0F172A] shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 active:scale-[0.98]"
            >
              <Wrench className="h-5 w-5" />
              <span>اطلب عاملاً الآن</span>
            </Link>

            <Link
              to="/register-worker"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800/80 px-7 py-3.5 text-base font-bold text-white transition hover:border-amber-400/60 hover:bg-slate-800 active:scale-[0.98]"
            >
              <UserPlus className="h-5 w-5 text-[#F59E0B]" />
              <span>سجّل معنا كعامل</span>
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              بدون تسجيل حساب للعميل
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              معلمون مفحوصون وموثقون
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              تنسيق ومتابعة عبر الإدارة
            </span>
          </div>
        </div>
      </section>

      {/* 2. Categories Grid */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="mb-6 flex flex-col gap-1 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-black text-[#0F172A] sm:text-2xl">
              اختر الخدمة التي تحتاجها
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              اضغط على أي مهنة للانتقال مباشرة إلى نموذج الطلب وتحديدها تلقائياً
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-3">
          {SERVICE_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => navigate(`/order?category=${category.id}`)}
              className="group flex flex-col items-start justify-between rounded-2xl border border-slate-200/90 bg-white p-4 text-right shadow-xs transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-md active:scale-[0.99] sm:p-5"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-[#0F172A] transition group-hover:bg-[#0F172A] group-hover:text-[#F59E0B]">
                  <CategoryIcon name={category.iconName} className="h-6 w-6" />
                </div>
                <ArrowLeft className="h-4 w-4 text-slate-300 transition group-hover:-translate-x-1 group-hover:text-[#F59E0B]" />
              </div>

              <div className="mt-3.5">
                <h3 className="text-sm font-extrabold text-[#0F172A] sm:text-base">
                  {category.label}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                  {category.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. How Awn Works */}
      <section className="border-y border-slate-200/80 bg-white px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800">
              خطوات واضحة وسريعة
            </span>
            <h2 className="mt-2 text-xl font-black text-[#0F172A] sm:text-2xl">
              كيف يعمل يمن عون؟
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              نضمن لك تجربة مرتبة تبدأ من طلبك وتنتهي بإنجاز الشغل على أكمل وجه
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3 md:gap-6">
            {HOW_IT_WORKS_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 sm:p-6"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F172A] text-[#F59E0B]">
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-sm font-black text-amber-800">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-extrabold text-[#0F172A]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-6 text-slate-600 sm:text-sm">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Join as a Worker CTA */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="overflow-hidden rounded-3xl bg-gradient-to-l from-[#0F172A] to-slate-800 p-6 text-white shadow-xl sm:p-10">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-[#F59E0B]">
                <BadgeCheck className="h-4 w-4" />
                <span>التسجيل مجاني 100%</span>
              </div>
              <h2 className="mt-3 text-2xl font-black text-white sm:text-3xl">
                انضم كمعلم أو عامل في يمن عون
              </h2>
              <p className="mt-2.5 text-sm leading-7 text-slate-300 sm:text-base">
                هل لديك خبرة في الرنج، التبليط، السباكة، الكهرباء، النظافة، الزجاج، أو المقاولات؟ سجّل بياناتك مجاناً لتصلك طلبات العملاء الجادين في منطقتك مباشرة عبر الواتساب.
              </p>
            </div>

            <Link
              to="/register-worker"
              className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-7 py-4 text-base font-extrabold text-[#0F172A] shadow-lg transition hover:bg-amber-400 active:scale-[0.98] md:w-auto"
            >
              <UserPlus className="h-5 w-5" />
              <span>سجّل الآن مجاناً</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
