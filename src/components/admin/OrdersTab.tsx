import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Bell,
  Briefcase,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquare,
  PhoneCall,
  Plus,
  Save,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Unlock,
  UserCheck,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';
import { dataAdapter } from '../../services/dataService';
import { useAppFeedback } from '../../context/app-feedback-context';
import type {
  AppSettings,
  CandidateWorkerView,
  ChatViolationRecord,
  CustomerLoyaltyStatus,
  District,
  Governorate,
  OrderMessageRecord,
  OrderRecord,
  OrderSource,
  OrderStatusV2,
  OrderType,
  PayoutMethod,
  PayoutStatus,
  Trade,
  WorkerRecord,
} from '../../types';
import { formatYerAmount } from '../../utils/adminFinance';
import { normalizeArabic } from '../../utils/arabicSearch';
import { calculateOrderCommission, computeStoredWorkerNetPayout } from '../../utils/commission';
import { buildWhatsAppUrl } from '../../utils/phone';
import { AdminPhoneOrderModal } from './AdminPhoneOrderModal';
import { RejectReceiptModal } from './RejectReceiptModal';

const STATUS_FILTERS: ReadonlyArray<{ key: 'all' | OrderStatusV2; label: string }> = [
  { key: 'all', label: 'الكل' },
  { key: 'new', label: 'جديد' },
  { key: 'awaiting_worker_quote', label: 'بانتظار تسعيرة الحرفي' },
  { key: 'worker_quoted', label: 'تم التسعير من الحرفي' },
  { key: 'quoted', label: 'تم التسعير' },
  { key: 'payment_submitted', label: 'بانتظار التحقق' },
  { key: 'confirmed', label: 'مؤكد' },
  { key: 'on_the_way', label: 'في الطريق' },
  { key: 'arrived', label: 'وصل للموقع' },
  { key: 'pending_admin_review', label: 'بانتظار الإغلاق' },
  { key: 'completed', label: 'مكتمل' },
  { key: 'cancelled', label: 'ملغي' },
];

