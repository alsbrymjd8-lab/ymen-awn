import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Eye,
  Loader2,
  MessageCircle,
  PhoneCall,
  Save,
  Search,
  Star,
  UserCheck,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';
import { dataAdapter } from '../../services/dataService';
import type {
  District,
  Governorate,
  OrderRecord,
  OrderStatusV2,
  PayoutMethod,
  PayoutStatus,
  Trade,
  WorkerRecord,
} from '../../types';
import { formatYerAmount } from '../../utils/adminFinance';
import { normalizeArabic } from '../../utils/arabicSearch';
import { buildWhatsAppUrl } from '../../utils/phone';

const STATUS_FILTERS: ReadonlyArray<{ key: 'all' | OrderStatusV2; label: string }> = [
  { key: 'all', label: 'الكل' },
  { key: 'new', label: 'جديد' },
  { key: 'quoted', label: 'تم التسعير' },
  { key: 'payment_submitted', label: 'بانتظار التحقق' },
  { key: 'confirmed', label: 'مؤكد' },
  { key: 'pending_admin_review', label: 'بانتظار الإغلاق' },
  { key: 'completed', label: 'مكتمل' },
  { key: 'cancelled', label: 'ملغي' },
];

const STATUS_BADGE: Record<OrderStatusV2, { label: string; cls: string }> = {
  new: { label: 'جديد', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  quoted: { label: 'تم التسعير', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' },
  payment_submitted: {
    label: 'بانتظار التحقق',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  confirmed: {
    label: 'مؤكد',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  pending_admin_review: {
    label: 'بانتظار الإغلاق',
    cls: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
  completed: {
    label: 'مكتمل',
    cls: 'bg-emerald-600 text-white',
  },
  cancelled: {
    label: 'ملغي',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
};

function isActiveEmergency(order: OrderRecord): boolean {
  return order.is_emergency && order.status !== 'completed' && order.status !== 'cancelled';
}

interface OrdersTabProps {
  orders: OrderRecord[];
  workers: WorkerRecord[];
  trades: Trade[];
  governorates: Governorate[];
  districts: District[];
  statusFilter: 'all' | OrderStatusV2;
  emergencyOnly: boolean;
  onStatusFilterChange: (next: 'all' | OrderStatusV2) => void;
  onEmergencyOnlyChange: (next: boolean) => void;
  onRefresh: () => Promise<void>;
  onPreviewImage: (src: string, title: string) => void;
}

interface OrderEditorProps {
  order: OrderRecord;
  approvedWorkers: WorkerRecord[];
  trades: Trade[];
  districts: District[];
  tradeName: string;
  generalArea: string;
  onRefresh: () => Promise<void>;
  onPreviewImage: (src: string, title: string) => void;
}

function SectionHeader({
  letter,
  title,
  icon,
  open,
  onToggle,
  highlight,
}: {
  letter: string;
  title: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  highlight?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className={`flex w-full items-center justify-between gap-2 px-3.5 py-3 text-right transition ${
        highlight
          ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
          : 'bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-muted)]/60'
      }`}
    >
      <span className="inline-flex items-center gap-2 text-xs font-black sm:text-sm">
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-[11px] font-black text-white">
          {letter}
        </span>
        {icon}
        <span>{title}</span>
      </span>
      {open ? (
        <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
      ) : (
        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
      )}
    </button>
  );
}

function OrderEditor({
  order,
  approvedWorkers,
  trades,
  districts,
  tradeName,
  generalArea,
  onRefresh,
  onPreviewImage,
}: OrderEditorProps) {
  // إبراز الأقسام تلقائياً حسب المرحلة الحالية لتسهيل العمل اليومي
  const [openSections, setOpenSections] = useState<{
    summary: boolean;
    pricing: boolean;
    payment: boolean;
    closure: boolean;
  }>(() => ({
    summary: true,
    pricing: order.status === 'new' || order.status === 'quoted',
    payment:
      order.status === 'payment_submitted' ||
      order.status === 'confirmed' ||
      order.status === 'pending_admin_review',
    closure:
      order.status === 'confirmed' ||
      order.status === 'pending_admin_review' ||
      order.status === 'completed' ||
      order.status === 'cancelled',
  }));

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const [workerSearch, setWorkerSearch] = useState('');
  const [workerTradeFilter, setWorkerTradeFilter] = useState('');
  const [workerDistrictFilter, setWorkerDistrictFilter] = useState('');
  const [workerGenderFilter, setWorkerGenderFilter] = useState<'all' | 'male' | 'female'>(
    order.preferred_worker_gender === 'male' || order.preferred_worker_gender === 'female'
      ? order.preferred_worker_gender
      : 'all'
  );

  const [assignedWorkerId, setAssignedWorkerId] = useState(order.assigned_worker_id ?? '');
  const [workerWage, setWorkerWage] = useState(
    order.worker_wage !== null ? String(order.worker_wage) : ''
  );
  const [commission, setCommission] = useState(
    order.commission_amount !== null ? String(order.commission_amount) : ''
  );
  const [finalPrice, setFinalPrice] = useState(
    order.final_price !== null ? String(order.final_price) : ''
  );
  const [finalPriceManuallyEdited, setFinalPriceManuallyEdited] = useState(false);
  const [scheduledNote, setScheduledNote] = useState(order.scheduled_at_note ?? '');
  const [adminNotes, setAdminNotes] = useState(order.admin_notes ?? '');

  // Payout
  const [payoutStatus, setPayoutStatus] = useState<PayoutStatus>(order.worker_payout_status);
  const [payoutMethod, setPayoutMethod] = useState<string>(order.payout_method ?? 'jaib');
  const [payoutRef, setPayoutRef] = useState(order.payout_ref_number ?? '');
  const [transferFeeNote, setTransferFeeNote] = useState(order.transfer_fee_note ?? '');
  const [payoutDate, setPayoutDate] = useState(
    order.payout_date ? order.payout_date.slice(0, 10) : ''
  );

  // Cancel
  const [cancelFee, setCancelFee] = useState(
    order.cancellation_fee !== null ? String(order.cancellation_fee) : ''
  );
  const [refundAmount, setRefundAmount] = useState(
    order.refund_amount !== null ? String(order.refund_amount) : ''
  );
  const [cancelNote, setCancelNote] = useState(order.cancellation_note ?? '');

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const handleWageOrCommissionChange = (nextWage: string, nextComm: string) => {
    setWorkerWage(nextWage);
    setCommission(nextComm);
    if (!finalPriceManuallyEdited) {
      const w = Number(nextWage) || 0;
      const c = Number(nextComm) || 0;
      setFinalPrice(w + c > 0 ? String(w + c) : '');
    }
  };

  // ترتيب العمال المعتمدين: المتاحون اليوم أولاً
  const filteredWorkers = useMemo(() => {
    const q = normalizeArabic(workerSearch.trim());
    return [...approvedWorkers]
      .filter((w) => {
        if (workerTradeFilter && !w.trade_ids.includes(workerTradeFilter)) return false;
        if (workerDistrictFilter && w.district_id !== workerDistrictFilter) return false;
        if (workerGenderFilter !== 'all' && (w.gender ?? 'male') !== workerGenderFilter) return false;
        if (q) {
          const hay = normalizeArabic(`${w.full_name} ${w.phone}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.is_available_today) - Number(a.is_available_today));
  }, [
    approvedWorkers,
    workerSearch,
    workerTradeFilter,
    workerDistrictFilter,
    workerGenderFilter,
  ]);

  const selectedWorker = approvedWorkers.find((w) => w.id === assignedWorkerId) ?? null;

  const parseOptionalNum = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  const openSignedFile = async (path: string | null, title: string) => {
    if (!path) return;
    const url = await dataAdapter.getSignedFileUrl('order-files', path, 600);
    if (url) onPreviewImage(url, title);
    else setMsg('تعذّر فتح الصورة حالياً.');
  };

  const runUpdate = async (
    patch: Parameters<typeof dataAdapter.adminUpdateOrder>[1],
    successText: string,
    after?: () => Promise<void>
  ) => {
    setBusy(true);
    setMsg('');
    try {
      await dataAdapter.adminUpdateOrder(order.id, patch);
      if (after) await after();
      setMsg(successText);
      await onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'تعذّر تنفيذ العملية.');
    } finally {
      setBusy(false);
    }
  };

  const trackingUrl = `${window.location.origin}/my-orders`;
  const customerQuoteWaUrl = buildWhatsAppUrl(
    order.customer_phone,
    `مرحباً ${order.customer_name}، تم تسعير طلبك رقم ${order.order_code} (${tradeName}).\nالسعر النهائي الشامل: ${formatYerAmount(parseOptionalNum(finalPrice))} ريال يمني.\nالموعد المقترح: ${scheduledNote || order.preferred_time}.\nلمراجعة التفاصيل والموافقة: ${trackingUrl}`
  );
  const customerDirectWaUrl = buildWhatsAppUrl(
    order.customer_phone,
    `مرحباً ${order.customer_name}، نتواصل معك من فريق عون بخصوص طلبك رقم ${order.order_code} (${tradeName}).`
  );

  const workerDispatchWaUrl = selectedWorker
    ? buildWhatsAppUrl(
        selectedWorker.phone,
        `مرحباً ${selectedWorker.full_name}، تم تأكيد إسناد الطلب ${order.order_code} (${tradeName}) لك.\nالمنطقة العامة: ${generalArea}\nالموعد: ${scheduledNote || order.preferred_time}\nأجرتك الصافية: ${formatYerAmount(parseOptionalNum(workerWage))} ريال.\nملاحظات التنسيق (تضاف يدوياً من فريق عون): `
      )
    : '';

  return (
    <div className="space-y-3 border-t border-[var(--border-soft)] bg-[var(--surface-bg)]/55 p-3.5 text-xs sm:p-4">
      {msg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 font-bold text-emerald-700 dark:text-emerald-300">
          {msg}
        </div>
      )}

      {order.status === 'pending_admin_review' && (
        <div className="flex items-start gap-2 rounded-2xl border border-orange-500/40 bg-orange-500/12 p-3 font-bold text-orange-800 dark:text-orange-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            أبلغنا مقدّم الخدمة بإنجاز هذا الطلب — يرجى التأكد من رضا العميل ثم إغلاق الطلب كمكتمل وتوثيق تحويل الأجر.
          </span>
        </div>
      )}

      {/* القسم أ: ملخص الطلب والعميل */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
        <SectionHeader
          letter="أ"
          title="ملخص الطلب والعميل"
          icon={<PhoneCall className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />}
          open={openSections.summary}
          onToggle={() => toggleSection('summary')}
        />
        {openSections.summary && (
          <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-soft)] p-3.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="font-black text-[var(--text-primary)]">
                العميل: {order.customer_name}
              </p>
              <p dir="ltr" className="text-right font-bold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                {order.customer_phone}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <a
                  href={`tel:${order.customer_phone}`}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-[11px] font-black text-[var(--text-primary)]"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  <span>اتصال</span>
                </a>
                <a
                  href={customerDirectWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-black text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>واتساب العميل</span>
                </a>
              </div>
              <p className="pt-1 text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">المنطقة:</strong> {generalArea || '—'}
              </p>
              <p className="text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">العلامات التفصيلية:</strong>{' '}
                {order.customer_address_notes || 'غير محدد'}
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-[var(--text-primary)]">
                <strong>الخدمة:</strong> {tradeName}
              </p>
              <p className="text-[var(--text-primary)]">
                <strong>الموعد المفضّل:</strong> {order.preferred_time || '—'}
              </p>
              {(order.preferred_worker_gender === 'male' ||
                order.preferred_worker_gender === 'female') && (
                <p className="font-bold text-[var(--text-secondary)]">
                  تفضيل الجنس:{' '}
                  <span
                    className={
                      order.preferred_worker_gender === 'female'
                        ? 'text-fuchsia-700 dark:text-fuchsia-300'
                        : 'text-sky-700 dark:text-sky-300'
                    }
                  >
                    {order.preferred_worker_gender === 'female'
                      ? 'مقدّمة خدمة (أنثى)'
                      : 'مقدّم خدمة (ذكر)'}
                  </span>
                </p>
              )}
              <p className="rounded-xl bg-[var(--surface-bg)] p-2.5 leading-5 text-[var(--text-primary)]">
                {order.details}
              </p>
              {order.order_photo_path && (
                <button
                  type="button"
                  onClick={() =>
                    void openSignedFile(order.order_photo_path, `صورة الطلب ${order.order_code}`)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 font-bold text-[var(--text-primary)] hover:border-[var(--brand-accent)]"
                >
                  <Eye className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                  <span>معاينة صورة الطلب</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* القسم ب: التعيين والتسعير */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
        <SectionHeader
          letter="ب"
          title="التعيين والتسعير"
          icon={<UserCheck className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />}
          open={openSections.pricing}
          onToggle={() => toggleSection('pricing')}
          highlight={order.status === 'new' || order.status === 'quoted'}
        />
        {openSections.pricing && (
          <div className="space-y-3 border-t border-[var(--border-soft)] p-3.5">
            <p className="font-bold text-[var(--text-secondary)]">
              اختيار مقدّم خدمة معتمد (المتاحون اليوم يظهرون أولاً)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  value={workerSearch}
                  onChange={(e) => setWorkerSearch(e.target.value)}
                  placeholder="بحث باسم أو هاتف..."
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-2 pl-2 pr-8 outline-none"
                />
              </div>
              <select
                value={workerTradeFilter}
                onChange={(e) => setWorkerTradeFilter(e.target.value)}
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 outline-none"
              >
                <option value="">كل المهن</option>
                {trades.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <select
                value={workerDistrictFilter}
                onChange={(e) => setWorkerDistrictFilter(e.target.value)}
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 outline-none"
              >
                <option value="">كل المديريات</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="تصفية حسب الجنس"
                value={workerGenderFilter}
                onChange={(e) =>
                  setWorkerGenderFilter(e.target.value as 'all' | 'male' | 'female')
                }
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 font-bold outline-none"
              >
                <option value="all">الجنس: الكل</option>
                <option value="male">ذكر فقط</option>
                <option value="female">أنثى فقط</option>
              </select>
            </div>

            <select
              value={assignedWorkerId}
              onChange={(e) => setAssignedWorkerId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2.5 font-bold outline-none"
            >
              <option value="">— اختر مقدّم الخدمة —</option>
              {filteredWorkers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.is_available_today ? '🟢 متاح اليوم — ' : '⚪ مشغول — '}
                  {w.full_name} [{w.gender === 'female' ? 'أنثى' : 'ذكر'}] ({w.phone})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  أجر مقدّم الخدمة (ر.ي)
                </label>
                <input
                  type="number"
                  value={workerWage}
                  onChange={(e) => handleWageOrCommissionChange(e.target.value, commission)}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 font-bold outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  عمولة عون (ر.ي)
                </label>
                <input
                  type="number"
                  value={commission}
                  onChange={(e) => handleWageOrCommissionChange(workerWage, e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 font-bold outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  السعر النهائي الشامل (ر.ي)
                </label>
                <input
                  type="number"
                  value={finalPrice}
                  onChange={(e) => {
                    setFinalPriceManuallyEdited(true);
                    setFinalPrice(e.target.value);
                  }}
                  className="w-full rounded-xl border border-[var(--brand-accent)]/60 bg-[var(--brand-accent-soft)] px-3 py-2 font-black outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  الموعد المقترح للوصول
                </label>
                <input
                  type="text"
                  value={scheduledNote}
                  onChange={(e) => setScheduledNote(e.target.value)}
                  placeholder="مثال: غداً 9:00 صباحاً"
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runUpdate(
                    {
                      assigned_worker_id: assignedWorkerId || null,
                      worker_wage: parseOptionalNum(workerWage),
                      commission_amount: parseOptionalNum(commission),
                      final_price: parseOptionalNum(finalPrice),
                      scheduled_at_note: scheduledNote.trim() || null,
                      status: 'quoted',
                      admin_notes: adminNotes.trim() || null,
                    },
                    'تم إرسال التسعيرة للعميل بنجاح.'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 font-black text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>إرسال تسعيرة</span>
              </button>

              <a
                href={customerQuoteWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-black text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>واتساب تسعيرة جاهزة للعميل</span>
              </a>
            </div>
          </div>
        )}
      </div>

      {/* القسم ج: الدفع والتنفيذ */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
        <SectionHeader
          letter="ج"
          title="الدفع والتنفيذ"
          icon={<CreditCard className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />}
          open={openSections.payment}
          onToggle={() => toggleSection('payment')}
          highlight={
            order.status === 'payment_submitted' || order.status === 'pending_admin_review'
          }
        />
        {openSections.payment && (
          <div className="space-y-3 border-t border-[var(--border-soft)] p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              {order.payment_receipt_path ? (
                <button
                  type="button"
                  onClick={() =>
                    void openSignedFile(
                      order.payment_receipt_path,
                      `سند الدفع ${order.order_code}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 font-bold text-emerald-700 dark:text-emerald-300"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>معاينة صورة سند الدفع</span>
                </button>
              ) : (
                <span className="rounded-xl bg-[var(--surface-bg)] px-3 py-2 text-[11px] font-bold text-[var(--text-secondary)]">
                  لم يُرفع سند دفع بعد.
                </span>
              )}

              <span
                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-black ${
                  order.payment_verified
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {order.payment_verified ? 'تم تأكيد استلام الدفع ✓' : 'الدفع غير مؤكد بعد'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || !assignedWorkerId}
                onClick={() =>
                  void runUpdate(
                    {
                      assigned_worker_id: assignedWorkerId || null,
                      worker_wage: parseOptionalNum(workerWage),
                      commission_amount: parseOptionalNum(commission),
                      final_price: parseOptionalNum(finalPrice),
                      scheduled_at_note: scheduledNote.trim() || null,
                      payment_verified: true,
                      status: 'confirmed',
                    },
                    'تم تأكيد استلام الدفع وإشعار مقدّم الخدمة.',
                    async () => {
                      if (assignedWorkerId) {
                        const notifTitle = `تم تأكيد الطلب ${order.order_code}`;
                        const notifBody = `خدمة ${tradeName} في ${generalArea} — الموعد: ${scheduledNote || order.preferred_time}. أجرتك المتفق عليها: ${formatYerAmount(parseOptionalNum(workerWage))} ريال.`;
                        await dataAdapter.createNotification({
                          worker_id: assignedWorkerId,
                          order_id: order.id,
                          title: notifTitle,
                          body: notifBody,
                        });
                        await dataAdapter.sendWorkerPush({
                          worker_id: assignedWorkerId,
                          order_id: order.id,
                          title: notifTitle,
                          body: notifBody,
                        });
                      }
                    }
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-accent)] px-3.5 py-2 font-black text-white hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>تأكيد استلام الدفع + إشعار مقدّم الخدمة</span>
              </button>

              {selectedWorker && (
                <a
                  href={workerDispatchWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 font-bold text-emerald-700 dark:text-emerald-300"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>واتساب لمقدّم الخدمة</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* القسم د: الإغلاق وصرف الأجر / الإلغاء المرن */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
        <SectionHeader
          letter="د"
          title="الإغلاق وصرف الأجر / الإلغاء المرن"
          icon={<Wallet className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />}
          open={openSections.closure}
          onToggle={() => toggleSection('closure')}
          highlight={order.status === 'pending_admin_review'}
        />
        {openSections.closure && (
          <div className="space-y-4 border-t border-[var(--border-soft)] p-3.5">
            {/* تقييم العميل وملاحظته إن وُجدت */}
            {order.customer_rating !== null && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs font-bold">
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                  <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                  <span>تقييم العميل: {order.customer_rating}/5</span>
                </span>
                {order.customer_feedback && (
                  <span className="text-[var(--text-primary)]">«{order.customer_feedback}»</span>
                )}
              </div>
            )}

            {(order.status === 'confirmed' || order.status === 'pending_admin_review') && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runUpdate(
                    { status: 'completed', admin_notes: adminNotes.trim() || null },
                    'تم إغلاق الطلب كمكتمل.'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 font-black text-white hover:bg-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>إغلاق الطلب كمكتمل</span>
              </button>
            )}

            {/* صرف مستحقات مقدّم الخدمة */}
            <div className="space-y-2.5 rounded-2xl border border-[#22252A]/20 bg-[var(--surface-bg)] p-3 dark:border-slate-600/40">
              <div className="flex items-center gap-1.5 font-black text-[var(--text-primary)]">
                <Wallet className="h-4 w-4 text-[var(--brand-accent)]" />
                <span>توثيق صرف مستحقات مقدّم الخدمة</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <select
                  value={payoutStatus}
                  onChange={(e) => setPayoutStatus(e.target.value as PayoutStatus)}
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 font-bold outline-none"
                >
                  <option value="unpaid">غير محوّل</option>
                  <option value="paid">تم التحويل</option>
                </select>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value)}
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 font-bold outline-none"
                >
                  <option value="jaib">جيب</option>
                  <option value="other_wallet">محفظة أخرى</option>
                  <option value="hawala">حوالة</option>
                </select>
                <input
                  type="text"
                  value={payoutRef}
                  onChange={(e) => setPayoutRef(e.target.value)}
                  placeholder="رقم الحوالة / العملية"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 outline-none"
                />
                <input
                  type="text"
                  value={transferFeeNote}
                  onChange={(e) => setTransferFeeNote(e.target.value)}
                  placeholder="ملاحظة رسوم الحوالة المخصومة"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 outline-none"
                />
                <input
                  type="date"
                  value={payoutDate}
                  onChange={(e) => setPayoutDate(e.target.value)}
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 outline-none"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runUpdate(
                    {
                      worker_payout_status: payoutStatus,
                      payout_method: (payoutMethod || null) as PayoutMethod | null,
                      payout_ref_number: payoutRef.trim() || null,
                      transfer_fee_note: transferFeeNote.trim() || null,
                      payout_date: payoutDate ? new Date(payoutDate).toISOString() : null,
                    },
                    'تم حفظ بيانات صرف مستحقات مقدّم الخدمة.'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] px-3.5 py-2 font-bold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>حفظ توثيق الصرف</span>
              </button>
            </div>

            {/* الإلغاء المرن (منفصل تماماً عن الصرف) */}
            <div className="space-y-2.5 rounded-2xl border border-rose-500/25 bg-rose-500/6 p-3">
              <p className="font-black text-rose-700 dark:text-rose-300">
                الإلغاء المرن وملاحظات الإدارة الداخلية
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="number"
                  value={cancelFee}
                  onChange={(e) => setCancelFee(e.target.value)}
                  placeholder="خصم المواصلات (ر.ي)"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 outline-none"
                />
                <input
                  type="number"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="مبلغ الاسترجاع للعميل (ر.ي)"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 outline-none"
                />
                <input
                  type="text"
                  value={cancelNote}
                  onChange={(e) => setCancelNote(e.target.value)}
                  placeholder="ملاحظة الإلغاء"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 outline-none"
                />
              </div>
              <textarea
                rows={2}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="ملاحظات داخلية لفريق عون..."
                className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 outline-none"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runUpdate(
                      { admin_notes: adminNotes.trim() || null },
                      'تم حفظ ملاحظات الإدارة.'
                    )
                  }
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3.5 py-2 font-bold text-[var(--text-primary)]"
                >
                  حفظ الملاحظات
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runUpdate(
                      {
                        status: 'cancelled',
                        cancellation_fee: parseOptionalNum(cancelFee),
                        refund_amount: parseOptionalNum(refundAmount),
                        cancellation_note: cancelNote.trim() || null,
                        admin_notes: adminNotes.trim() || null,
                      },
                      'تم إلغاء الطلب وتوثيق الخصم/الاسترجاع.'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 font-black text-white hover:bg-rose-700"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>إلغاء الطلب</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function OrdersTab({
  orders,
  workers,
  trades,
  governorates,
  districts,
  statusFilter,
  emergencyOnly,
  onStatusFilterChange,
  onEmergencyOnlyChange,
  onRefresh,
  onPreviewImage,
}: OrdersTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const tradeMap = useMemo(() => new Map(trades.map((t) => [t.id, t.name])), [trades]);
  const govMap = useMemo(() => new Map(governorates.map((g) => [g.id, g.name])), [governorates]);
  const distMap = useMemo(() => new Map(districts.map((d) => [d.id, d.name])), [districts]);

  const approvedWorkers = useMemo(
    () => workers.filter((w) => w.status === 'approved'),
    [workers]
  );

  // عدّادات المراحل
  const stageCounts = useMemo(() => {
    const counts: Record<'all' | OrderStatusV2, number> = {
      all: orders.length,
      new: 0,
      quoted: 0,
      payment_submitted: 0,
      confirmed: 0,
      pending_admin_review: 0,
      completed: 0,
      cancelled: 0,
    };
    let openEmergency = 0;
    for (const o of orders) {
      counts[o.status] += 1;
      if (isActiveEmergency(o)) openEmergency += 1;
    }
    return { ...counts, openEmergency };
  }, [orders]);

  // بحث + فلترة + تثبيت طلبات الطوارئ النشطة أعلى القائمة
  const filteredOrders = useMemo(() => {
    const q = normalizeArabic(searchQuery.trim());
    return [...orders]
      .filter((o) => {
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (emergencyOnly && !isActiveEmergency(o)) return false;
        if (q) {
          const govName = govMap.get(o.governorate_id) ?? '';
          const distName = o.district_id ? distMap.get(o.district_id) ?? '' : o.custom_area_text ?? '';
          const tradeName = o.trade_id ? tradeMap.get(o.trade_id) ?? '' : o.custom_trade_text ?? '';
          const hay = normalizeArabic(
            `${o.order_code} ${o.customer_name} ${o.customer_phone} ${govName} ${distName} ${tradeName}`
          );
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aPin = isActiveEmergency(a) ? 1 : 0;
        const bPin = isActiveEmergency(b) ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [orders, statusFilter, emergencyOnly, searchQuery, govMap, distMap, tradeMap]);

  return (
    <div className="space-y-3.5">
      {/* شريط البحث والفلتر السريع */}
      <div className="space-y-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث برقم الطلب (AWN-1001)، اسم العميل، الجوال، أو المديرية..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-2.5 pl-4 pr-10 text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
            />
          </div>
          <button
            type="button"
            onClick={() => onEmergencyOnlyChange(!emergencyOnly)}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-xs font-black transition ${
              emergencyOnly
                ? 'border-[var(--brand-emergency)] bg-[var(--brand-emergency)] text-white'
                : 'border-[var(--brand-emergency)]/40 bg-[var(--brand-emergency-soft)] text-[var(--brand-emergency)]'
            }`}
          >
            <Zap className="h-3.5 w-3.5 fill-current" />
            <span>طوارئ فقط ({stageCounts.openEmergency})</span>
          </button>
        </div>

        {/* شرائح المراحل مع العدّادات */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.key;
            const count = stageCounts[f.key];
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => onStatusFilterChange(f.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                  active
                    ? 'bg-[var(--brand-primary)] text-white'
                    : 'border border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                    active
                      ? 'bg-white/25 text-white'
                      : 'bg-[var(--surface-muted)] text-[var(--text-primary)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* قائمة الطلبات */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
          لا توجد طلبات مطابقة للبحث أو الفلتر الحالي.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const expanded = expandedId === order.id;
            const pinnedEmergency = isActiveEmergency(order);
            const tradeName = order.trade_id
              ? tradeMap.get(order.trade_id) ?? order.custom_trade_text ?? 'خدمة عامة'
              : order.custom_trade_text ?? 'خدمة عامة';
            const generalArea = [
              govMap.get(order.governorate_id),
              order.district_id ? distMap.get(order.district_id) : order.custom_area_text,
            ]
              .filter(Boolean)
              .join(' — ');
            const badge = STATUS_BADGE[order.status];

            return (
              <div
                key={order.id}
                className={`overflow-hidden rounded-3xl border bg-[var(--surface-card)] shadow-[var(--shadow-card)] ${
                  pinnedEmergency
                    ? 'border-[var(--brand-emergency)] ring-1 ring-[var(--brand-emergency)]/35'
                    : order.is_emergency
                      ? 'border-[var(--brand-emergency)]/40'
                      : 'border-[var(--border-soft)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : order.id)}
                  className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-right"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        dir="ltr"
                        className="rounded-lg bg-[var(--brand-primary-soft)] px-2 py-0.5 text-xs font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
                      >
                        {order.order_code}
                      </span>
                      {order.is_emergency && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-emergency)] px-2 py-0.5 text-[10px] font-black text-white">
                          <Zap className="h-3 w-3 fill-white" />
                          <span>طوارئ 24 ساعة</span>
                        </span>
                      )}
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {(order.preferred_worker_gender === 'male' ||
                        order.preferred_worker_gender === 'female') && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                            order.preferred_worker_gender === 'female'
                              ? 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300'
                              : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {order.preferred_worker_gender === 'female'
                            ? 'المطلوب: أنثى'
                            : 'المطلوب: ذكر'}
                        </span>
                      )}
                      {order.worker_payout_status === 'paid' && order.status !== 'cancelled' && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                          الأجر محوّل ✓
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 truncate text-sm font-black text-[var(--text-primary)]">
                      {tradeName} — {order.customer_name}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                      {generalArea} • {order.preferred_time}
                      {order.final_price !== null
                        ? ` • ${formatYerAmount(order.final_price)} ر.ي`
                        : ''}
                    </p>
                  </div>
                  {expanded ? (
                    <ChevronUp className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" />
                  ) : (
                    <ChevronDown className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" />
                  )}
                </button>

                {expanded && (
                  <OrderEditor
                    order={order}
                    approvedWorkers={approvedWorkers}
                    trades={trades}
                    districts={districts}
                    tradeName={tradeName}
                    generalArea={generalArea}
                    onRefresh={onRefresh}
                    onPreviewImage={onPreviewImage}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
