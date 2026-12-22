import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Zap,
  Loader2,
  MessageCircle,
  Save,
  Search,
  Wallet,
  XCircle,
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
import { buildWhatsAppUrl } from '../../utils/phone';

const STATUS_FILTERS: Array<{ key: 'all' | OrderStatusV2; label: string }> = [
  { key: 'all', label: 'الكل' },
  { key: 'new', label: 'جديد' },
  { key: 'quoted', label: 'تم التسعير' },
  { key: 'payment_submitted', label: 'بانتظار تأكيد الدفع' },
  { key: 'confirmed', label: 'مؤكد' },
  { key: 'pending_admin_review', label: 'بانتظار المراجعة' },
  { key: 'completed', label: 'مكتمل' },
  { key: 'cancelled', label: 'ملغي' },
];

const STATUS_BADGE: Record<OrderStatusV2, { label: string; cls: string }> = {
  new: { label: 'جديد', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  quoted: { label: 'تم التسعير', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' },
  payment_submitted: {
    label: 'مراجعة الدفع',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  confirmed: {
    label: 'مؤكد',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  pending_admin_review: {
    label: 'بانتظار المراجعة',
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

function formatYer(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('en-US');
}

function isSameLocalDay(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

interface OrdersTabProps {
  orders: OrderRecord[];
  workers: WorkerRecord[];
  trades: Trade[];
  governorates: Governorate[];
  districts: District[];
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
  const [workerSearch, setWorkerSearch] = useState('');
  const [workerTradeFilter, setWorkerTradeFilter] = useState('');
  const [workerDistrictFilter, setWorkerDistrictFilter] = useState('');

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

  // ترتيب العمال المعتمدين: المتاحون اليوم أولاً!
  const filteredWorkers = useMemo(() => {
    const q = workerSearch.trim().toLowerCase();
    return [...approvedWorkers]
      .filter((w) => {
        if (workerTradeFilter && !w.trade_ids.includes(workerTradeFilter)) return false;
        if (workerDistrictFilter && w.district_id !== workerDistrictFilter) return false;
        if (q && !w.full_name.toLowerCase().includes(q) && !w.phone.includes(q)) return false;
        return true;
      })
      .sort((a, b) => Number(b.is_available_today) - Number(a.is_available_today));
  }, [approvedWorkers, workerSearch, workerTradeFilter, workerDistrictFilter]);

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
    `مرحباً ${order.customer_name}، تم تسعير طلبك رقم ${order.order_code} (${tradeName}).\nالسعر النهائي الشامل: ${formatYer(parseOptionalNum(finalPrice))} ريال يمني.\nالموعد المقترح: ${scheduledNote || order.preferred_time}.\nلمراجعة التفاصيل والموافقة: ${trackingUrl}`
  );

  const workerDispatchWaUrl = selectedWorker
    ? buildWhatsAppUrl(
        selectedWorker.phone,
        `مرحباً ${selectedWorker.full_name}، تم تأكيد إسناد الطلب ${order.order_code} (${tradeName}) لك.\nالمنطقة العامة: ${generalArea}\nالموعد: ${scheduledNote || order.preferred_time}\nأجرتك الصافية: ${formatYer(parseOptionalNum(workerWage))} ريال.\nملاحظات التنسيق (تضاف يدوياً من فريق عون): `
      )
    : '';

  return (
    <div className="space-y-4 border-t border-[var(--border-soft)] bg-[var(--surface-bg)]/50 p-4 text-xs sm:p-5">
      {msg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 font-bold text-emerald-700 dark:text-emerald-300">
          {msg}
        </div>
      )}

      {order.status === 'pending_admin_review' && (
        <div className="flex items-start gap-2 rounded-2xl border border-orange-500/40 bg-orange-500/12 p-3 font-bold text-orange-800 dark:text-orange-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            أبلغنا مقدّم الخدمة بإنجاز هذا الطلب — يرجى التأكد من رضا العميل ثم إغلاق الطلب كمكتمل وتوثيق تحويل أجر مقدّم الخدمة.
          </span>
        </div>
      )}

      {/* معلومات الطلب وصوره */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5 sm:grid-cols-2">
        <div className="space-y-1">
          <p className="font-black text-[var(--text-primary)]">
            العميل: {order.customer_name}
          </p>
          <p dir="ltr" className="text-right font-bold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
            {order.customer_phone}
          </p>
          <p className="text-[var(--text-secondary)]">
            العنوان التفصيلي: {order.customer_address_notes || 'غير محدد'}
          </p>
          <p className="text-[var(--text-primary)]">التفاصيل: {order.details}</p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {order.order_photo_path && (
            <button
              type="button"
              onClick={() => void openSignedFile(order.order_photo_path, `صورة الطلب ${order.order_code}`)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 font-bold text-[var(--text-primary)] hover:border-[var(--brand-accent)]"
            >
              <Eye className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
              <span>معاينة صورة الطلب</span>
            </button>
          )}
          {order.payment_receipt_path && (
            <button
              type="button"
              onClick={() => void openSignedFile(order.payment_receipt_path, `سند الدفع ${order.order_code}`)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>معاينة سند الدفع</span>
            </button>
          )}
        </div>
      </div>

      {/* اختيار العامل المعتمد */}
      <div className="space-y-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5">
        <p className="font-black text-[var(--text-primary)]">
          اختيار مقدّم خدمة معتمد (المتاحون اليوم يظهرون أولاً)
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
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
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <select
            value={workerDistrictFilter}
            onChange={(e) => setWorkerDistrictFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 outline-none"
          >
            <option value="">كل المديريات</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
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
              {w.full_name} ({w.phone})
            </option>
          ))}
        </select>
      </div>

      {/* التسعير والموعد */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5">
        <p className="font-black text-[var(--text-primary)]">التسعير والموعد المقترح</p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
              أجر مقدّم الخدمة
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
              عمولة عون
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
              السعر النهائي الشامل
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
                'تم إرسال التسعيرة للعميل (quoted).'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 font-black text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            <span>إرسال تسعيرة للعميل</span>
          </button>

          <a
            href={customerQuoteWaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-black text-white hover:bg-emerald-700"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>واتساب تسعيرة للعميل</span>
          </a>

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
                    const notifBody = `خدمة ${tradeName} في ${generalArea} — الموعد: ${scheduledNote || order.preferred_time}. أجرتك المتفق عليها: ${formatYer(parseOptionalNum(workerWage))} ريال.`;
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 font-bold text-emerald-700 dark:text-emerald-300"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>واتساب لمقدّم الخدمة</span>
            </a>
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 font-black text-white hover:bg-emerald-800"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>إغلاق الطلب كـ مكتمل</span>
            </button>
          )}
        </div>
      </div>

      {/* توثيق صرف مستحقات العامل */}
      <div className="space-y-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5">
        <div className="flex items-center gap-1.5 font-black text-[var(--text-primary)]">
          <Wallet className="h-4 w-4 text-[var(--brand-accent)]" />
          <span>توثيق صرف مستحقات مقدّم الخدمة</span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
          <select
            value={payoutStatus}
            onChange={(e) => setPayoutStatus(e.target.value as PayoutStatus)}
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 font-bold outline-none"
          >
            <option value="unpaid">غير محوّل</option>
            <option value="paid">تم التحويل</option>
          </select>
          <select
            value={payoutMethod}
            onChange={(e) => setPayoutMethod(e.target.value)}
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 font-bold outline-none"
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
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none"
          />
          <input
            type="text"
            value={transferFeeNote}
            onChange={(e) => setTransferFeeNote(e.target.value)}
            placeholder="ملاحظة رسوم الحوالة المخصومة"
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none"
          />
          <input
            type="date"
            value={payoutDate}
            onChange={(e) => setPayoutDate(e.target.value)}
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 outline-none"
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

      {/* إلغاء مرن + ملاحظات الإدارة */}
      <div className="space-y-2.5 rounded-2xl border border-rose-500/25 bg-rose-500/5 p-3.5">
        <p className="font-black text-rose-700 dark:text-rose-300">إلغاء مرن وملاحظات الإدارة</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="number"
            value={cancelFee}
            onChange={(e) => setCancelFee(e.target.value)}
            placeholder="خصم المواصلات"
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 outline-none"
          />
          <input
            type="number"
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
            placeholder="مبلغ الاسترجاع للعميل"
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
          placeholder="ملاحظات داخلية لفريق عون (تقييم / تواصل مع العميل أو مقدّم الخدمة)..."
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
  );
}

export function OrdersTab({
  orders,
  workers,
  trades,
  governorates,
  districts,
  onRefresh,
  onPreviewImage,
}: OrdersTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatusV2>('all');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const tradeMap = useMemo(() => new Map(trades.map((t) => [t.id, t.name])), [trades]);
  const govMap = useMemo(() => new Map(governorates.map((g) => [g.id, g.name])), [governorates]);
  const distMap = useMemo(() => new Map(districts.map((d) => [d.id, d.name])), [districts]);

  const approvedWorkers = useMemo(
    () => workers.filter((w) => w.status === 'approved'),
    [workers]
  );

  // KPIs
  const kpis = useMemo(() => {
    const todayNew = orders.filter((o) => o.status === 'new' && isSameLocalDay(o.created_at)).length;
    const openEmergency = orders.filter(
      (o) => o.is_emergency && o.status !== 'completed' && o.status !== 'cancelled'
    ).length;
    const pendingPayments = orders.filter((o) => o.status === 'payment_submitted').length;
    const pendingReview = orders.filter((o) => o.status === 'pending_admin_review').length;
    const completedCommissions = orders
      .filter((o) => o.status === 'completed')
      .reduce((acc, o) => acc + (o.commission_amount ?? 0), 0);
    return { todayNew, openEmergency, pendingPayments, pendingReview, completedCommissions };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (emergencyOnly && !o.is_emergency) return false;
      return true;
    });
  }, [orders, statusFilter, emergencyOnly]);

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5 shadow-[var(--shadow-card)]">
          <span className="text-[11px] font-bold text-[var(--text-secondary)]">جديدة اليوم</span>
          <strong className="mt-1 block text-xl font-black text-[var(--text-primary)]">
            {kpis.todayNew}
          </strong>
        </div>
        <div className="rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] p-3.5">
          <span className="text-[11px] font-bold text-[var(--brand-emergency)]">طوارئ مفتوحة</span>
          <strong className="mt-1 block text-xl font-black text-[var(--brand-emergency)]">
            {kpis.openEmergency}
          </strong>
        </div>
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5">
          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
            مدفوعات للمراجعة
          </span>
          <strong className="mt-1 block text-xl font-black text-amber-700 dark:text-amber-300">
            {kpis.pendingPayments}
          </strong>
        </div>
        <div className="rounded-2xl border border-orange-500/35 bg-orange-500/10 p-3.5">
          <span className="text-[11px] font-bold text-orange-700 dark:text-orange-300">
            بانتظار الإغلاق
          </span>
          <strong className="mt-1 block text-xl font-black text-orange-700 dark:text-orange-300">
            {kpis.pendingReview}
          </strong>
        </div>
        <div className="col-span-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 sm:col-span-1">
          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            عمولات المكتملة
          </span>
          <strong className="mt-1 block text-lg font-black text-emerald-700 dark:text-emerald-300">
            {formatYer(kpis.completedCommissions)} ر
          </strong>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setStatusFilter(f.key)}
            className={`rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
              statusFilter === f.key
                ? 'bg-[var(--brand-primary)] text-white'
                : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
            }`}
          >
            {f.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setEmergencyOnly((p) => !p)}
          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-black transition ${
            emergencyOnly
              ? 'border-[var(--brand-emergency)] bg-[var(--brand-emergency)] text-white'
              : 'border-[var(--brand-emergency)]/40 bg-[var(--brand-emergency-soft)] text-[var(--brand-emergency)]'
          }`}
        >
          <Zap className="h-3.5 w-3.5 fill-current" />
          <span>طوارئ فقط</span>
        </button>
      </div>

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
          لا توجد طلبات مطابقة للفلتر الحالي.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const expanded = expandedId === order.id;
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
                  order.is_emergency
                    ? 'border-[var(--brand-emergency)]/60 ring-1 ring-[var(--brand-emergency)]/25'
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
                    </div>
                    <p className="mt-1.5 truncate text-sm font-black text-[var(--text-primary)]">
                      {tradeName} — {order.customer_name}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                      {generalArea} • {order.preferred_time}
                      {order.final_price !== null ? ` • ${formatYer(order.final_price)} ريال` : ''}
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
