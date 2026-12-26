import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ClipboardCheck,
  Clock,
  CreditCard,
  FilePlus2,
  Landmark,
  PlusCircle,
  RefreshCw,
  Settings,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import type { OrderRecord, WorkerRecord } from '../../types';
import {
  computeAdminFinancialSummary,
  formatYerAmount,
  type FinancePeriod,
} from '../../utils/adminFinance';

interface AdminDashboardTabProps {
  orders: OrderRecord[];
  workers: WorkerRecord[];
  agentsCount: number;
  adminName: string;
  onRefresh: () => Promise<void>;
  onNavigateOrders: (opts?: { status?: string; emergency?: boolean }) => void;
  onNavigateProfiles: (filter?: string) => void;
  onNavigateAgents: () => void;
  onNavigateWalletSettings: () => void;
}

const PERIOD_OPTIONS: ReadonlyArray<{ key: FinancePeriod; label: string }> = [
  { key: 'today', label: 'اليوم' },
  { key: 'month', label: 'هذا الشهر' },
  { key: 'all', label: 'الكل' },
];

export function AdminDashboardTab({
  orders,
  workers,
  agentsCount,
  adminName,
  onRefresh,
  onNavigateOrders,
  onNavigateProfiles,
  onNavigateAgents,
  onNavigateWalletSettings,
}: AdminDashboardTabProps) {
  const [period, setPeriod] = useState<FinancePeriod>('month');
  const [referenceTime] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);

  const attention = useMemo(() => {
    const openEmergency = orders.filter(
      (o) => o.is_emergency && o.status !== 'completed' && o.status !== 'cancelled'
    ).length;
    const newOrders = orders.filter((o) => o.status === 'new').length;
    const workerQuoted = orders.filter((o) => o.status === 'worker_quoted').length;
    const paymentSubmitted = orders.filter((o) => o.status === 'payment_submitted').length;
    const pendingClosure = orders.filter((o) => o.status === 'pending_admin_review').length;

    const pendingProfiles = workers.filter((w) => w.status === 'pending_review').length;
    const resubmittedDocs = workers.filter(
      (w) => w.status === 'pending_review' && Boolean(w.docs_resubmitted_at)
    ).length;
    const profileUpdates = workers.filter((w) => w.profile_update_needs_review).length;
    const reactivationRequests = workers.filter((w) => Boolean(w.reactivation_requested_at)).length;

    return {
      openEmergency,
      newOrders,
      workerQuoted,
      paymentSubmitted,
      pendingClosure,
      pendingProfiles,
      resubmittedDocs,
      profileUpdates,
      reactivationRequests,
    };
  }, [orders, workers]);

  const finance = useMemo(
    () => computeAdminFinancialSummary(orders, period, referenceTime),
    [orders, period, referenceTime]
  );

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* ترحيب مختصر */}
      <div className="card-3d card-3d-secondary flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-[var(--brand-secondary)] p-5 text-white">
        <div>
          <p className="text-[11px] font-bold text-slate-300">
            غرفة المتابعة والقرار اليومي — منصة عون
          </p>
          <h1 className="mt-0.5 text-lg font-black sm:text-xl">أهلاً، {adminName}</h1>
          <p className="mt-0.5 text-xs text-slate-300">
            {orders.length} طلبات مسجّلة • {workers.length} ملف مقدّم خدمة • {agentsCount} مناديب
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleManualRefresh()}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-white/12 px-3.5 py-2.5 text-xs font-extrabold text-white transition hover:bg-white/20 active:scale-95"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>تحديث الآن</span>
        </button>
      </div>

      {/* 1) صف «تحتاج تدخّلك الآن» */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4.5 w-4.5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
          <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
            تحتاج تدخّلك الآن
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {/* طوارئ مفتوحة */}
          <button
            type="button"
            onClick={() => onNavigateOrders({ emergency: true })}
            className="card-3d flex flex-col items-start gap-1.5 rounded-2xl border border-[var(--brand-emergency)]/45 bg-[var(--brand-emergency-soft)] p-3.5 text-right transition hover:scale-[1.01]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-emergency)] text-white">
              <Zap className="h-4 w-4 fill-white" />
            </span>
            <strong className="text-2xl font-black text-[var(--brand-emergency)]">
              {attention.openEmergency}
            </strong>
            <span className="text-[11px] font-black text-[var(--brand-emergency)]">
              طلبات طوارئ مفتوحة
            </span>
          </button>

          {/* طلبات جديدة بانتظار التسعير */}
          <button
            type="button"
            onClick={() => onNavigateOrders({ status: 'new' })}
            className="card-3d flex flex-col items-start gap-1.5 rounded-2xl border border-sky-500/35 bg-sky-500/10 p-3.5 text-right transition hover:scale-[1.01]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-600 text-white">
              <PlusCircle className="h-4 w-4" />
            </span>
            <strong className="text-2xl font-black text-sky-700 dark:text-sky-300">
              {attention.newOrders}
            </strong>
            <span className="text-[11px] font-extrabold text-[var(--text-primary)]">
              طلبات جديدة للتسعير
            </span>
          </button>

          {/* سندات دفع بانتظار التحقق */}
          <button
            type="button"
            onClick={() => onNavigateOrders({ status: 'payment_submitted' })}
            className="card-3d flex flex-col items-start gap-1.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-right transition hover:scale-[1.01]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-600 text-white">
              <CreditCard className="h-4 w-4" />
            </span>
            <strong className="text-2xl font-black text-amber-700 dark:text-amber-300">
              {attention.paymentSubmitted}
            </strong>
            <span className="text-[11px] font-extrabold text-[var(--text-primary)]">
              سندات دفع للتحقق
            </span>
          </button>

          {/* بانتظار الإغلاق والمراجعة */}
          <button
            type="button"
            onClick={() => onNavigateOrders({ status: 'pending_admin_review' })}
            className="card-3d flex flex-col items-start gap-1.5 rounded-2xl border border-orange-500/35 bg-orange-500/10 p-3.5 text-right transition hover:scale-[1.01]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-orange-600 text-white">
              <ClipboardCheck className="h-4 w-4" />
            </span>
            <strong className="text-2xl font-black text-orange-700 dark:text-orange-300">
              {attention.pendingClosure}
            </strong>
            <span className="text-[11px] font-extrabold text-[var(--text-primary)]">
              بانتظار الإغلاق والمراجعة
            </span>
          </button>

          {/* ملفات جديدة بانتظار المراجعة */}
          <button
            type="button"
            onClick={() => onNavigateProfiles('pending_review')}
            className="card-3d flex flex-col items-start gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5 text-right transition hover:border-[var(--brand-primary)]/45"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <Users className="h-4 w-4" />
            </span>
            <strong className="text-2xl font-black text-[var(--text-primary)]">
              {attention.pendingProfiles}
            </strong>
            <span className="text-[11px] font-extrabold text-[var(--text-secondary)]">
              ملفات جديدة للمراجعة
            </span>
          </button>

          {/* وثائق أعيد رفعها من المندوبين */}
          <button
            type="button"
            onClick={() => onNavigateProfiles('resubmitted')}
            className="card-3d flex flex-col items-start gap-1.5 rounded-2xl border border-sky-500/35 bg-sky-500/8 p-3.5 text-right transition hover:scale-[1.01]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-700 text-white">
              <FilePlus2 className="h-4 w-4" />
            </span>
            <strong className="text-2xl font-black text-sky-700 dark:text-sky-300">
              {attention.resubmittedDocs}
            </strong>
            <span className="text-[11px] font-extrabold text-[var(--text-primary)]">
              وثائق أُعيد رفعها (مندوبين)
            </span>
          </button>

          {/* تحديثات ملفات مهنية وصور أعمال */}
          <button
            type="button"
            onClick={() => onNavigateProfiles('updates')}
            className="card-3d flex flex-col items-start gap-1.5 rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] p-3.5 text-right transition hover:scale-[1.01]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-accent)] text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <strong className="text-2xl font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              {attention.profileUpdates}
            </strong>
            <span className="text-[11px] font-extrabold text-[var(--text-primary)]">
              تحديثات ملف مهني وصور
            </span>
          </button>

          {/* تسعيرات حرفيين بانتظار الاعتماد */}
          {attention.workerQuoted > 0 && (
            <button
              type="button"
              onClick={() => onNavigateOrders({ status: 'worker_quoted' })}
              className="card-3d flex flex-col items-start gap-1.5 rounded-2xl border border-fuchsia-500/35 bg-fuchsia-500/10 p-3.5 text-right transition hover:scale-[1.01]"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-fuchsia-600 text-white">
                <Clock className="h-4 w-4" />
              </span>
              <strong className="text-2xl font-black text-fuchsia-700 dark:text-fuchsia-300">
                {attention.workerQuoted}
              </strong>
              <span className="text-[11px] font-extrabold text-[var(--text-primary)]">
                تسعيرات حرفيين للاعتماد
              </span>
            </button>
          )}

          {/* طلبات إعادة تفعيل حسابات خاملة */}
          {attention.reactivationRequests > 0 && (
            <button
              type="button"
              onClick={() => onNavigateProfiles('reactivation_requested')}
              className="card-3d flex flex-col items-start gap-1.5 rounded-2xl border border-zinc-500/35 bg-zinc-500/10 p-3.5 text-right transition hover:scale-[1.01]"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-700 text-white">
                <RefreshCw className="h-4 w-4" />
              </span>
              <strong className="text-2xl font-black text-zinc-700 dark:text-zinc-200">
                {attention.reactivationRequests}
              </strong>
              <span className="text-[11px] font-extrabold text-[var(--text-primary)]">
                طلبات إعادة تفعيل
              </span>
            </button>
          )}
        </div>
      </section>

      {/* 2) الملخص المالي المفصول تماماً */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark className="h-4.5 w-4.5 text-[var(--text-primary)]" />
            <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
              الملخص المالي المفصول
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="الفترة الزمنية للملخص المالي"
            className="inline-flex rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-1 shadow-xs"
          >
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPeriod(opt.key)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-black transition ${
                    active
                      ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {/* الكتلة الأولى — إيرادات ودخل منصة «عون» */}
          <article className="card-3d space-y-3.5 rounded-3xl border-2 border-[var(--brand-primary)]/40 bg-[var(--surface-card)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                  <TrendingUp className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)] sm:text-base">
                    1) إيرادات ودخل منصة «عون»
                  </h3>
                  <p className="text-[11px] font-bold text-[var(--text-secondary)]">
                    صافي عمولات المنصة فقط — لا تشمل أجور الحرفيين أو رواتب الموظفين
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-2xl bg-[var(--brand-primary-soft)] p-3.5">
                <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                  صافي دخل منصة «عون» (مكتمل)
                </span>
                <strong className="mt-1 block text-2xl font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                  {formatYerAmount(finance.netPlatformIncome)}{' '}
                  <span className="text-xs font-extrabold">ر.ي</span>
                </strong>
                <span className="mt-0.5 block text-[10px] font-bold text-[var(--text-secondary)]">
                  {finance.completedOrdersCount} طلبات مكتملة في الفترة
                </span>
              </div>

              <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5">
                <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                  عمولات تقديرية (نشطة)
                </span>
                <strong className="mt-1 block text-xl font-black text-[var(--text-primary)]">
                  {formatYerAmount(finance.estimatedActiveCommissions)}{' '}
                  <span className="text-xs font-bold">ر.ي</span>
                </strong>
                <span className="mt-0.5 block text-[10px] font-bold text-[var(--text-secondary)]">
                  {finance.activePricedOrdersCount} طلبات نشطة مسعّرة
                  {finance.activeEmployeeB2bCommissions > 0
                    ? ` (منها ${formatYerAmount(finance.activeEmployeeB2bCommissions)} ر.ي B2B)`
                    : ''}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 text-xs font-bold">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">عمولة العملاء (الطلبات العادية):</span>
                <span className="text-[var(--text-primary)]">{formatYerAmount(finance.customerNormalCommissions)} ر.ي</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">عمولة الطوارئ:</span>
                <span className="text-[var(--brand-emergency)]">{formatYerAmount(finance.emergencyCommissions)} ر.ي</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">عمولة الحرفيين بدون لوحة (no_dashboard):</span>
                <span className="text-[var(--text-primary)]">{formatYerAmount(finance.workerNoDashboardCommissions)} ر.ي</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">عمولة توظيف الشركات (B2B):</span>
                <span className="text-indigo-700 dark:text-indigo-300">{formatYerAmount(finance.employeeB2bCommissions)} ر.ي</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[var(--border-soft)] pt-1.5">
                <span className="text-rose-700 dark:text-rose-300">ناقص: خصومات الولاء المطبّقة:</span>
                <span className="text-rose-700 dark:text-rose-300">
                  − {formatYerAmount(finance.totalLoyaltyDiscounts)} ر.ي
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[var(--border-soft)] pt-1.5 text-sm font-black">
                <span className="text-[var(--text-primary)]">صافي دخل منصة «عون»:</span>
                <span className="text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                  {formatYerAmount(finance.netPlatformIncome)} ر.ي
                </span>
              </div>
            </div>
          </article>

          {/* الكتلة الثانية — أمانات ومستحقات مقدّمي الخدمة (ليست دخلاً للمنصة) */}
          <article className="card-3d space-y-3.5 rounded-3xl border-2 border-[#22252A]/45 bg-[var(--surface-card)] p-4 dark:border-slate-500/45 sm:p-5">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#22252A] text-white dark:bg-slate-700">
                  <Wallet className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                    2) أمانات ومستحقات مقدّمي الخدمة
                  </h3>
                  <p className="text-[11px] font-bold text-[var(--text-secondary)]">
                    ليست دخلاً للمنصة — الطلبات اليومية فقط (تُستثنى رواتب B2B)
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5">
                <span className="block text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  أجور معلّقة / غير محوَّلة
                </span>
                <strong className="mt-1 block text-2xl font-black text-amber-800 dark:text-amber-300">
                  {formatYerAmount(finance.unpaidWorkerWages)}{' '}
                  <span className="text-xs font-extrabold">ر.ي</span>
                </strong>
                <span className="mt-0.5 block text-[10px] font-bold text-amber-700/90 dark:text-amber-300/80">
                  {finance.unpaidOrdersCount} طلبات مكتملة أو بانتظار الإغلاق
                </span>
              </div>

              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                <span className="block text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                  أجور محوَّلة سابقاً (مدفوعة)
                </span>
                <strong className="mt-1 block text-xl font-black text-emerald-800 dark:text-emerald-300">
                  {formatYerAmount(finance.paidWorkerWages)}{' '}
                  <span className="text-xs font-bold">ر.ي</span>
                </strong>
                <span className="mt-0.5 block text-[10px] font-bold text-emerald-700/90 dark:text-emerald-300/80">
                  {finance.paidOrdersCount} حوالات موثّقة
                </span>
              </div>
            </div>

            <div className="space-y-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 text-xs font-bold">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">مكافآت سرعة الطوارئ اليدوية:</span>
                <span className="text-emerald-700 dark:text-emerald-300">
                  + {formatYerAmount(finance.totalEmergencySpeedBonuses)} ر.ي
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">خصومات الإنذارات:</span>
                <span className="text-rose-700 dark:text-rose-300">
                  − {formatYerAmount(finance.totalWarningDeductions)} ر.ي
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">رسوم الحوالات المخصومة من الأجور:</span>
                <span className="text-[var(--text-primary)]">
                  − {formatYerAmount(finance.totalTransferFees)} ر.ي
                </span>
              </div>
            </div>

            {/* سطر مرجعي منفصل للطلبات الملغاة (إن وُجدت) */}
            {finance.cancelledOrdersCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/8 px-3.5 py-2.5 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>مرجع الطلبات الملغاة ({finance.cancelledOrdersCount}):</span>
                </span>
                <span className="text-[var(--text-primary)]">
                  استرجاع للعملاء: <strong>{formatYerAmount(finance.totalRefunds)} ر.ي</strong>
                  {' • '}
                  خصم مواصلات: <strong>{formatYerAmount(finance.totalCancellationFees)} ر.ي</strong>
                </span>
              </div>
            )}
          </article>
        </div>

        <p className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-4 py-2.5 text-center text-[11px] font-extrabold text-[var(--text-secondary)]">
          عمولات عون معزولة محاسبياً عن أمانات مقدّمي الخدمة، ورواتب التوظيف (B2B) لا تمر عبر المنصة.
        </p>
      </section>

      {/* 3) أزرار اختصار سريعة */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-black text-[var(--text-primary)]">اختصارات سريعة</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigateOrders({ status: 'new' })}
            className="card-3d flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-3 text-xs font-black text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45"
          >
            <PlusCircle className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
            <span>فتح الطلبات الجديدة</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateProfiles('pending_review')}
            className="card-3d flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-3 text-xs font-black text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45"
          >
            <Users className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
            <span>مراجعة الملفات</span>
          </button>

          <button
            type="button"
            onClick={onNavigateAgents}
            className="card-3d flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-3 text-xs font-black text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45"
          >
            <UserCheck className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
            <span>إضافة مندوب</span>
          </button>

          <button
            type="button"
            onClick={onNavigateWalletSettings}
            className="card-3d flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-3 text-xs font-black text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45"
          >
            <Settings className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
            <span>إعدادات المحفظة</span>
          </button>
        </div>
      </section>
    </div>
  );
}