const STATUS_BADGE: Record<OrderStatusV2, { label: string; cls: string }> = {
  new: { label: 'جديد', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  awaiting_worker_quote: {
    label: 'بانتظار تسعيرة الحرفي',
    cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  },
  worker_quoted: {
    label: 'تم التسعير من الحرفي',
    cls: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300',
  },
  quoted: { label: 'تم التسعير', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' },
  payment_submitted: {
    label: 'بانتظار التحقق',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  confirmed: {
    label: 'مؤكد',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  on_the_way: {
    label: 'في الطريق',
    cls: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
  },
  arrived: {
    label: 'وصل للموقع',
    cls: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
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

const WORK_SCHEDULE_LABEL: Record<string, string> = {
  full_time: 'دوام كامل',
  part_time: 'دوام جزئي',
  both: 'دوام كامل أو جزئي',
};

const LOCATION_MATCH_LABEL: Record<CandidateWorkerView['location_match_level'], string> = {
  district: 'نفس المديرية',
  governorate: 'نفس المحافظة',
  remote: 'عن بُعد',
  other: 'منطقة أخرى',
};

const ORDER_SOURCE_BADGE: Record<Exclude<OrderSource, 'web'>, { label: string; cls: string }> = {
  phone: {
    label: 'طلب هاتفي',
    cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  whatsapp: {
    label: 'طلب واتساب',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  admin: {
    label: 'إدخال إداري',
    cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  },
};

const FIELD_STEPS: ReadonlyArray<{ status: OrderStatusV2; label: string }> = [
  { status: 'confirmed', label: '1. مؤكد' },
  { status: 'on_the_way', label: '2. في الطريق' },
  { status: 'arrived', label: '3. وصل للموقع' },
  { status: 'pending_admin_review', label: '4. بانتظار الإغلاق' },
];

function isActiveEmergency(order: OrderRecord): boolean {
  return order.is_emergency && order.status !== 'completed' && order.status !== 'cancelled';
}

function getScheduleText(order: OrderRecord): string {
  if (order.preferred_time_mode === 'manual') {
    const parts = [order.preferred_date, order.preferred_time_manual, order.preferred_time_note]
      .filter(Boolean)
      .join(' — ');
    return parts || order.preferred_time || 'موعد يدوي';
  }
  return order.preferred_time || '—';
}

interface OrdersTabProps {
  orders: OrderRecord[];
  workers: WorkerRecord[];
  trades: Trade[];
  governorates: Governorate[];
  districts: District[];
  settings: AppSettings;
  statusFilter: 'all' | OrderStatusV2;
  emergencyOnly: boolean;
  onStatusFilterChange: (next: 'all' | OrderStatusV2) => void;
  onEmergencyOnlyChange: (next: boolean) => void;
  onRefresh: (opts?: { silent?: boolean }) => Promise<void>;
  onPatchOrder?: (orderId: string, patch: Partial<OrderRecord>) => void;
  onPatchWorker?: (workerId: string, patch: Partial<WorkerRecord>) => void;
  onOrderCreated?: (orderId: string) => void;
  violations?: ChatViolationRecord[];
  onRefreshViolations?: () => Promise<void>;
  onPreviewImage: (src: string, title: string) => void;
}

interface OrderEditorProps {
  order: OrderRecord;
  approvedWorkers: WorkerRecord[];
  preferredWorker?: WorkerRecord | null;
  trades: Trade[];
  districts: District[];
  settings: AppSettings;
  tradeName: string;
  generalArea: string;
  orderViolations: ChatViolationRecord[];
  onRefresh: (opts?: { silent?: boolean }) => Promise<void>;
  onPatchOrder?: (orderId: string, patch: Partial<OrderRecord>) => void;
  onPatchWorker?: (workerId: string, patch: Partial<WorkerRecord>) => void;
  onRefreshViolations: () => Promise<void>;
  onPreviewImage: (src: string, title: string) => void;
}

function SectionHeader({
  letter,
  title,
  icon,
  open,
  onToggle,
  highlight,
  badgeText,
}: {
  letter: string;
  title: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  highlight?: boolean;
  badgeText?: string;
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
        {badgeText && (
          <span className="rounded-full bg-[var(--brand-emergency)] px-2 py-0.5 text-[10px] font-black text-white">
            {badgeText}
          </span>
        )}
      </span>
      {open ? (
        <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
      ) : (
        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
      )}
    </button>
  );
}

// ============================================================================
// محرر الطلب اليومي (daily)
// ============================================================================
function DailyOrderEditor({
  order,
  approvedWorkers,
  preferredWorker,
  trades,
  districts,
  settings,
  tradeName,
  generalArea,
  orderViolations,
  onRefresh,
  onPatchOrder,
  onPatchWorker,
  onRefreshViolations,
  onPreviewImage,
}: OrderEditorProps) {
  const [openSections, setOpenSections] = useState<{
    summary: boolean;
    pricing: boolean;
    payment: boolean;
    chat: boolean;
    closure: boolean;
  }>(() => ({
    summary: true,
    pricing:
      order.status === 'new' ||
      order.status === 'awaiting_worker_quote' ||
      order.status === 'worker_quoted' ||
      order.status === 'quoted',
    payment:
      order.status === 'payment_submitted' ||
      order.status === 'confirmed' ||
      order.status === 'on_the_way' ||
      order.status === 'arrived' ||
      order.status === 'pending_admin_review',
    chat:
      orderViolations.some((v) => !v.is_reviewed) ||
      order.status === 'confirmed' ||
      order.status === 'on_the_way' ||
      order.status === 'arrived',
    closure:
      order.status === 'confirmed' ||
      order.status === 'on_the_way' ||
      order.status === 'arrived' ||
      order.status === 'pending_admin_review' ||
      order.status === 'completed' ||
      order.status === 'cancelled',
  }));

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // المرشحون المقترحون والولاء
  const [candidates, setCandidates] = useState<CandidateWorkerView[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [loyaltyStatus, setLoyaltyStatus] = useState<CustomerLoyaltyStatus | null>(null);
  const [applyLoyalty, setApplyLoyalty] = useState<boolean>(
    Boolean(order.loyalty_discount_applied)
  );

  // البحث اليدوي الاحتياطي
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
  const [emergencyBonus, setEmergencyBonus] = useState(
    order.emergency_speed_bonus ? String(order.emergency_speed_bonus) : '0'
  );
  const [warningDeduction, setWarningDeduction] = useState(
    order.warning_deduction_amount ? String(order.warning_deduction_amount) : '0'
  );
  const [transferFee, setTransferFee] = useState(
    order.transfer_fee_amount ? String(order.transfer_fee_amount) : '0'
  );
  const [scheduledNote, setScheduledNote] = useState(
    order.scheduled_at_note ?? order.proposed_worker_schedule ?? ''
  );
  const [adminNotes, setAdminNotes] = useState(order.admin_notes ?? '');
  const [showGps, setShowGps] = useState(Boolean(order.show_gps_to_worker));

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

  // Chat supervision
  const [messages, setMessages] = useState<OrderMessageRecord[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const { showAlert, showToast } = useAppFeedback();
  const [busy, setBusy] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const setMsg = useCallback(
    (text: string) => {
      if (text) showToast(text);
    },
    [showToast]
  );
  const setErrMsg = useCallback(
    (text: string) => {
      if (text) showAlert(text);
    },
    [showAlert]
  );

  const dailyApprovedWorkers = useMemo(
    () => approvedWorkers.filter((w) => (w.worker_category ?? 'craftsman') === 'craftsman'),
    [approvedWorkers]
  );

  const selectedWorker =
    dailyApprovedWorkers.find((w) => w.id === assignedWorkerId) ??
    approvedWorkers.find((w) => w.id === assignedWorkerId) ??
    null;

  const preferredWorkerMeta = useMemo(() => {
    if (!order.preferred_worker_id) return null;
    const cand = candidates.find(
      (c) => c.id === order.preferred_worker_id || c.is_preferred_worker
    );
    const status = cand?.worker_status ?? preferredWorker?.status ?? null;
    const isAvailableToday =
      cand !== undefined ? cand.is_available_today : preferredWorker?.is_available_today;
    const workerName = preferredWorker?.full_name ?? cand?.full_name ?? 'غير محدد';

    let unavailableReason: string | null = null;
    if (!preferredWorker && !cand) {
      unavailableReason = 'غير متوفر في السجل (قد يكون محذوفاً) — يرجى ترشيح بديل بنفس الكفاءة فوراً.';
    } else if (status && status !== 'approved') {
      const statusLabel =
        status === 'inactive'
          ? 'خامل'
          : status === 'suspended'
            ? 'موقوف'
            : status === 'pending_review' || status === 'needs_docs'
              ? 'قيد المراجعة'
              : 'مرفوض';
      unavailableReason = `حالة العامل المفضّل (${workerName}): ${statusLabel} — يرجى اختيار بديل بنفس الكفاءة فوراً.`;
    } else if (isAvailableToday === false) {
      unavailableReason = `العامل المفضّل (${workerName}) معتمد لكنه غير متاح اليوم / مشغول — يُنصح بالتأكد من جاهزيته أو اختيار بديل فوراً.`;
    }

    return {
      workerName,
      isActiveApproved: status === 'approved' && isAvailableToday !== false,
      unavailableReason,
    };
  }, [order.preferred_worker_id, candidates, preferredWorker]);

  // تحميل المرشحين والولاء تلقائياً عند فتح قسم التسعير
  useEffect(() => {
    let active = true;
    Promise.all([
      dataAdapter.adminGetCandidateWorkers(order.id).catch(() => [] as CandidateWorkerView[]),
      dataAdapter.adminGetCustomerLoyaltyStatus(order.customer_phone).catch(() => null),
    ])
      .then(([cands, loy]) => {
        if (!active) return;
        setCandidates(cands);
        setLoyaltyStatus(loy);
        if (!order.loyalty_discount_applied && loy?.eligible && !order.is_emergency) {
          setApplyLoyalty(true);
        }
      })
      .finally(() => {
        if (active) setLoadingCandidates(false);
      });
    return () => {
      active = false;
    };
  }, [order.id, order.customer_phone, order.is_emergency, order.loyalty_discount_applied]);

  const loadMessages = useCallback(async () => {
    setLoadingMessages(true);
    try {
      const list = await dataAdapter.adminGetOrderMessages(order.id);
      setMessages(list);
    } catch {
      // ignore transient errors
    } finally {
      setLoadingMessages(false);
    }
  }, [order.id]);

  useEffect(() => {
    if (!openSections.chat) return;
    let active = true;
    dataAdapter
      .adminGetOrderMessages(order.id)
      .then((list) => {
        if (active) setMessages(list);
      })
      .catch(() => {
        // ignore transient errors
      })
      .finally(() => {
        if (active) setLoadingMessages(false);
      });
    return () => {
      active = false;
    };
  }, [openSections.chat, order.id]);

  const filteredWorkers = useMemo(() => {
    const q = normalizeArabic(workerSearch.trim());
    return [...dailyApprovedWorkers]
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
    dailyApprovedWorkers,
    workerSearch,
    workerTradeFilter,
    workerDistrictFilter,
    workerGenderFilter,
  ]);

  const parseOptionalNum = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  // حساب العمولات الحي عبر commission.ts
  const calc = useMemo(
    () =>
      calculateOrderCommission({
        orderType: 'daily',
        isEmergency: order.is_emergency,
        workerWage: parseOptionalNum(workerWage),
        workerProfileMode: selectedWorker?.profile_mode ?? order.worker_profile_mode_snapshot ?? 'no_dashboard',
        applyLoyaltyDiscount: !order.is_emergency && applyLoyalty,
        emergencySpeedBonus: order.is_emergency ? parseOptionalNum(emergencyBonus) ?? 0 : 0,
        warningDeductionAmount: parseOptionalNum(warningDeduction) ?? 0,
        transferFeeAmount: parseOptionalNum(transferFee) ?? 0,
        settings,
      }),
    [
      order.is_emergency,
      order.worker_profile_mode_snapshot,
      workerWage,
      selectedWorker?.profile_mode,
      applyLoyalty,
      emergencyBonus,
      warningDeduction,
      transferFee,
      settings,
    ]
  );

  const openSignedFile = async (path: string | null, title: string) => {
    if (!path) return;
    const url = await dataAdapter.getSignedFileUrl('order-files', path, 600);
    if (url) onPreviewImage(url, title);
    else setErrMsg('تعذّر فتح الصورة حالياً.');
  };

  const runUpdate = async (
    patch: Parameters<typeof dataAdapter.adminUpdateOrder>[1],
    successText: string,
    after?: () => Promise<void>
  ) => {
    setBusy(true);
    try {
      await dataAdapter.adminUpdateOrder(order.id, patch);
      onPatchOrder?.(order.id, patch);
      if (after) {
        void after().catch((err) => {
          console.warn('[Awn Order Action] Background follow-up failed:', err);
        });
      }
      setMsg(successText);
      void onRefresh({ silent: true });
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذّر تنفيذ العملية.');
    } finally {
      setBusy(false);
    }
  };

  const notifyWorkerForOrder = async (
    workerId: string,
    title: string,
    body: string
  ) => {
    try {
      await dataAdapter.createNotification({
        worker_id: workerId,
        order_id: order.id,
        title,
        body,
      });
    } catch (err) {
      console.warn('[Awn Notify] createNotification failed:', err);
    }
    try {
      await dataAdapter.sendWorkerPush({
        worker_id: workerId,
        order_id: order.id,
        title,
        body,
      });
    } catch (err) {
      console.warn('[Awn Notify] sendWorkerPush failed:', err);
    }
  };

  const handleSendForWorkerQuote = async (workerId: string) => {
    if (!workerId) {
      setErrMsg('يرجى اختيار مقدّم خدمة أولاً.');
      return;
    }
    setAssignedWorkerId(workerId);
    const targetWorker = approvedWorkers.find((w) => w.id === workerId);
    await runUpdate(
      {
        assigned_worker_id: workerId,
        status: 'awaiting_worker_quote',
        worker_quote_decline_reason: null,
        worker_profile_mode_snapshot: targetWorker?.profile_mode ?? 'no_dashboard',
      },
      `تم إرسال الطلب إلى «${targetWorker?.full_name ?? 'مقدّم الخدمة'}» للتسعير.`,
      async () => {
        await notifyWorkerForOrder(
          workerId,
          `طلب تسعير جديد ${order.order_code}`,
          `خدمة ${tradeName} (${generalArea}) — يرجى إدخال سعرك والموعد المقترح من لوحتك.`
        );
      }
    );
  };

  const handleApproveQuote = async () => {
    const wageNum = parseOptionalNum(workerWage);
    if (!assignedWorkerId) {
      setErrMsg('يرجى اختيار مقدّم الخدمة قبل اعتماد العرض.');
      return;
    }
    if (wageNum === null || wageNum <= 0) {
      setErrMsg('يرجى إدخال أجر مقدّم الخدمة بشكل صحيح.');
      return;
    }
    await runUpdate(
      {
        assigned_worker_id: assignedWorkerId,
        worker_wage: wageNum,
        commission_amount: calc.commission_amount,
        final_price: calc.final_price,
        scheduled_at_note: scheduledNote.trim() || null,
        worker_profile_mode_snapshot: calc.worker_profile_mode_snapshot,
        customer_commission_type_snapshot: calc.customer_commission_type_snapshot,
        customer_commission_rate_snapshot: calc.customer_commission_rate_snapshot,
        customer_commission_base_snapshot: calc.customer_commission_base_snapshot,
        customer_commission_snapshot: calc.customer_commission_snapshot,
        worker_commission_type_snapshot: calc.worker_commission_type_snapshot,
        worker_commission_rate_snapshot: calc.worker_commission_rate_snapshot,
        worker_commission_snapshot: calc.worker_commission_snapshot,
        loyalty_discount_applied: calc.loyalty_discount_applied,
        loyalty_discount_amount: calc.loyalty_discount_amount,
        emergency_speed_bonus: calc.emergency_speed_bonus,
        warning_deduction_amount: calc.warning_deduction_amount,
        transfer_fee_amount: calc.transfer_fee_amount,
        status: 'quoted',
        admin_notes: adminNotes.trim() || null,
      },
      'تم اعتماد التسعيرة وتثبيت لقطات العمولات وإرسال العرض للعميل.'
    );
  };

  const handleSendAdminMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed) return;
    setSendingChat(true);
    setErrMsg('');
    try {
      await dataAdapter.adminSendOrderMessage(order.id, trimmed);
      setChatDraft('');
      await loadMessages();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذّر إرسال الرسالة.');
    } finally {
      setSendingChat(false);
    }
  };

  const handleSuspendViolatingWorker = async (workerId: string, violationId: string) => {
    setBusy(true);
    try {
      await dataAdapter.adminUpdateWorker(workerId, { status: 'suspended' });
      await dataAdapter.adminMarkChatViolationReviewed(violationId);
      onPatchWorker?.(workerId, { status: 'suspended' });
      setMsg('تم حظر/إيقاف مقدّم الخدمة وتحديد المخالفة كمراجَعة.');
      void Promise.all([onRefresh({ silent: true }), onRefreshViolations()]);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذّر إيقاف مقدّم الخدمة.');
    } finally {
      setBusy(false);
    }
  };

  const handleBlockCustomerPhone = async (phone: string, violationId: string) => {
    setBusy(true);
    setErrMsg('');
    try {
      await dataAdapter.adminBlockPhone({
        phone,
        reason: `مخالفة دردشة في الطلب ${order.order_code}`,
        source_violation_id: violationId,
      });
      await dataAdapter.adminMarkChatViolationReviewed(violationId);
      setMsg(`تمت إضافة الرقم ${phone} إلى القائمة السوداء.`);
      await onRefreshViolations();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذّر حظر الرقم.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkViolationReviewed = async (violationId: string) => {
    setBusy(true);
    try {
      await dataAdapter.adminMarkChatViolationReviewed(violationId);
      setMsg('تم تحديد المخالفة كمراجَعة.');
      await onRefreshViolations();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذّر التحديث.');
    } finally {
      setBusy(false);
    }
  };

  const storedPayout = computeStoredWorkerNetPayout({
    order_type: order.order_type,
    worker_wage: parseOptionalNum(workerWage) ?? order.worker_wage,
    worker_commission_snapshot:
      order.worker_commission_snapshot ?? calc.worker_commission_snapshot,
    emergency_speed_bonus: parseOptionalNum(emergencyBonus) ?? order.emergency_speed_bonus,
    warning_deduction_amount:
      parseOptionalNum(warningDeduction) ?? order.warning_deduction_amount,
    transfer_fee_amount: parseOptionalNum(transferFee) ?? order.transfer_fee_amount,
  });

  const trackingUrl = `${window.location.origin}/my-orders`;
  const customerQuoteWaUrl = buildWhatsAppUrl(
    order.customer_phone,
    `مرحباً ${order.customer_name}، تم تسعير طلبك رقم ${order.order_code} (${tradeName}).\nالسعر النهائي الشامل: ${formatYerAmount(calc.final_price)} ريال يمني.${calc.loyalty_discount_applied ? `\n(يشمل إعفاء برنامج الولاء بقيمة ${formatYerAmount(calc.loyalty_discount_amount)} ر.ي)` : ''}\nالموعد المقترح: ${scheduledNote || getScheduleText(order)}.\nلمراجعة التفاصيل والموافقة: ${trackingUrl}`
  );
  const customerDirectWaUrl = buildWhatsAppUrl(
    order.customer_phone,
    `مرحباً ${order.customer_name}، نتواصل معك من فريق عون بخصوص طلبك رقم ${order.order_code} (${tradeName}).`
  );
  const workerDispatchWaUrl = selectedWorker
    ? buildWhatsAppUrl(
        selectedWorker.phone,
        `مرحباً ${selectedWorker.full_name}، تم تأكيد إسناد الطلب ${order.order_code} (${tradeName}) لك.\nالمنطقة العامة: ${generalArea}\nالموعد: ${scheduledNote || getScheduleText(order)}\nأجرتك الصافية المتوقعة: ${formatYerAmount(calc.worker_net_before_transfer)} ريال.`
      )
    : '';

  const hasGps = order.customer_lat != null && order.customer_lng != null;
  const unreviewedViolationsCount = orderViolations.filter((v) => !v.is_reviewed).length;
  const isNoDashboardWorker =
    (selectedWorker?.profile_mode ?? order.worker_profile_mode_snapshot) === 'no_dashboard';

  return (
    <div className="space-y-3 border-t border-[var(--border-soft)] bg-[var(--surface-bg)]/55 p-3.5 text-xs sm:p-4">
      {order.status === 'worker_quoted' && (
        <div className="flex items-start gap-2 rounded-2xl border border-fuchsia-500/40 bg-fuchsia-500/10 p-3 font-bold text-fuchsia-800 dark:text-fuchsia-200">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            أرسل الحرفي تسعيرته ({formatYerAmount(order.worker_wage)} ر.ي)
            {order.proposed_worker_schedule ? ` • الموعد المقترح: ${order.proposed_worker_schedule}` : ''}
            . راجع الحاسبة والولاء أدناه ثم اضغط «اعتماد وإرسال العرض للعميل».
          </span>
        </div>
      )}

      {order.worker_quote_decline_reason && (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 font-bold text-amber-800 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>سبب اعتذار آخر مرشح: {order.worker_quote_decline_reason}</span>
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

      {order.preferred_worker_id && (
        <div
          className={`flex flex-col gap-1.5 rounded-2xl border p-3 font-bold ${
            preferredWorkerMeta?.unavailableReason
              ? 'border-amber-500/45 bg-amber-500/10 text-amber-900 dark:text-amber-200'
              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black text-white">
              <UserCheck className="h-3 w-3" />
              <span>فضّل العميل نفس مقدّم الخدمة السابق</span>
            </span>
            {preferredWorkerMeta && (
              <span className="text-[11px] font-black">
                ({preferredWorkerMeta.workerName})
              </span>
            )}
          </div>
          {preferredWorkerMeta?.unavailableReason && (
            <p className="text-[11px] font-bold leading-5">
              {preferredWorkerMeta.unavailableReason}
            </p>
          )}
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
                <strong className="text-[var(--text-primary)]">المنطقة:</strong>{' '}
                {order.is_remote_service ? 'خدمة عن بُعد' : generalArea || '—'}
              </p>
              <p className="text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">العلامات التفصيلية:</strong>{' '}
                {order.customer_address_notes || 'غير محدد'}
              </p>
              {hasGps && (
                <a
                  href={`https://maps.google.com/?q=${order.customer_lat},${order.customer_lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>فتح موقع GPS (للإدارة)</span>
                </a>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-[var(--text-primary)]">
                <strong>الخدمة:</strong> {tradeName}
                {order.is_remote_service && (
                  <span className="mr-1.5 inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-black text-indigo-700 dark:text-indigo-300">
                    <Globe className="h-3 w-3" />
                    <span>خدمة عن بُعد</span>
                  </span>
                )}
              </p>
              <p className="text-[var(--text-primary)]">
                <strong>الموعد ({order.preferred_time_mode === 'manual' ? 'يدوي' : 'سريع'}):</strong>{' '}
                {getScheduleText(order)}
              </p>
              {order.customer_budget_estimate !== null && order.customer_budget_estimate !== undefined && (
                <p className="font-bold text-emerald-700 dark:text-emerald-300">
                  الميزانية التقريبية للعميل: {formatYerAmount(order.customer_budget_estimate)} ر.ي
                </p>
              )}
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

      {/* القسم ب: المرشّحون + حاسبة العمولات والولاء + الاعتماد */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
        <SectionHeader
          letter="ب"
          title="المرشّحون وحاسبة العمولات والولاء"
          icon={<Calculator className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />}
          open={openSections.pricing}
          onToggle={() => toggleSection('pricing')}
          highlight={
            order.status === 'new' ||
            order.status === 'awaiting_worker_quote' ||
            order.status === 'worker_quoted' ||
            order.status === 'quoted'
          }
        />
        {openSections.pricing && (
          <div className="space-y-3.5 border-t border-[var(--border-soft)] p-3.5">
            {/* المرشّحون المقترحون (المهنة + الموقع فقط، أو المهنة فقط للخدمات عن بُعد) */}
            <div className="space-y-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 font-black text-[var(--text-primary)]">
                  <UserCheck className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
                  <span>
                    المرشّحون المقترحون (
                    {order.is_remote_service ? 'المهنة المطابقة فقط — عن بُعد' : 'المهنة المطابقة + الأقرب بالموقع'})
                  </span>
                </p>
                {loadingCandidates && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--text-secondary)]" />}
              </div>

              {preferredWorkerMeta?.unavailableReason && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{preferredWorkerMeta.unavailableReason}</span>
                </div>
              )}

              {candidates.length === 0 ? (
                <p className="text-[11px] font-bold text-[var(--text-secondary)]">
                  لا يوجد مرشحون معتمدون مطابقون حالياً — يمكنك الاختيار يدوياً من القائمة أدناه.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(() => {
                    const top = candidates.slice(0, 6);
                    const pref = order.preferred_worker_id
                      ? candidates.find(
                          (c) => c.id === order.preferred_worker_id || c.is_preferred_worker
                        )
                      : undefined;
                    const displayed =
                      pref && !top.some((c) => c.id === pref.id) ? [...top, pref] : top;
                    return displayed;
                  })().map((cand) => {
                    const selected = assignedWorkerId === cand.id;
                    const isPreferred = Boolean(
                      cand.is_preferred_worker ||
                        (order.preferred_worker_id && cand.id === order.preferred_worker_id)
                    );
                    return (
                      <div
                        key={cand.id}
                        className={`flex flex-col gap-1.5 rounded-xl border p-2.5 transition ${
                          selected
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50'
                            : isPreferred
                              ? 'border-emerald-500/50 bg-emerald-500/8'
                              : 'border-[var(--border-soft)] bg-[var(--surface-card)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-black text-[var(--text-primary)]">
                              {cand.full_name}
                            </p>
                            <p dir="ltr" className="text-right text-[10px] font-bold text-[var(--text-secondary)]">
                              {cand.phone}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-bold">
                            {LOCATION_MATCH_LABEL[cand.location_match_level]}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 text-[10px] font-bold">
                          {isPreferred && (
                            <span className="rounded-full bg-emerald-600 px-2 py-0.5 font-black text-white">
                              مفضّل لدى العميل
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 ${
                              cand.has_matching_trade
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            {cand.has_matching_trade ? 'مهنة مطابقة' : 'مهنة أخرى'}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 ${
                              cand.is_available_today
                                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            {cand.is_available_today ? 'متاح اليوم' : 'مشغول'}
                          </span>
                          {cand.accepts_emergency && (
                            <span className="rounded-full bg-[var(--brand-emergency-soft)] px-2 py-0.5 text-[var(--brand-emergency)]">
                              طوارئ
                            </span>
                          )}
                          <span className="rounded-full bg-indigo-500/12 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                            {cand.profile_mode === 'with_dashboard' ? 'بلوحة تحكم' : 'بدون لوحة'}
                          </span>
                          {cand.previously_declined && (
                            <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-rose-700 dark:text-rose-300">
                              اعتذر سابقاً
                            </span>
                          )}
                        </div>
                        <div className="flex gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setAssignedWorkerId(cand.id)}
                            className="flex-1 rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] px-2 py-1 text-[10px] font-black text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                          >
                            {selected ? 'مُختار ✓' : 'اختيار'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSendForWorkerQuote(cand.id)}
                            className="flex-1 rounded-lg bg-violet-600 px-2 py-1 text-[10px] font-black text-white hover:bg-violet-700 disabled:opacity-50"
                          >
                            إرسال للتسعير
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* اختيار يدوي احتياطي */}
            <details className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-2.5">
              <summary className="cursor-pointer font-bold text-[var(--text-secondary)]">
                بحث واختيار يدوي بين كل الحرفيين المعتمدين ({dailyApprovedWorkers.length})
              </summary>
              <div className="mt-2.5 space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="relative">
                    <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      type="text"
                      value={workerSearch}
                      onChange={(e) => setWorkerSearch(e.target.value)}
                      placeholder="بحث باسم أو هاتف..."
                      className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] py-2 pl-2 pr-8 outline-none"
                    />
                  </div>
                  <select
                    value={workerTradeFilter}
                    onChange={(e) => setWorkerTradeFilter(e.target.value)}
                    className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 outline-none"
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
                    className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 outline-none"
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
                    className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 font-bold outline-none"
                  >
                    <option value="all">الجنس: الكل</option>
                    <option value="male">ذكر فقط</option>
                    <option value="female">أنثى فقط</option>
                  </select>
                </div>
                <select
                  value={assignedWorkerId}
                  onChange={(e) => setAssignedWorkerId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold outline-none"
                >
                  <option value="">— اختر مقدّم الخدمة —</option>
                  {filteredWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.is_available_today ? 'متاح اليوم — ' : 'مشغول — '}
                      {w.full_name} [{w.profile_mode === 'with_dashboard' ? 'بلوحة' : 'بدون لوحة'}] ({w.phone})
                    </option>
                  ))}
                </select>
              </div>
            </details>

            {/* فحص الولاء التلقائي */}
            {!order.is_emergency && loyaltyStatus && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-[11px] font-bold ${
                  loyaltyStatus.eligible
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                    : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
                }`}
              >
                <span>
                  حالة الولاء للعميل: {loyaltyStatus.completed_since_last}/{loyaltyStatus.threshold} طلبات عادية مكتملة
                  {loyaltyStatus.locked_by_open_order_code
                    ? ` (محجوز بالطلب المفتوح ${loyaltyStatus.locked_by_open_order_code})`
                    : loyaltyStatus.eligible
                      ? ` • مؤهل لإعفاء عمولة حتى ${formatYerAmount(loyaltyStatus.discount_cap)} ر.ي`
                      : ' • غير مؤهل بعد'}
                </span>
                {loyaltyStatus.eligible && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-black">
                    <input
                      type="checkbox"
                      checked={applyLoyalty}
                      onChange={(e) => setApplyLoyalty(e.target.checked)}
                      className="accent-emerald-600"
                    />
                    <span>تطبيق خصم الولاء</span>
                  </label>
                )}
              </div>
            )}

            {/* حقول التسعير وحاسبة العمولات الحية */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  أجر الحرفي المتفق عليه (ر.ي)
                </label>
                <input
                  type="number"
                  min={0}
                  value={workerWage}
                  onChange={(e) => setWorkerWage(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 font-black outline-none"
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
              {order.is_emergency && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--brand-emergency)]">
                    مكافأة سرعة الطوارئ (يدوي، ر.ي)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={emergencyBonus}
                    onChange={(e) => setEmergencyBonus(e.target.value)}
                    className="w-full rounded-xl border border-[var(--brand-emergency)]/40 bg-[var(--brand-emergency-soft)]/50 px-3 py-2 font-bold outline-none"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  خصم إنذار (ر.ي) / رسوم حوالة (ر.ي)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={warningDeduction}
                    onChange={(e) => setWarningDeduction(e.target.value)}
                    placeholder="إنذار"
                    className="w-1/2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 font-bold outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    value={transferFee}
                    onChange={(e) => setTransferFee(e.target.value)}
                    placeholder="حوالة"
                    className="w-1/2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 font-bold outline-none"
                  />
                </div>
              </div>
            </div>

            {/* ملخص الحساب الحي */}
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--brand-primary)]/25 bg-[var(--brand-primary-soft)]/45 p-3 text-[11px] font-bold sm:grid-cols-4">
              <div>
                <span className="block text-[var(--text-secondary)]">عمولة العميل ({order.is_emergency ? 'طوارئ' : 'عادي'}):</span>
                <strong className="text-sm font-black text-[var(--text-primary)]">
                  {formatYerAmount(calc.customer_commission_snapshot)} ر.ي
                  {calc.loyalty_discount_amount > 0 && (
                    <span className="block text-[10px] text-emerald-700 dark:text-emerald-300">
                      إعفاء ولاء: −{formatYerAmount(calc.loyalty_discount_amount)}
                    </span>
                  )}
                </strong>
              </div>
              <div>
                <span className="block text-[var(--text-secondary)]">
                  عمولة الحرفي ({calc.worker_profile_mode_snapshot === 'with_dashboard' ? 'بلوحة: 0%' : 'بدون لوحة'}):
                </span>
                <strong className="text-sm font-black text-[var(--text-primary)]">
                  {formatYerAmount(calc.worker_commission_snapshot)} ر.ي
                </strong>
              </div>
              <div>
                <span className="block text-[var(--text-secondary)]">يدفع العميل (النهائي):</span>
                <strong className="text-sm font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                  {formatYerAmount(calc.final_price)} ر.ي
                </strong>
              </div>
              <div>
                <span className="block text-[var(--text-secondary)]">صافي عون / صافي الحرفي:</span>
                <strong className="block text-xs font-black text-emerald-700 dark:text-emerald-300">
                  عون: {formatYerAmount(calc.commission_amount)} ر.ي
                </strong>
                <strong className="block text-xs font-black text-[var(--text-primary)]">
                  الحرفي: {formatYerAmount(calc.worker_net_payout)} ر.ي
                  {calc.has_payout_deficit ? ' (عجز!)' : ''}
                </strong>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy || !assignedWorkerId}
                onClick={() => void handleSendForWorkerQuote(assignedWorkerId)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 font-black text-white hover:bg-violet-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>إرسال لمقدّم الخدمة للتسعير</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleApproveQuote()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 font-black text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>اعتماد وإرسال العرض للعميل</span>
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
            </div>
          </div>
        )}
      </div>

      {/* القسم ج: الدفع والتنفيذ ومفتاح GPS والخطوات اليدوية لـ no_dashboard */}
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

            {order.payment_rejection_reason && !order.payment_verified && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                سبب الرفض السابق للسند: {order.payment_rejection_reason}
                {order.status === 'quoted' ? ' (بانتظار إعادة الرفع من العميل)' : ''}
              </div>
            )}

            {/* خيار إظهار GPS لمقدّم الخدمة (يظهر فقط بعد تأكيد الدفع وعند وجود GPS) */}
            {order.payment_verified && hasGps && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-500/35 bg-sky-500/10 px-3 py-2.5">
                <label className="inline-flex cursor-pointer items-center gap-2 font-black text-sky-800 dark:text-sky-200">
                  <input
                    type="checkbox"
                    checked={showGps}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setShowGps(next);
                      void runUpdate(
                        { show_gps_to_worker: next },
                        next
                          ? 'تم إظهار موقع GPS لمقدّم الخدمة.'
                          : 'تم إخفاء موقع GPS عن مقدّم الخدمة.'
                      );
                    }}
                    className="accent-sky-600"
                  />
                  <MapPin className="h-4 w-4" />
                  <span>إظهار موقع GPS لمقدّم الخدمة</span>
                </label>
                <span className="text-[10px] font-bold text-[var(--text-secondary)]">
                  الافتراضي مغلق للخصوصية
                </span>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || !assignedWorkerId}
                onClick={() =>
                  void runUpdate(
                    {
                      assigned_worker_id: assignedWorkerId || null,
                      worker_wage: parseOptionalNum(workerWage),
                      commission_amount: calc.commission_amount,
                      final_price: calc.final_price,
                      scheduled_at_note: scheduledNote.trim() || null,
                      payment_verified: true,
                      payment_rejection_reason: null,
                      payment_rejected_at: null,
                      status: 'confirmed',
                    },
                    'تم تأكيد استلام الدفع وإشعار مقدّم الخدمة.',
                    async () => {
                      if (assignedWorkerId) {
                        const notifTitle = `تم تأكيد الطلب ${order.order_code}`;
                        const notifBody = `خدمة ${tradeName} في ${generalArea} — الموعد: ${scheduledNote || getScheduleText(order)}. أجرتك المتوقعة: ${formatYerAmount(calc.worker_net_before_transfer)} ريال.`;
                        try {
                          await dataAdapter.createNotification({
                            worker_id: assignedWorkerId,
                            order_id: order.id,
                            title: notifTitle,
                            body: notifBody,
                          });
                        } catch (err) {
                          console.warn('[Awn Notify] createNotification failed:', err);
                        }
                        try {
                          await dataAdapter.sendWorkerPush({
                            worker_id: assignedWorkerId,
                            order_id: order.id,
                            title: notifTitle,
                            body: notifBody,
                          });
                        } catch (err) {
                          console.warn('[Awn Notify] sendWorkerPush failed:', err);
                        }
                      }
                    }
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-accent)] px-3.5 py-2 font-black text-white hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>تأكيد استلام الدفع + إشعار مقدّم الخدمة</span>
              </button>

              {(order.status === 'payment_submitted' ||
                (!order.payment_verified &&
                  Boolean(order.payment_receipt_path) &&
                  order.status !== 'quoted' &&
                  order.status !== 'completed' &&
                  order.status !== 'cancelled')) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRejectModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--brand-emergency)]/40 bg-[var(--brand-emergency-soft)] px-3.5 py-2 font-black text-[var(--brand-emergency)] transition hover:bg-[var(--brand-emergency)] hover:text-white disabled:opacity-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>رفض السند</span>
                </button>
              )}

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

            {/* تحديث الخطوات الأربع يدوياً نيابةً عن الحرفي (أساسي لـ no_dashboard) */}
            {(isNoDashboardWorker ||
              order.status === 'confirmed' ||
              order.status === 'on_the_way' ||
              order.status === 'arrived') &&
              order.status !== 'completed' &&
              order.status !== 'cancelled' && (
                <div className="space-y-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3">
                  <p className="text-[11px] font-black text-[var(--text-primary)]">
                    تحديث خطوات التنفيذ يدوياً (نيابةً عن الحرفي بعد الاتصال الهاتفي):
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {FIELD_STEPS.map((step) => {
                      const active = order.status === step.status;
                      return (
                        <button
                          key={step.status}
                          type="button"
                          disabled={busy || active}
                          onClick={() =>
                            void runUpdate(
                              { status: step.status },
                              `تم تحديث حالة الطلب إلى «${step.label}».`
                            )
                          }
                          className={`rounded-xl px-2.5 py-2 text-[11px] font-black transition ${
                            active
                              ? 'bg-[var(--brand-primary)] text-white'
                              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]/45 disabled:opacity-50'
                          }`}
                        >
                          {step.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
          </div>
        )}
      </div>

      {/* القسم د: إشراف الدردشة والمخالفات (للطلبات اليومية فقط) */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
        <SectionHeader
          letter="د"
          title="إشراف الدردشة والمخالفات"
          icon={<MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />}
          open={openSections.chat}
          onToggle={() => toggleSection('chat')}
          badgeText={
            unreviewedViolationsCount > 0 ? `${unreviewedViolationsCount} مخالفة` : undefined
          }
        />
        {openSections.chat && (
          <div className="space-y-3 border-t border-[var(--border-soft)] p-3.5">
            {/* المخالفات المرصودة */}
            {orderViolations.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-rose-500/35 bg-rose-500/8 p-3">
                <p className="inline-flex items-center gap-1.5 font-black text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="h-4 w-4" />
                  <span>مخالفات فلتر الدردشة المرصودة ({orderViolations.length})</span>
                </p>
                {orderViolations.map((v) => (
                  <div
                    key={v.id}
                    className="space-y-2 rounded-xl border border-rose-500/25 bg-[var(--surface-card)] p-2.5 text-[11px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-black text-[var(--text-primary)]">
                        {v.sender_role === 'worker' ? 'مقدّم الخدمة' : 'العميل'} • {v.violation_type}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                          v.is_reviewed
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {v.is_reviewed ? 'تمت المراجعة' : 'بانتظار إجراء'}
                      </span>
                    </div>
                    <p className="rounded-lg bg-[var(--surface-bg)] px-2.5 py-1.5 font-bold text-[var(--text-primary)]">
                      {v.attempted_body}
                    </p>
                    <p className="text-[var(--text-secondary)]">السبب: {v.matched_reason}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {v.sender_role === 'worker' && (v.sender_worker_id || order.assigned_worker_id) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleSuspendViolatingWorker(
                              v.sender_worker_id || order.assigned_worker_id!,
                              v.id
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-black text-white hover:bg-rose-700"
                        >
                          <Ban className="h-3 w-3" />
                          <span>حظر مقدّم الخدمة (suspended)</span>
                        </button>
                      )}
                      {v.sender_role === 'customer' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleBlockCustomerPhone(
                              v.sender_phone || order.customer_phone,
                              v.id
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-black text-white hover:bg-rose-700"
                        >
                          <Ban className="h-3 w-3" />
                          <span>إضافة رقم العميل للقائمة السوداء</span>
                        </button>
                      )}
                      {!v.is_reviewed && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleMarkViolationReviewed(v.id)}
                          className="rounded-lg border border-[var(--border-soft)] bg-[var(--surface-muted)] px-2.5 py-1 font-bold text-[var(--text-primary)]"
                        >
                          تحديد كمراجَع
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* سجل الرسائل */}
            <div className="max-h-56 space-y-2 overflow-y-auto rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3">
              {loadingMessages ? (
                <p className="py-4 text-center text-[11px] font-bold text-[var(--text-secondary)]">
                  جاري تحميل الرسائل...
                </p>
              ) : messages.length === 0 ? (
                <p className="py-4 text-center text-[11px] font-bold text-[var(--text-secondary)]">
                  لا توجد رسائل بعد في محادثة هذا الطلب.
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl px-3 py-2 text-[11px] ${
                      m.sender_role === 'admin'
                        ? 'mr-6 bg-[var(--brand-primary-soft)] text-[var(--text-primary)]'
                        : m.sender_role === 'worker'
                          ? 'ml-6 bg-emerald-500/12 text-[var(--text-primary)]'
                          : 'bg-[var(--surface-card)] text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px] font-black text-[var(--text-secondary)]">
                      <span>
                        {m.sender_role === 'admin'
                          ? 'الإدارة (جسر التواصل)'
                          : m.sender_role === 'worker'
                            ? 'مقدّم الخدمة'
                            : 'العميل'}
                      </span>
                      <span>
                        {new Date(m.created_at).toLocaleString('ar-YE', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                    </div>
                    <p className="font-bold leading-5">{m.body}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendAdminMessage} className="flex gap-2">
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="اكتب رسالة إشرافية أو انقل رد الحرفي (no_dashboard)..."
                className="flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 text-xs font-bold outline-none focus:border-[var(--brand-primary)]"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatDraft.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-black text-white disabled:opacity-50"
              >
                {sendingChat ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                <span>إرسال</span>
              </button>
            </form>
          </div>
        )}
      </div>

      {/* القسم هـ: الإغلاق وصرف الأجر / الإلغاء المرن */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
        <SectionHeader
          letter="هـ"
          title="الإغلاق وصرف الأجر / الإلغاء المرن"
          icon={<Wallet className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />}
          open={openSections.closure}
          onToggle={() => toggleSection('closure')}
          highlight={order.status === 'pending_admin_review'}
        />
        {openSections.closure && (
          <div className="space-y-4 border-t border-[var(--border-soft)] p-3.5">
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

            {(order.status === 'confirmed' ||
              order.status === 'on_the_way' ||
              order.status === 'arrived' ||
              order.status === 'pending_admin_review') && (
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
              <div className="flex flex-wrap items-center justify-between gap-2 font-black text-[var(--text-primary)]">
                <span className="inline-flex items-center gap-1.5">
                  <Wallet className="h-4 w-4 text-[var(--brand-accent)]" />
                  <span>توثيق صرف مستحقات مقدّم الخدمة</span>
                </span>
                <span className="rounded-lg bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-black text-emerald-700 dark:text-emerald-300">
                  صافي التحويل: {formatYerAmount(storedPayout.netPayout)} ر.ي
                  {storedPayout.hasDeficit ? ` (عجز ${formatYerAmount(storedPayout.deficitAmount)})` : ''}
                </span>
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
                  placeholder="ملاحظة رسوم الحوالة"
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
                onClick={() => {
                  const targetWorkerId = assignedWorkerId || order.assigned_worker_id;
                  const becamePaid =
                    payoutStatus === 'paid' && order.worker_payout_status !== 'paid';
                  void runUpdate(
                    {
                      worker_payout_status: payoutStatus,
                      payout_method: (payoutMethod || null) as PayoutMethod | null,
                      payout_ref_number: payoutRef.trim() || null,
                      transfer_fee_note: transferFeeNote.trim() || null,
                      transfer_fee_amount: parseOptionalNum(transferFee) ?? 0,
                      emergency_speed_bonus: order.is_emergency
                        ? parseOptionalNum(emergencyBonus) ?? 0
                        : 0,
                      warning_deduction_amount: parseOptionalNum(warningDeduction) ?? 0,
                      payout_date: payoutDate ? new Date(payoutDate).toISOString() : null,
                    },
                    'تم حفظ بيانات صرف مستحقات مقدّم الخدمة.',
                    becamePaid && targetWorkerId
                      ? async () => {
                          await notifyWorkerForOrder(
                            targetWorkerId,
                            `تم تحويل مستحقات الطلب ${order.order_code}`,
                            `تم توثيق وتحويل مستحقاتك للطلب ${order.order_code} (${tradeName}).`
                          );
                        }
                      : undefined
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] px-3.5 py-2 font-bold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>حفظ توثيق الصرف</span>
              </button>
            </div>

            {/* الإلغاء المرن وملاحظات الإدارة الداخلية */}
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
                  onClick={() => {
                    const targetWorkerId = assignedWorkerId || order.assigned_worker_id;
                    const wasNotCancelled = order.status !== 'cancelled';
                    void runUpdate(
                      {
                        status: 'cancelled',
                        cancellation_fee: parseOptionalNum(cancelFee),
                        refund_amount: parseOptionalNum(refundAmount),
                        cancellation_note: cancelNote.trim() || null,
                        admin_notes: adminNotes.trim() || null,
                      },
                      'تم إلغاء الطلب وتوثيق الخصم/الاسترجاع.',
                      wasNotCancelled && targetWorkerId
                        ? async () => {
                            await notifyWorkerForOrder(
                              targetWorkerId,
                              `تم إلغاء الطلب ${order.order_code}`,
                              `تم إلغاء الطلب ${order.order_code} (${tradeName}) من إدارة عون.`
                            );
                          }
                        : undefined
                    );
                  }}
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

      <RejectReceiptModal
        isOpen={rejectModalOpen}
        orderCode={order.order_code}
        busy={busy}
        onClose={() => setRejectModalOpen(false)}
        onConfirm={async (reason) => {
          await runUpdate(
            {
              status: 'quoted',
              payment_verified: false,
              payment_rejection_reason: reason,
              payment_rejected_at: new Date().toISOString(),
            },
            'تم رفض سند الدفع وإعادة الطلب لحالة «تم التسعير» لإعادة الرفع.'
          );
          setRejectModalOpen(false);
        }}
      />
    </div>
  );
}

// ============================================================================
// محرر طلب الشركات (B2B — بدون دردشة ولا خطوات ميدانية ولا GPS)
// ============================================================================
function EmployeeB2bOrderEditor({
  order,
  approvedWorkers,
  settings,
  onRefresh,
  onPatchOrder,
  onPreviewImage,
}: Omit<OrderEditorProps, 'trades' | 'districts' | 'tradeName' | 'orderViolations' | 'onRefreshViolations' | 'onPatchWorker'>) {
  const employeeWorkers = useMemo(
    () => approvedWorkers.filter((w) => w.worker_category === 'employee'),
    [approvedWorkers]
  );

  const [assignedEmployeeId, setAssignedEmployeeId] = useState(order.assigned_worker_id ?? '');
  const [agreedSalary, setAgreedSalary] = useState(
    order.agreed_salary !== null && order.agreed_salary !== undefined
      ? String(order.agreed_salary)
      : order.proposed_salary !== null && order.proposed_salary !== undefined
        ? String(order.proposed_salary)
        : ''
  );
  const [adminNotes, setAdminNotes] = useState(order.admin_notes ?? '');
  const { showAlert, showToast } = useAppFeedback();
  const [busy, setBusy] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const setMsg = useCallback(
    (text: string) => {
      if (text) showToast(text);
    },
    [showToast]
  );
  const setErrMsg = useCallback(
    (text: string) => {
      if (text) showAlert(text);
    },
    [showAlert]
  );

  const selectedEmployee =
    employeeWorkers.find((w) => w.id === assignedEmployeeId) ?? null;

  const hasCvPdf = Boolean(selectedEmployee?.cv_path);
  const hasDigitalStatement = Boolean(
    selectedEmployee &&
      (selectedEmployee.job_title ||
        selectedEmployee.specialization ||
        selectedEmployee.education_degree ||
        (selectedEmployee.employee_skills?.length ?? 0) > 0)
  );
  const cvStatusLabel =
    hasCvPdf && hasDigitalStatement
      ? 'ملف PDF + بيان رقمي'
      : hasCvPdf
        ? 'ملف PDF فقط'
        : hasDigitalStatement
          ? 'بيان رقمي فقط'
          : 'لم تُضف سيرة ذاتية بعد';

  const parsedSalary = agreedSalary.trim() ? Number(agreedSalary) : 0;
  const calc = useMemo(
    () =>
      calculateOrderCommission({
        orderType: 'employee',
        agreedSalary: Number.isFinite(parsedSalary) ? parsedSalary : 0,
        settings,
      }),
    [parsedSalary, settings]
  );

  const runUpdate = async (
    patch: Parameters<typeof dataAdapter.adminUpdateOrder>[1],
    successText: string
  ) => {
    setBusy(true);
    try {
      await dataAdapter.adminUpdateOrder(order.id, patch);
      onPatchOrder?.(order.id, patch);
      setMsg(successText);
      void onRefresh({ silent: true });
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذّر تنفيذ العملية.');
    } finally {
      setBusy(false);
    }
  };

  const openOrderReceipt = async () => {
    if (!order.payment_receipt_path) return;
    const url = await dataAdapter.getSignedFileUrl('order-files', order.payment_receipt_path, 600);
    if (url) onPreviewImage(url, `سند دفع الشركة ${order.order_code}`);
    else setErrMsg('تعذّر فتح صورة سند الدفع.');
  };

  const openEmployeeCvPdf = async () => {
    if (!selectedEmployee?.cv_path) return;
    setErrMsg('');
    const url = await dataAdapter.getSignedFileUrl('worker-docs', selectedEmployee.cv_path, 600);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      setErrMsg('تعذّر توليد رابط مؤقت لملف CV (PDF).');
    }
  };

  const companyWaUrl = buildWhatsAppUrl(
    order.customer_phone,
    `مرحباً ${order.company_contact_person || order.customer_name}، نتواصل معك من فريق منصة عون بخصوص طلب التوظيف رقم ${order.order_code}${selectedEmployee?.employee_code ? ` للمرشّح (${selectedEmployee.employee_code})` : ''}. نرفق لكم ملف السيرة الذاتية (PDF) المعتمد.`
  );

  return (
    <div className="space-y-3 border-t border-[var(--border-soft)] bg-[var(--surface-bg)]/55 p-3.5 text-xs sm:p-4">
      <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/8 px-3.5 py-2.5 text-[11px] font-bold text-indigo-800 dark:text-indigo-200">
        طلب توظيف شركات (B2B): لا يتضمن دردشة نصية أو خطوات تنفيذ ميدانية أو GPS. عمولة عون على الشركة فقط (الراتب لا يمر عبر المنصة).
      </div>

      {/* بيانات الشركة والموظف المطلوب */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <h4 className="font-black text-[var(--text-primary)]">بيانات الشركة</h4>
          <p><strong>الشركة:</strong> {order.company_name || order.customer_name}</p>
          <p><strong>المسؤول:</strong> {order.company_contact_person || order.customer_name}</p>
          <p dir="ltr" className="text-right font-bold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
            {order.customer_phone}
          </p>
          <p><strong>مقر العمل:</strong> {order.work_location_text || '—'}</p>
          <p>
            <strong>سياسة عدم الاسترداد بعد تسليم CV:</strong>{' '}
            {order.no_refund_policy_accepted ? 'موافق ✓' : 'غير محدّد'}
          </p>
        </div>

        <div className="space-y-1.5">
          <h4 className="font-black text-[var(--text-primary)]">متطلبات الوظيفة</h4>
          <p><strong>المسمى المطلوب:</strong> {order.requested_job_title || '—'}</p>
          <p><strong>التخصص:</strong> {order.requested_specialization || '—'}</p>
          <p><strong>الخبرة المطلوبة:</strong> {order.requested_experience_years ?? '—'} سنوات</p>
          <p><strong>المؤهل:</strong> {order.requested_education || '—'}</p>
          <p>
            <strong>نوع الدوام:</strong>{' '}
            {order.requested_work_schedule
              ? WORK_SCHEDULE_LABEL[order.requested_work_schedule] ?? order.requested_work_schedule
              : '—'}
          </p>
          <p>
            <strong>الراتب المقترح:</strong>{' '}
            {order.proposed_salary ? `${formatYerAmount(order.proposed_salary)} ر.ي` : '—'}
          </p>
        </div>
      </div>

      {/* اختيار الموظف + حالة السيرة الذاتية */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="inline-flex items-center gap-1.5 font-black text-[var(--text-primary)]">
            <Briefcase className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>المرشّح الموظف وحالة السيرة الذاتية</span>
          </h4>
          {selectedEmployee && (
            <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-black text-indigo-700 dark:text-indigo-300">
              {cvStatusLabel}
            </span>
          )}
        </div>

        <select
          value={assignedEmployeeId}
          onChange={(e) => setAssignedEmployeeId(e.target.value)}
          className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2.5 font-bold outline-none"
        >
          <option value="">— اختر موظفاً رسمياً معتمداً —</option>
          {employeeWorkers.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.employee_code ? `[${emp.employee_code}] ` : ''}
              {emp.full_name} — {emp.job_title || emp.specialization || 'موظف رسمي'} (
              {emp.employee_availability_status === 'hired' ? 'تم توظيفه' : 'متاح'})
            </option>
          ))}
        </select>

        {selectedEmployee && (
          <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 text-[11px] space-y-1">
            <p className="font-black text-[var(--text-primary)]">
              {selectedEmployee.full_name}{' '}
              {selectedEmployee.employee_code ? `(${selectedEmployee.employee_code})` : ''}
            </p>
            <p>
              <strong>المسمى والتخصص:</strong> {selectedEmployee.job_title || '—'} • {selectedEmployee.specialization || '—'}
            </p>
            <p>
              <strong>المؤهل:</strong> {selectedEmployee.education_degree || '—'}{' '}
              {selectedEmployee.education_institution ? `— ${selectedEmployee.education_institution}` : ''}
            </p>
            <p>
              <strong>المهارات:</strong>{' '}
              {(selectedEmployee.employee_skills ?? []).join('، ') || '—'}
            </p>
          </div>
        )}
      </div>

      {/* تسعير عمولة الشركة فقط */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5">
        <h4 className="inline-flex items-center gap-1.5 font-black text-[var(--text-primary)]">
          <Calculator className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
          <span>تسعير عمولة الشركة فقط (عمولة الموظف 0%)</span>
        </h4>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
              الراتب المتفق عليه (مرجع لحساب النسبة فقط — ر.ي)
            </label>
            <input
              type="number"
              min={0}
              value={agreedSalary}
              onChange={(e) => setAgreedSalary(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 font-black outline-none"
            />
          </div>
          <div className="flex flex-col justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2">
            <span className="text-[11px] font-bold text-[var(--text-secondary)]">
              عمولة عون المطلوبة من الشركة (final_price):
            </span>
            <strong className="text-lg font-black text-indigo-700 dark:text-indigo-300">
              {formatYerAmount(calc.final_price)} ر.ي
            </strong>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || !assignedEmployeeId}
            onClick={() =>
              void runUpdate(
                {
                  assigned_worker_id: assignedEmployeeId,
                  agreed_salary: Number.isFinite(parsedSalary) && parsedSalary > 0 ? parsedSalary : null,
                  commission_amount: calc.commission_amount,
                  final_price: calc.final_price,
                  customer_commission_type_snapshot: calc.customer_commission_type_snapshot,
                  customer_commission_rate_snapshot: calc.customer_commission_rate_snapshot,
                  customer_commission_base_snapshot: calc.customer_commission_base_snapshot,
                  customer_commission_snapshot: calc.customer_commission_snapshot,
                  worker_commission_type_snapshot: 'fixed',
                  worker_commission_rate_snapshot: 0,
                  worker_commission_snapshot: 0,
                  status: 'quoted',
                  admin_notes: adminNotes.trim() || null,
                },
                'تم إرسال عرض عمولة التوظيف للشركة.'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 font-black text-white disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>إرسال عرض العمولة للشركة</span>
          </button>
        </div>
      </div>

      {/* الدفع + فتح الـ CV + أزرار التسليم السريع */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {order.payment_receipt_path ? (
            <button
              type="button"
              onClick={() => void openOrderReceipt()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>معاينة سند دفع الشركة</span>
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
            {order.payment_verified ? 'تم تأكيد دفع العمولة ✓' : 'الدفع غير مؤكد بعد'}
          </span>
          <span
            className={`rounded-xl px-2.5 py-1.5 text-[11px] font-black ${
              order.cv_unlocked_after_payment
                ? 'bg-indigo-600 text-white'
                : 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300'
            }`}
          >
            {order.cv_unlocked_after_payment
              ? 'البيان الرقمي مكشوف للشركة ✓'
              : 'البيان الرقمي مغلق'}
          </span>
        </div>

        {order.payment_rejection_reason && !order.payment_verified && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-200">
            سبب الرفض السابق للسند: {order.payment_rejection_reason}
            {order.status === 'quoted' ? ' (بانتظار إعادة الرفع من العميل)' : ''}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {!order.payment_verified && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runUpdate(
                  {
                    payment_verified: true,
                    payment_rejection_reason: null,
                    payment_rejected_at: null,
                    status: 'confirmed',
                  },
                  'تم تأكيد استلام عمولة الشركة.'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-accent)] px-3.5 py-2 font-black text-white disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>تأكيد استلام الدفع</span>
            </button>
          )}

          {(order.status === 'payment_submitted' ||
            (!order.payment_verified &&
              Boolean(order.payment_receipt_path) &&
              order.status !== 'quoted' &&
              order.status !== 'completed' &&
              order.status !== 'cancelled')) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setRejectModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--brand-emergency)]/40 bg-[var(--brand-emergency-soft)] px-3.5 py-2 font-black text-[var(--brand-emergency)] transition hover:bg-[var(--brand-emergency)] hover:text-white disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>رفض السند</span>
            </button>
          )}

          {order.payment_verified && !order.cv_unlocked_after_payment && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runUpdate(
                  { cv_unlocked_after_payment: true },
                  'تم فتح البيان الرقمي وبيانات التواصل للمرشّح داخل /my-orders.'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-black text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Unlock className="h-3.5 w-3.5" />
              <span>فتح السيرة الذاتية وبيانات التواصل للشركة</span>
            </button>
          )}

          {hasCvPdf && (
            <button
              type="button"
              onClick={() => void openEmployeeCvPdf()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/12 px-3.5 py-2 font-black text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>معاينة / تحميل CV (PDF)</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          )}

          <a
            href={companyWaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-black text-white hover:bg-emerald-700"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>إرسال للشركة عبر واتساب</span>
          </a>
        </div>

        {/* ملاحظات وإغلاق / إلغاء */}
        <textarea
          rows={2}
          value={adminNotes}
          onChange={(e) => setAdminNotes(e.target.value)}
          placeholder="ملاحظات داخلية لفريق عون..."
          className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runUpdate({ admin_notes: adminNotes.trim() || null }, 'تم حفظ الملاحظات.')
            }
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2 font-bold"
          >
            حفظ الملاحظات
          </button>
          {order.status !== 'completed' && order.status !== 'cancelled' && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runUpdate(
                  { status: 'completed', admin_notes: adminNotes.trim() || null },
                  'تم إغلاق طلب الشركة كمكتمل.'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 font-black text-white"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>إغلاق الطلب كمكتمل</span>
            </button>
          )}
          {order.status !== 'cancelled' && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runUpdate(
                  { status: 'cancelled', admin_notes: adminNotes.trim() || null },
                  'تم إلغاء طلب الشركة.'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 font-black text-white"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>إلغاء الطلب</span>
            </button>
          )}
        </div>
      </div>

      <RejectReceiptModal
        isOpen={rejectModalOpen}
        orderCode={order.order_code}
        busy={busy}
        onClose={() => setRejectModalOpen(false)}
        onConfirm={async (reason) => {
          await runUpdate(
            {
              status: 'quoted',
              payment_verified: false,
              payment_rejection_reason: reason,
              payment_rejected_at: new Date().toISOString(),
            },
            'تم رفض سند الدفع وإعادة طلب الشركة لحالة «تم التسعير» لإعادة الرفع.'
          );
          setRejectModalOpen(false);
        }}
      />
    </div>
  );
}

// ============================================================================
// المكوّن الرئيسي OrdersTab
// ============================================================================
export function OrdersTab({
  orders,
  workers,
  trades,
  governorates,
  districts,
  settings,
  statusFilter,
  emergencyOnly,
  onStatusFilterChange,
  onEmergencyOnlyChange,
  onRefresh,
  onPatchOrder,
  onPatchWorker,
  onOrderCreated,
  violations: externalViolations,
  onRefreshViolations: externalRefreshViolations,
  onPreviewImage,
}: OrdersTabProps) {
  const [orderTypeTab, setOrderTypeTab] = useState<OrderType>('daily');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [internalViolations, setInternalViolations] = useState<ChatViolationRecord[]>([]);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);

  const violations = externalViolations ?? internalViolations;

  const loadViolations = useCallback(async () => {
    if (externalRefreshViolations) {
      await externalRefreshViolations();
      return;
    }
    try {
      const list = await dataAdapter.adminListChatViolations();
      setInternalViolations(list);
    } catch {
      // ignore if not ready
    }
  }, [externalRefreshViolations]);

  useEffect(() => {
    if (externalViolations !== undefined) return;
    let active = true;
    dataAdapter
      .adminListChatViolations()
      .then((list) => {
        if (active) setInternalViolations(list);
      })
      .catch(() => {
        // ignore if not ready
      });
    return () => {
      active = false;
    };
  }, [externalViolations]);

  const tradeMap = useMemo(() => new Map(trades.map((t) => [t.id, t.name])), [trades]);
  const govMap = useMemo(() => new Map(governorates.map((g) => [g.id, g.name])), [governorates]);
  const distMap = useMemo(() => new Map(districts.map((d) => [d.id, d.name])), [districts]);

  const violationsByOrder = useMemo(() => {
    const map = new Map<string, ChatViolationRecord[]>();
    for (const v of violations) {
      const list = map.get(v.order_id) ?? [];
      list.push(v);
      map.set(v.order_id, list);
    }
    return map;
  }, [violations]);

  const approvedWorkers = useMemo(
    () => workers.filter((w) => w.status === 'approved'),
    [workers]
  );

  const dailyCount = useMemo(
    () => orders.filter((o) => (o.order_type ?? 'daily') === 'daily').length,
    [orders]
  );
  const employeeCount = useMemo(
    () => orders.filter((o) => o.order_type === 'employee').length,
    [orders]
  );

  const scopedOrders = useMemo(
    () => orders.filter((o) => (o.order_type ?? 'daily') === orderTypeTab),
    [orders, orderTypeTab]
  );

  const stageCounts = useMemo(() => {
    const counts: Record<'all' | OrderStatusV2, number> = {
      all: scopedOrders.length,
      new: 0,
      awaiting_worker_quote: 0,
      worker_quoted: 0,
      quoted: 0,
      payment_submitted: 0,
      confirmed: 0,
      on_the_way: 0,
      arrived: 0,
      pending_admin_review: 0,
      completed: 0,
      cancelled: 0,
    };
    let openEmergency = 0;
    for (const o of scopedOrders) {
      counts[o.status] += 1;
      if (isActiveEmergency(o)) openEmergency += 1;
    }
    return { ...counts, openEmergency };
  }, [scopedOrders]);

  const filteredOrders = useMemo(() => {
    const q = normalizeArabic(searchQuery.trim());
    return [...scopedOrders]
      .filter((o) => {
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (orderTypeTab === 'daily' && emergencyOnly && !isActiveEmergency(o)) return false;
        if (q) {
          const govName = govMap.get(o.governorate_id) ?? '';
          const distName = o.district_id ? distMap.get(o.district_id) ?? '' : o.custom_area_text ?? '';
          const tradeName = o.trade_id ? tradeMap.get(o.trade_id) ?? '' : o.custom_trade_text ?? '';
          const hay = normalizeArabic(
            `${o.order_code} ${o.customer_name} ${o.customer_phone} ${o.company_name ?? ''} ${o.requested_job_title ?? ''} ${govName} ${distName} ${tradeName}`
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
  }, [scopedOrders, orderTypeTab, statusFilter, emergencyOnly, searchQuery, govMap, distMap, tradeMap]);

  return (
    <div className="space-y-3.5">
      {/* المبدّل العلوي: الطلبات اليومية | طلبات الشركات (B2B) + زر إضافة طلب هاتفي */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setOrderTypeTab('daily');
              setExpandedId(null);
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black transition ${
              orderTypeTab === 'daily'
                ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
            }`}
          >
            <UserCheck className="h-4 w-4" />
            <span>الطلبات اليومية ({dailyCount})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOrderTypeTab('employee');
              setExpandedId(null);
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black transition ${
              orderTypeTab === 'employee'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
            }`}
          >
            <Briefcase className="h-4 w-4" />
            <span>طلبات الشركات (B2B) ({employeeCount})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPhoneModalOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[var(--brand-secondary)] px-4 py-2.5 text-xs font-black text-white shadow-xs transition hover:bg-[var(--brand-secondary-hover)]"
        >
          <Plus className="h-4 w-4" />
          <span>طلب هاتفي</span>
        </button>
      </div>

      {/* شريط البحث والفلتر السريع */}
      <div className="space-y-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                orderTypeTab === 'daily'
                  ? 'ابحث برقم الطلب (AWN-...)، اسم العميل، الجوال، أو المديرية...'
                  : 'ابحث برقم الطلب، اسم الشركة، المسمى الوظيفي، أو الجوال...'
              }
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-2.5 pl-4 pr-10 text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
            />
          </div>
          {orderTypeTab === 'daily' && (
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
          )}
        </div>

        {/* شرائح المراحل مع العدّادات */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
          {STATUS_FILTERS.filter((f) =>
            orderTypeTab === 'employee'
              ? f.key !== 'awaiting_worker_quote' &&
                f.key !== 'worker_quoted' &&
                f.key !== 'on_the_way' &&
                f.key !== 'arrived'
              : true
          ).map((f) => {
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
            const isB2b = order.order_type === 'employee';
            const tradeName = isB2b
              ? order.requested_job_title || 'توظيف موظف رسمي'
              : order.trade_id
                ? tradeMap.get(order.trade_id) ?? order.custom_trade_text ?? 'خدمة عامة'
                : order.custom_trade_text ?? 'خدمة عامة';
            const generalArea = [
              govMap.get(order.governorate_id),
              order.district_id ? distMap.get(order.district_id) : order.custom_area_text,
            ]
              .filter(Boolean)
              .join(' — ');
            const badge = STATUS_BADGE[order.status];
            const orderViolations = violationsByOrder.get(order.id) ?? [];
            const hasOpenViolations = orderViolations.some((v) => !v.is_reviewed);

            return (
              <div
                key={order.id}
                className={`overflow-hidden rounded-3xl border bg-[var(--surface-card)] shadow-[var(--shadow-card)] ${
                  pinnedEmergency
                    ? 'border-[var(--brand-emergency)] ring-1 ring-[var(--brand-emergency)]/35'
                    : hasOpenViolations
                      ? 'border-rose-500/60 ring-1 ring-rose-500/20'
                      : isB2b
                        ? 'border-indigo-500/35'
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
                      {order.is_emergency && !isB2b && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-emergency)] px-2 py-0.5 text-[10px] font-black text-white">
                          <Zap className="h-3 w-3 fill-white" />
                          <span>طوارئ</span>
                        </span>
                      )}
                      {order.is_remote_service && !isB2b && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-black text-indigo-700 dark:text-indigo-300">
                          <Globe className="h-3 w-3" />
                          <span>عن بُعد</span>
                        </span>
                      )}
                      {hasOpenViolations && !isB2b && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white">
                          <ShieldAlert className="h-3 w-3" />
                          <span>مخالفة دردشة</span>
                        </span>
                      )}
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {order.order_source && order.order_source !== 'web' && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black ${ORDER_SOURCE_BADGE[order.order_source].cls}`}
                        >
                          {ORDER_SOURCE_BADGE[order.order_source].label}
                        </span>
                      )}
                      {!isB2b && order.preferred_worker_id && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                          <UserCheck className="h-3 w-3" />
                          <span>مقدّم خدمة مفضّل</span>
                        </span>
                      )}
                      {!isB2b &&
                        order.worker_payout_status === 'paid' &&
                        order.status !== 'cancelled' && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                            الأجر محوّل ✓
                          </span>
                        )}
                      {isB2b && order.cv_unlocked_after_payment && (
                        <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-black text-white">
                          CV مفتوح ✓
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 truncate text-sm font-black text-[var(--text-primary)]">
                      {tradeName} — {isB2b ? order.company_name || order.customer_name : order.customer_name}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                      {isB2b ? order.work_location_text || generalArea : order.is_remote_service ? 'عن بُعد' : generalArea}
                      {' • '}
                      {getScheduleText(order)}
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

                {expanded &&
                  (isB2b ? (
                    <EmployeeB2bOrderEditor
                      order={order}
                      approvedWorkers={approvedWorkers}
                      settings={settings}
                      generalArea={generalArea}
                      onRefresh={onRefresh}
                      onPatchOrder={onPatchOrder}
                      onPreviewImage={onPreviewImage}
                    />
                  ) : (
                    <DailyOrderEditor
                      order={order}
                      approvedWorkers={approvedWorkers}
                      preferredWorker={
                        order.preferred_worker_id
                          ? workers.find((w) => w.id === order.preferred_worker_id) ?? null
                          : null
                      }
                      trades={trades}
                      districts={districts}
                      settings={settings}
                      tradeName={tradeName}
                      generalArea={generalArea}
                      orderViolations={orderViolations}
                      onRefresh={onRefresh}
                      onPatchOrder={onPatchOrder}
                      onPatchWorker={onPatchWorker}
                      onRefreshViolations={loadViolations}
                      onPreviewImage={onPreviewImage}
                    />
                  ))}
              </div>
            );
          })}
        </div>
      )}

      <AdminPhoneOrderModal
        isOpen={phoneModalOpen}
        trades={trades}
        governorates={governorates}
        districts={districts}
        onClose={() => setPhoneModalOpen(false)}
        onCreated={async (receipt) => {
          onOrderCreated?.(receipt.id);
          setOrderTypeTab('daily');
          onStatusFilterChange('all');
          onEmergencyOnlyChange(false);
          await onRefresh({ silent: true });
          setExpandedId(receipt.id);
        }}
      />
    </div>
  );
}
