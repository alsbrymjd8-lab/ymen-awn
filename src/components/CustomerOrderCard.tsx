import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Briefcase,
  Camera,
  Check,
  Clock,
  FileText,
  Gift,
  Globe,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  UserCheck,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';
import { dataAdapter } from '../services/dataService';
import { useAppFeedback } from '../context/app-feedback-context';
import type {
  AppSettings,
  CustomerOrderTrackingView,
  CvStatement,
  OrderStatusV2,
} from '../types';
import { UNIFIED_SUPPORT_PHONE } from '../utils/constants';
import type { SavedCustomerOrderRef } from '../utils/customerOrdersStorage';
import { compressImageToBase64 } from '../utils/image';
import { buildWhatsAppUrl } from '../utils/phone';
import { toArabicNetworkErrorMessage } from '../utils/networkError';
import { getWorkerBadgeMetaById } from '../utils/workerBadges';

const OrderChatPanel = lazy(() =>
  import('./OrderChatPanel').then((m) => ({ default: m.OrderChatPanel }))
);

const DAILY_STATUS_STEPS: Array<{ key: OrderStatusV2; label: string }> = [
  { key: 'new', label: 'استلام' },
  { key: 'quoted', label: 'تسعير' },
  { key: 'payment_submitted', label: 'الدفع' },
  { key: 'confirmed', label: 'مؤكد' },
  { key: 'on_the_way', label: 'بالطريق' },
  { key: 'arrived', label: 'وصل' },
  { key: 'pending_admin_review', label: 'إغلاق' },
  { key: 'completed', label: 'مكتمل' },
];

const WORK_SCHEDULE_LABEL: Record<string, string> = {
  full_time: 'دوام كامل',
  part_time: 'دوام جزئي',
  both: 'دوام كامل أو جزئي',
};

function getDailyStepIndex(status: OrderStatusV2): number {
  if (status === 'cancelled') return -1;
  if (status === 'awaiting_worker_quote' || status === 'worker_quoted') return 0;
  return DAILY_STATUS_STEPS.findIndex((s) => s.key === status);
}

function formatYemeniCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  return `${Math.round(amount).toLocaleString('en-US')} ريال يمني`;
}

function renderCvStatementBlock(statement: CvStatement | null | undefined) {
  if (!statement) return null;
  const hasAny =
    Boolean(statement.summary?.trim()) ||
    statement.work_experiences.length > 0 ||
    statement.courses.length > 0 ||
    statement.languages.length > 0;
  if (!hasAny) return null;

  return (
    <div className="space-y-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3 text-[11px] leading-5">
      <p className="font-black text-[var(--text-primary)]">البيان الرقمي للسيرة الذاتية</p>
      {statement.summary?.trim() && (
        <p className="text-[var(--text-secondary)]">{statement.summary.trim()}</p>
      )}
      {statement.work_experiences.length > 0 && (
        <div>
          <strong className="text-[var(--text-primary)]">الخبرات السابقة:</strong>
          <ul className="list-inside list-disc text-[var(--text-secondary)]">
            {statement.work_experiences.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {statement.courses.length > 0 && (
        <div>
          <strong className="text-[var(--text-primary)]">الدورات والشهادات:</strong>
          <ul className="list-inside list-disc text-[var(--text-secondary)]">
            {statement.courses.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {statement.languages.length > 0 && (
        <p className="text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">اللغات:</strong>{' '}
          {statement.languages.join(' • ')}
        </p>
      )}
    </div>
  );
}

interface CustomerOrderCardProps {
  orderRef: SavedCustomerOrderRef;
  view: CustomerOrderTrackingView;
  settings: AppSettings;
  onRefresh: () => Promise<void>;
  onPatchView?: (orderCode: string, patch: Partial<CustomerOrderTrackingView>) => void;
  onChatOpenChange?: (orderCode: string, isOpen: boolean) => void;
  onRemoveLocal: (orderCode: string) => void;
}

export function CustomerOrderCard({
  orderRef,
  view,
  settings,
  onRefresh,
  onPatchView,
  onChatOpenChange,
  onRemoveLocal,
}: CustomerOrderCardProps) {
  const navigate = useNavigate();
  const isB2b = view.order_type === 'employee';
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(view.disclaimer_accepted);
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [showRatingForm, setShowRatingForm] = useState(
    !isB2b && view.status === 'pending_admin_review' && view.customer_rating === null
  );
  const [ratingValue, setRatingValue] = useState<number>(view.customer_rating ?? 5);
  const [feedback, setFeedback] = useState(view.customer_feedback ?? '');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [chatOpen, setChatOpen] = useState(
    !isB2b &&
      (view.status === 'confirmed' ||
        view.status === 'on_the_way' ||
        view.status === 'arrived' ||
        view.status === 'pending_admin_review') &&
      (view.unread_messages_count ?? 0) > 0
  );

  useEffect(() => {
    onChatOpenChange?.(orderRef.order_code, chatOpen);
    return () => {
      onChatOpenChange?.(orderRef.order_code, false);
    };
  }, [chatOpen, onChatOpenChange, orderRef.order_code]);

  const prevStatusRef = useRef<OrderStatusV2>(view.status);
  useEffect(() => {
    if (
      prevStatusRef.current !== 'pending_admin_review' &&
      view.status === 'pending_admin_review' &&
      !isB2b &&
      view.customer_rating === null &&
      !view.rated_at
    ) {
      setShowRatingForm(true);
    }
    prevStatusRef.current = view.status;
  }, [isB2b, view.customer_rating, view.rated_at, view.status]);

  const { showAlert, showToast } = useAppFeedback();
  const setActionError = useCallback(
    (msg: string) => {
      if (msg) showAlert(msg);
    },
    [showAlert]
  );
  const setActionSuccess = useCallback(
    (msg: string) => {
      if (msg) showToast(msg);
    },
    [showToast]
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeStepIndex = getDailyStepIndex(view.status);
  const serviceTitle = isB2b
    ? view.requested_job_title || 'توظيف موظف رسمي (B2B)'
    : view.trade_name ?? view.custom_trade_text ?? 'خدمة عامة';
  const generalLocation = isB2b
    ? view.work_location_text || view.governorate_name || ''
    : view.is_remote_service
      ? 'خدمة عن بُعد'
      : [view.governorate_name, view.district_name ?? view.custom_area_text]
          .filter(Boolean)
          .join(' — ');

  const scheduleDisplay =
    view.preferred_time_mode === 'manual'
      ? [view.preferred_date, view.preferred_time_manual, view.preferred_time_note]
          .filter(Boolean)
          .join(' — ') || view.preferred_time
      : view.preferred_time;

  const hasWalletConfigured = Boolean(
    settings.payment_wallet_name?.trim() && settings.payment_wallet_number?.trim()
  );

  const whatsappNumber = settings.whatsapp_number || UNIFIED_SUPPORT_PHONE;
  const walletInquiryUrl = buildWhatsAppUrl(
    whatsappNumber,
    `السلام عليكم فريق عون، أرغب في الحصول على بيانات المحفظة الرسمية لسداد الطلب رقم ${view.order_code} (${serviceTitle}).`
  );
  const supportOrderUrl = buildWhatsAppUrl(
    whatsappNumber,
    `السلام عليكم فريق عون، أتابع الطلب رقم ${view.order_code}.`
  );
  const cvPdfRequestUrl = buildWhatsAppUrl(
    UNIFIED_SUPPORT_PHONE,
    `السلام عليكم فريق عون، تم تأكيد الدفع للطلب رقم ${view.order_code}${view.employee_summary?.employee_code ? ` (رمز المرشّح: ${view.employee_summary.employee_code})` : ''}، أرجو إرسال ملف السيرة الذاتية (PDF) الأصلي.`
  );

  const workerBadgeMeta =
    !isB2b && view.worker_badge
      ? getWorkerBadgeMetaById(view.worker_badge.id)
      : null;

  const isChatVisibleStage =
    !isB2b &&
    (view.status === 'confirmed' ||
      view.status === 'on_the_way' ||
      view.status === 'arrived' ||
      view.status === 'pending_admin_review' ||
      view.status === 'completed' ||
      view.status === 'cancelled');

  const isChatReadOnly = view.status === 'completed' || view.status === 'cancelled';

  const handleReceiptSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionError('');
    setCompressing(true);
    try {
      const compressed = await compressImageToBase64(file, 1024, 0.78);
      setReceiptDataUrl(compressed);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذّر قراءة صورة السند.');
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitPayment = async () => {
    if (submittingPayment) return;
    setActionError('');
    setActionSuccess('');
    if (!disclaimerAccepted) {
      setActionError('يرجى الموافقة على مربع الإقرار أولاً.');
      return;
    }
    if (!receiptDataUrl) {
      setActionError('يرجى إرفاق صورة سند التحويل قبل الإرسال.');
      return;
    }
    setSubmittingPayment(true);
    try {
      const ok = await dataAdapter.acceptQuoteAndSubmitPayment({
        orderCode: orderRef.order_code,
        trackingToken: orderRef.tracking_token,
        phone: orderRef.phone,
        disclaimerAccepted: true,
        receiptFile: receiptDataUrl,
      });
      if (!ok) {
        setActionError('تعذّر إرسال السند، قد تكون حالة الطلب تغيّرت.');
      } else {
        setReceiptDataUrl(null);
        onPatchView?.(orderRef.order_code, {
          status: 'payment_submitted',
          disclaimer_accepted: true,
          payment_rejection_reason: null,
          payment_rejected_at: null,
        });
        setActionSuccess('تم إرسال سند الدفع بنجاح وهو قيد المراجعة الآن.');
        void onRefresh();
      }
    } catch (err) {
      setActionError(
        toArabicNetworkErrorMessage(err, 'حدث خطأ أثناء رفع السند، يرجى المحاولة مرة أخرى.')
      );
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleReuploadSelect = () => {
    if (!disclaimerAccepted) {
      setDisclaimerAccepted(true);
    }
    window.setTimeout(() => {
      fileInputRef.current?.click();
    }, 50);
  };

  const handleCancelOrder = async () => {
    if (cancelling) return;
    setActionError('');
    setActionSuccess('');
    setCancelling(true);
    try {
      const ok = await dataAdapter.rejectQuoteOrCancelBeforePayment({
        orderCode: orderRef.order_code,
        trackingToken: orderRef.tracking_token,
        phone: orderRef.phone,
        reason: cancelReason,
      });
      if (!ok) {
        setActionError('تعذّر إلغاء الطلب في حالته الحالية.');
      } else {
        setShowCancelForm(false);
        onPatchView?.(orderRef.order_code, { status: 'cancelled' });
        setActionSuccess('تم إلغاء الطلب بناءً على رغبتك.');
        void onRefresh();
      }
    } catch (err) {
      setActionError(toArabicNetworkErrorMessage(err, 'تعذّر تنفيذ الإلغاء.'));
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitRating = async () => {
    if (submittingRating) return;
    setActionError('');
    setActionSuccess('');
    setSubmittingRating(true);
    try {
      const ok = await dataAdapter.submitCustomerCompletionAndRating({
        orderCode: orderRef.order_code,
        trackingToken: orderRef.tracking_token,
        phone: orderRef.phone,
        rating: ratingValue,
        feedback,
      });
      if (!ok) {
        setActionError('تعذّر حفظ التقييم حالياً.');
      } else {
        setShowRatingForm(false);
        onPatchView?.(orderRef.order_code, {
          customer_rating: ratingValue,
          customer_feedback: feedback.trim() || null,
          rated_at: new Date().toISOString(),
        });
        setActionSuccess('شكراً لك، تم تسجيل تقييمك.');
        void onRefresh();
      }
    } catch (err) {
      setActionError(toArabicNetworkErrorMessage(err, 'تعذّر إرسال التقييم.'));
    } finally {
      setSubmittingRating(false);
    }
  };

  const empSummary = view.employee_summary ?? null;
  const empUnlocked = view.employee_unlocked_profile ?? null;
  const hasCvPdf = Boolean(
    view.has_cv_pdf || empUnlocked?.has_cv_pdf || empSummary?.has_cv_pdf
  );
  const b2bUnlocked = Boolean(
    isB2b && view.payment_verified && view.cv_unlocked_after_payment && empUnlocked
  );

  return (
    <article
      className={`card-3d overflow-hidden rounded-3xl border bg-[var(--surface-card)] ${
        isB2b ? 'border-indigo-500/35' : 'border-[var(--border-soft)]'
      }`}
    >
      {/* الرأس */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-soft)] px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              dir="ltr"
              className="rounded-lg bg-[var(--brand-primary-soft)] px-2.5 py-0.5 text-xs font-black tracking-wide text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
            >
              {view.order_code}
            </span>
            {isB2b && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-black text-white">
                <Briefcase className="h-3 w-3" />
                <span>توظيف شركات (B2B)</span>
              </span>
            )}
            {!isB2b && view.is_emergency && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-emergency)] px-2.5 py-0.5 text-[10px] font-black text-white">
                <Zap className="h-3 w-3 fill-white" />
                <span>طوارئ 24 ساعة</span>
              </span>
            )}
            {!isB2b && view.is_remote_service && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-black text-indigo-700 dark:text-indigo-300">
                <Globe className="h-3 w-3" />
                <span>عن بُعد</span>
              </span>
            )}
            {view.status === 'cancelled' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-black text-rose-600 dark:text-rose-400">
                <XCircle className="h-3 w-3" />
                <span>ملغي</span>
              </span>
            )}
          </div>
          <h3 className="mt-1.5 text-sm font-black text-[var(--text-primary)] sm:text-base">
            {serviceTitle}
            {isB2b && view.company_name ? ` — ${view.company_name}` : ''}
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-[var(--text-secondary)]">
            {generalLocation && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                <span>{generalLocation}</span>
              </span>
            )}
            {!isB2b && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                <span>{scheduleDisplay}</span>
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRemoveLocal(view.order_code)}
          title="إخفاء من هذا الجهاز فقط"
          aria-label="إخفاء من هذا الجهاز"
          className="rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* شريط خطوات الحالة الحية (للطلبات اليومية فقط — لا يظهر لطلبات B2B) */}
      {!isB2b && view.status !== 'cancelled' && (
        <div className="no-scrollbar overflow-x-auto border-b border-[var(--border-soft)] bg-[var(--surface-bg)]/60 px-3 py-3 sm:px-5">
          <div className="grid min-w-[360px] grid-cols-8 gap-1">
            {DAILY_STATUS_STEPS.map((step, idx) => {
              const done = idx < activeStepIndex;
              const current = idx === activeStepIndex;
              return (
                <div key={step.key} className="flex flex-col items-center gap-1 text-center">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black transition ${
                      done
                        ? 'bg-emerald-500 text-white'
                        : current
                          ? 'bg-[var(--brand-accent)] text-white ring-4 ring-[var(--brand-accent)]/20'
                          : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : idx + 1}
                  </span>
                  <span
                    className={`text-[9px] font-bold leading-3 ${
                      current
                        ? 'text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
                        : done
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* المحتوى الرئيسي */}
      <div className="space-y-3.5 p-4 sm:p-5">
        {/* ==================== عرض خاص بطلبات الشركات (B2B) ==================== */}
        {isB2b ? (
          <div className="space-y-3">
            {empSummary && (
              <div className="space-y-2.5 rounded-2xl border border-indigo-500/30 bg-indigo-500/6 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-black text-indigo-800 dark:text-indigo-200">
                    <Briefcase className="h-4 w-4" />
                    <span>
                      {b2bUnlocked ? 'بيانات المرشّح الكاملة (تم فتح الملف)' : 'ملخص السيرة الذاتية (منزوع الهوية قبل الدفع)'}
                    </span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {empSummary.employee_code && (
                      <span dir="ltr" className="rounded-lg bg-indigo-600 px-2 py-0.5 text-[10px] font-black text-white">
                        {empSummary.employee_code}
                      </span>
                    )}
                    {hasCvPdf && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                        <FileText className="h-3 w-3" />
                        <span>ملف PDF جاهز</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* قبل أو بعد الفتح: المسمى والمؤهل والمهارات */}
                <div className="grid grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-2">
                  <p><strong>المسمى:</strong> {empSummary.job_title || '—'}</p>
                  <p><strong>التخصص:</strong> {empSummary.specialization || '—'}</p>
                  <p><strong>الخبرة:</strong> {empSummary.experience_years} سنوات</p>
                  <p>
                    <strong>المؤهل:</strong> {empSummary.education_degree || '—'}{' '}
                    {empSummary.education_institution ? `— ${empSummary.education_institution}` : ''}
                  </p>
                  <p>
                    <strong>الدوام:</strong>{' '}
                    {empSummary.work_schedule_type
                      ? WORK_SCHEDULE_LABEL[empSummary.work_schedule_type] ?? empSummary.work_schedule_type
                      : '—'}
                  </p>
                  <p><strong>الجنس:</strong> {empSummary.gender === 'female' ? 'أنثى' : 'ذكر'}</p>
                </div>

                {empSummary.employee_skills.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {empSummary.employee_skills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="rounded-lg border border-indigo-500/25 bg-[var(--surface-card)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-primary)]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                )}

                {/* بعد الفتح: الاسم الكامل ورقم الهاتف والمنطقة */}
                {b2bUnlocked && empUnlocked && (
                  <div className="space-y-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3">
                    <p className="inline-flex items-center gap-1.5 font-black text-emerald-800 dark:text-emerald-200">
                      <ShieldCheck className="h-4 w-4" />
                      <span>تم تأكيد الدفع وفتح بيانات التواصل الرسمية</span>
                    </p>
                    <p className="font-bold text-[var(--text-primary)]">
                      الاسم الكامل: {empUnlocked.full_name}
                    </p>
                    <p className="font-bold text-[var(--text-primary)]">
                      المنطقة العامة: {empUnlocked.general_area || '—'}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={`tel:${empUnlocked.phone}`}
                        dir="ltr"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3 py-2 text-[11px] font-black text-white"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>{empUnlocked.phone}</span>
                      </a>
                      {hasCvPdf && (
                        <a
                          href={cvPdfRequestUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-[11px] font-black text-white hover:bg-emerald-700"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>استلام ملف PDF الأصلي عبر واتساب ({UNIFIED_SUPPORT_PHONE})</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* البيان الرقمي المنقّى أو الكامل */}
                {renderCvStatementBlock(
                  b2bUnlocked ? empUnlocked?.cv_statement ?? empSummary.cv_statement : empSummary.cv_statement
                )}
              </div>
            )}

            {view.status === 'new' && (
              <p className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-xs font-semibold leading-6 text-[var(--text-primary)]">
                تم استلام طلب التوظيف الخاص بكم. يراجع فريق عون المرشحين المناسبين وسيرسل لكم ملخص السيرة الذاتية منزوع الهوية وعرض عمولة الوساطة قريباً.
              </p>
            )}

            {view.status === 'quoted' && (
              <div className="space-y-3">
                {view.payment_rejection_reason && (
                  <div
                    role="alert"
                    className="space-y-2.5 rounded-2xl border border-amber-500/45 bg-amber-500/10 p-3.5 text-amber-950 dark:text-amber-100"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-black sm:text-sm">
                          تم رفض صورة سند الدفع السابق
                        </p>
                        <p className="text-xs font-bold leading-5">
                          السبب: {view.payment_rejection_reason}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleReuploadSelect}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white transition hover:bg-indigo-700"
                    >
                      <Camera className="h-4 w-4" />
                      <span>إعادة رفع صورة السند</span>
                    </button>
                  </div>
                )}

                <div className="rounded-2xl bg-indigo-950 p-4 text-white">
                  <span className="block text-[11px] font-semibold text-indigo-200">
                    عمولة وساطة عون فقط (لا تشمل راتب الموظف)
                  </span>
                  <strong className="mt-1 block text-2xl font-black text-white">
                    {formatYemeniCurrency(view.final_price)}
                  </strong>
                  {view.agreed_salary ? (
                    <p className="mt-1 text-[11px] text-indigo-200">
                      الراتب الشهري المرجعي المتفق عليه: {formatYemeniCurrency(view.agreed_salary)}
                    </p>
                  ) : null}
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-indigo-500/40 bg-indigo-500/8 p-3.5 text-xs font-bold leading-6 text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={disclaimerAccepted}
                    onChange={(e) => setDisclaimerAccepted(e.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 accent-indigo-600"
                  />
                  <span>
                    أقرّ بسياسة عدم استرداد عمولة الوساطة بعد فتح البيان الرقمي الكامل أو تسليم ملف PDF وبيانات التواصل للمرشّح.
                  </span>
                </label>

                {disclaimerAccepted && (
                  <div className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-4">
                    {!hasWalletConfigured ? (
                      <a
                        href={walletInquiryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>طلب بيانات المحفظة الرسمية عبر واتساب</span>
                      </a>
                    ) : (
                      <>
                        <div className="text-xs leading-6">
                          <p className="font-black text-[var(--text-primary)]">
                            بيانات التحويل: {settings.payment_wallet_name}
                          </p>
                          <p dir="ltr" className="text-right font-extrabold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                            {settings.payment_wallet_number}
                          </p>
                          {settings.payment_wallet_holder && (
                            <p className="text-[var(--text-secondary)]">باسم: {settings.payment_wallet_holder}</p>
                          )}
                        </div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                          onChange={handleReceiptSelect}
                          className="hidden"
                        />
                        {receiptDataUrl ? (
                          <div className="relative overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
                            <img src={receiptDataUrl} alt="سند التحويل" className="h-44 w-full object-contain" />
                            <button
                              type="button"
                              onClick={() => setReceiptDataUrl(null)}
                              className="absolute left-2 top-2 rounded-xl bg-black/70 px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              تغيير الصورة
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={compressing}
                            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-indigo-500/60 bg-[var(--surface-card)] px-4 py-3 text-xs font-extrabold text-[var(--text-primary)]"
                          >
                            {compressing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4 text-indigo-600" />}
                            <span>
                              {compressing
                                ? 'جاري ضغط السند...'
                                : view.payment_rejection_reason
                                  ? 'إعادة رفع صورة السند'
                                  : 'رفع صورة سند الدفع'}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleSubmitPayment()}
                          disabled={submittingPayment || !receiptDataUrl}
                          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-black text-white disabled:opacity-50"
                        >
                          {submittingPayment ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                          <span>
                            {submittingPayment
                              ? 'جارٍ الإرسال...'
                              : view.payment_rejection_reason
                                ? 'إعادة إرسال سند الدفع'
                                : 'إرسال سند الدفع'}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {view.status === 'payment_submitted' && (
              <p className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs font-bold leading-6 text-amber-800 dark:text-amber-200">
                تم رفع سند الدفع. يتحقق فريق عون منه الآن لفتح بيانات المرشّح الكاملة وإرسال ملف PDF الأصلي.
              </p>
            )}

            {view.status === 'completed' && (
              <p className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-black text-emerald-700 dark:text-emerald-300">
                تم إتمام طلب التوظيف بنجاح. شكراً لثقتكم بمنصة عون.
              </p>
            )}
          </div>
        ) : (
          /* ==================== عرض الطلب اليومي ==================== */
          <>
            {(view.status === 'new' ||
              view.status === 'awaiting_worker_quote' ||
              view.status === 'worker_quoted') && (
              <div className="space-y-3">
                <p className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-xs font-semibold leading-6 text-[var(--text-primary)] sm:text-sm">
                  تم استلام طلبك. ينسّق فريق عون الآن مع مقدّم الخدمة المناسب لتحديد السعر النهائي الشامل والموعد.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCancelForm((p) => !p)}
                    className="rounded-xl border border-[var(--border-soft)] px-3.5 py-2 text-xs font-bold text-[var(--text-secondary)] transition hover:border-rose-400/50 hover:text-rose-600"
                  >
                    إلغاء الطلب
                  </button>
                  <a
                    href={supportOrderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/12 px-3.5 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-400"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>تواصل واتساب</span>
                  </a>
                </div>
              </div>
            )}

            {view.status === 'quoted' && (
              <div className="space-y-3.5">
                {view.payment_rejection_reason && (
                  <div
                    role="alert"
                    className="space-y-2.5 rounded-2xl border border-amber-500/45 bg-amber-500/10 p-3.5 text-amber-950 dark:text-amber-100"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-black sm:text-sm">
                          تم رفض صورة سند الدفع السابق
                        </p>
                        <p className="text-xs font-bold leading-5">
                          السبب: {view.payment_rejection_reason}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleReuploadSelect}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
                    >
                      <Camera className="h-4 w-4" />
                      <span>إعادة رفع صورة السند</span>
                    </button>
                  </div>
                )}

                <div className="rounded-2xl bg-[var(--brand-secondary)] p-4 text-white">
                  <span className="block text-[11px] font-semibold text-slate-300">
                    السعر النهائي الشامل
                  </span>
                  <strong className="mt-1 block text-2xl font-black text-white">
                    {formatYemeniCurrency(view.final_price)}
                  </strong>
                  {view.loyalty_discount_applied && (view.loyalty_discount_amount ?? 0) > 0 && (
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-2.5 py-1 text-[11px] font-black text-emerald-200">
                      <Gift className="h-3.5 w-3.5" />
                      <span>
                        تم تطبيق إعفاء برنامج الولاء بقيمة {formatYemeniCurrency(view.loyalty_discount_amount)}
                      </span>
                    </p>
                  )}
                  {(view.scheduled_at_note || view.proposed_worker_schedule) && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                      <Clock className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                      <span>الموعد المقترح: {view.scheduled_at_note || view.proposed_worker_schedule}</span>
                    </p>
                  )}
                  {view.worker_first_name && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-200">
                      <span className="inline-flex items-center gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                        <span>
                          مقدّم الخدمة: {view.worker_first_name}
                          {view.worker_general_area ? ` — ${view.worker_general_area}` : ''}
                        </span>
                      </span>
                      {workerBadgeMeta && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-black text-amber-200">
                          <Award className="h-3 w-3" />
                          <span>{workerBadgeMeta.label}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3 py-2 text-[11px] font-bold leading-5 text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    تنويه: إذا تبيّن في الموقع أن حجم العمل أكبر من الوصف المرفق، فقد تترتب رسوم إضافية بالتنسيق مع فريق «عون» فقط.
                  </span>
                </div>

                <p className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2 text-[11px] font-semibold leading-5 text-[var(--text-secondary)]">
                  قبل تحرك مقدّم الخدمة: استرجاع كامل المبلغ. بعد التحرك/الوصول: يُخصم مبلغ مواصلات بسيط.
                </p>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[var(--brand-accent)]/40 bg-[var(--brand-accent-soft)] p-3.5 text-xs font-bold leading-6 text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={disclaimerAccepted}
                    onChange={(e) => setDisclaimerAccepted(e.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[#D6192C]"
                  />
                  <span>
                    أقرّ بأن الإشراف المباشر أثناء العمل مسؤوليتي، وأن ضمان عون يشمل إنجاز الخدمة وأجر مقدّم الخدمة فقط ولا يشمل أي تلف تتجاوز قيمته أجر مقدّم الخدمة.
                  </span>
                </label>

                {disclaimerAccepted && (
                  <div className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-4">
                    <p className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-[11px] font-bold leading-5 text-[var(--text-secondary)]">
                      تنويه: <strong className="text-[var(--text-primary)]">«عون»</strong> هي منصة الخدمة والتنسيق، و<strong className="text-[var(--text-primary)]">«جيب»</strong> إحدى وسائل الدفع فقط.
                    </p>
                    {!hasWalletConfigured ? (
                      <div className="space-y-2.5 text-center">
                        <p className="text-xs font-bold leading-6 text-[var(--text-primary)]">
                          سيتواصل معك فريق عون عبر واتساب لتزويدك ببيانات المحفظة الرسمية قبل رفع صورة السند
                        </p>
                        <a
                          href={walletInquiryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white transition hover:bg-emerald-700"
                        >
                          <MessageCircle className="h-4 w-4" />
                          <span>طلب بيانات المحفظة عبر واتساب</span>
                        </a>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start gap-2.5">
                          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                            <Wallet className="h-4.5 w-4.5" />
                          </span>
                          <div className="text-xs leading-6">
                            <p className="font-black text-[var(--text-primary)]">
                              بيانات التحويل الرسمية: {settings.payment_wallet_name}
                            </p>
                            <p dir="ltr" className="text-right font-extrabold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                              {settings.payment_wallet_number}
                            </p>
                            {settings.payment_wallet_holder && (
                              <p className="text-[var(--text-secondary)]">
                                باسم: {settings.payment_wallet_holder}
                              </p>
                            )}
                            {settings.payment_instructions && (
                              <p className="mt-1 text-[var(--text-secondary)]">
                                {settings.payment_instructions}
                              </p>
                            )}
                          </div>
                        </div>

                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                          onChange={handleReceiptSelect}
                          className="hidden"
                        />

                        {receiptDataUrl ? (
                          <div className="relative overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
                            <img
                              src={receiptDataUrl}
                              alt="معاينة سند الدفع"
                              className="h-44 w-full object-contain"
                            />
                            <button
                              type="button"
                              onClick={() => setReceiptDataUrl(null)}
                              className="absolute left-2 top-2 rounded-xl bg-black/70 px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              تغيير الصورة
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={compressing}
                            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--brand-accent)]/60 bg-[var(--surface-card)] px-4 py-3 text-xs font-extrabold text-[var(--text-primary)] transition hover:bg-[var(--brand-accent-soft)]"
                          >
                            {compressing ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Camera className="h-4 w-4 text-[var(--brand-accent)]" />
                            )}
                            <span>
                              {compressing
                                ? 'جاري ضغط السند...'
                                : view.payment_rejection_reason
                                  ? 'إعادة رفع صورة السند (كاميرا / معرض)'
                                  : 'رفع صورة سند الدفع (كاميرا / معرض)'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleSubmitPayment()}
                          disabled={submittingPayment || !receiptDataUrl}
                          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-4 py-3 text-sm font-black text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
                        >
                          {submittingPayment ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Upload className="h-4 w-4" />
                          )}
                          <span>
                            {submittingPayment
                              ? 'جارٍ الإرسال...'
                              : view.payment_rejection_reason
                                ? 'إعادة إرسال سند الدفع'
                                : 'إرسال سند الدفع وتأكيد الموافقة'}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowCancelForm((p) => !p)}
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-transparent px-4 py-2.5 text-xs font-extrabold text-[var(--text-secondary)] transition hover:border-rose-400/50 hover:text-rose-600"
                >
                  لم يناسبني السعر / إلغاء الطلب
                </button>
              </div>
            )}

            {showCancelForm &&
              (view.status === 'new' ||
                view.status === 'awaiting_worker_quote' ||
                view.status === 'worker_quoted' ||
                view.status === 'quoted') && (
                <div className="space-y-2.5 rounded-2xl border border-rose-500/25 bg-rose-500/5 p-3.5">
                  <label className="block text-xs font-bold text-[var(--text-primary)]">
                    سبب الإلغاء (اختياري)
                  </label>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="مثال: السعر غير مناسب حالياً / تأجل الموعد..."
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCancelOrder()}
                      disabled={cancelling}
                      className="flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-black text-white"
                    >
                      {cancelling ? 'جاري الإلغاء...' : 'تأكيد إلغاء الطلب'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCancelForm(false)}
                      className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold"
                    >
                      تراجع
                    </button>
                  </div>
                </div>
              )}

            {view.status === 'payment_submitted' && (
              <p className="rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] px-4 py-3 text-xs font-bold leading-6 text-[var(--text-primary)] sm:text-sm">
                تم رفع سند الدفع. فريق عون يتحقق منه وسيتواصل معك هاتفياً لتأكيد تحرك مقدّم الخدمة.
              </p>
            )}

            {(view.status === 'confirmed' ||
              view.status === 'on_the_way' ||
              view.status === 'arrived') && (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs leading-6 text-[var(--text-primary)] sm:text-sm">
                <p className="font-black text-emerald-700 dark:text-emerald-400">
                  {view.status === 'arrived'
                    ? 'وصل مقدّم الخدمة إلى الموقع.'
                    : view.status === 'on_the_way'
                      ? 'مقدّم الخدمة في طريقه إليك الآن.'
                      : 'تم التأكيد. مقدّم الخدمة مخصّص لك في الموعد المحدد.'}
                </p>
                {view.worker_first_name && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-bold">
                    <span>
                      مقدّم الخدمة: {view.worker_first_name}
                      {view.worker_general_area ? ` — ${view.worker_general_area}` : ''}
                    </span>
                    {workerBadgeMeta && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-card)] px-2 py-0.5 text-[10px] font-black text-amber-700 dark:text-amber-300">
                        <Award className="h-3 w-3" />
                        <span>{workerBadgeMeta.label}</span>
                      </span>
                    )}
                  </div>
                )}
                {view.scheduled_at_note && (
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    الموعد: {view.scheduled_at_note}
                  </p>
                )}
              </div>
            )}

            {view.status === 'pending_admin_review' && (
              <p className="rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] px-4 py-3 text-xs font-bold leading-6 text-[var(--text-primary)] sm:text-sm">
                أبلغنا مقدّم الخدمة بإنجاز العمل. يرجى تأكيد رضاك وتقييم الخدمة حتى نُتم الإغلاق.
              </p>
            )}

            {/* نموذج التقييم */}
            {(view.status === 'pending_admin_review' || view.status === 'completed') &&
              view.customer_rating === null &&
              !view.rated_at &&
              !showRatingForm &&
              view.status === 'completed' && (
                <button
                  type="button"
                  onClick={() => setShowRatingForm(true)}
                  className="w-full rounded-2xl border border-[var(--brand-accent)]/40 bg-[var(--brand-accent-soft)] px-4 py-2.5 text-xs font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
                >
                  تقييم الخدمة
                </button>
              )}

            {showRatingForm &&
              view.customer_rating === null &&
              !view.rated_at &&
              (view.status === 'pending_admin_review' || view.status === 'completed') && (
                <div className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-4">
                  <p className="text-xs font-black text-[var(--text-primary)]">
                    تقييم الخدمة (1 – 5 نجوم)
                  </p>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRatingValue(star)}
                        aria-label={`${star} نجوم`}
                        className="rounded-lg p-1 transition hover:scale-110"
                      >
                        <Star
                          className={`h-7 w-7 ${
                            star <= ratingValue
                              ? 'fill-[var(--brand-accent)] text-[var(--brand-accent)]'
                              : 'text-[var(--text-secondary)]/40'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="ملاحظة اختيارية عن جودة العمل والتعامل..."
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSubmitRating()}
                    disabled={submittingRating}
                    className="w-full rounded-xl bg-[var(--brand-accent)] px-4 py-2.5 text-xs font-black text-white disabled:opacity-60"
                  >
                    {submittingRating ? 'جاري الإرسال...' : 'إرسال التقييم'}
                  </button>
                </div>
              )}

            {view.status === 'completed' && (
              <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs leading-6">
                <div>
                  <p className="font-black text-emerald-700 dark:text-emerald-400">
                    تم إتمام الطلب وإغلاقه. شكراً لثقتك بمنصة عون.
                  </p>
                  {view.final_price !== null && (
                    <p className="mt-1 font-bold text-[var(--text-primary)]">
                      السعر النهائي الشامل: {formatYemeniCurrency(view.final_price)}
                    </p>
                  )}
                </div>

                {!isB2b && view.preferred_worker_id && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate('/order', {
                        state: {
                          reorderPreferredWorkerId: view.preferred_worker_id,
                          reorderTradeId: view.trade_id ?? null,
                          reorderCustomTradeText: view.custom_trade_text ?? null,
                          reorderTradeName: view.trade_name ?? null,
                          reorderGovernorateId: view.governorate_id ?? null,
                          reorderGovernorateName: view.governorate_name ?? null,
                          reorderDistrictId: view.district_id ?? null,
                          reorderDistrictName: view.district_name ?? null,
                          reorderCustomAreaText: view.custom_area_text ?? null,
                          reorderIsRemoteService: Boolean(view.is_remote_service),
                        },
                      })
                    }
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white shadow-xs transition hover:bg-[var(--brand-primary-hover)] active:scale-[0.985]"
                  >
                    <RotateCcw className="h-4 w-4 shrink-0" />
                    <span>اطلب نفس مقدّم الخدمة</span>
                  </button>
                )}
              </div>
            )}

            {view.customer_rating !== null && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-1">
                  <span className="ml-1 font-bold text-[var(--text-secondary)]">تقييمك:</span>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`h-4 w-4 ${
                        star <= (view.customer_rating ?? 0)
                          ? 'fill-[var(--brand-accent)] text-[var(--brand-accent)]'
                          : 'text-[var(--text-secondary)]/30'
                      }`}
                    />
                  ))}
                </div>
                {view.customer_feedback && (
                  <span className="text-[var(--text-secondary)]">«{view.customer_feedback}»</span>
                )}
              </div>
            )}

            {view.status === 'cancelled' && (
              <div className="space-y-1.5 rounded-2xl border border-rose-500/25 bg-rose-500/8 p-4 text-xs leading-6">
                <p className="font-black text-rose-600 dark:text-rose-400">تم إلغاء هذا الطلب</p>
                {view.cancellation_note && (
                  <p className="text-[var(--text-primary)]">ملاحظة: {view.cancellation_note}</p>
                )}
                {view.cancellation_fee !== null && (
                  <p className="font-bold text-[var(--text-primary)]">
                    رسوم المواصلات/الخصم: {formatYemeniCurrency(view.cancellation_fee)}
                  </p>
                )}
                {view.refund_amount !== null && (
                  <p className="font-bold text-emerald-700 dark:text-emerald-400">
                    المبلغ المسترجع: {formatYemeniCurrency(view.refund_amount)}
                  </p>
                )}
              </div>
            )}

            {/* زر ونافذة الدردشة النصية المفلترة (محمّلة كسولاً) */}
            {isChatVisibleStage && (
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setChatOpen((prev) => !prev)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] px-4 py-2.5 text-xs font-black text-[var(--brand-primary)] transition hover:bg-[var(--brand-primary)] hover:text-white dark:text-[var(--brand-accent)]"
                >
                  <MessageSquare className="h-4 w-4" />
                  <span>
                    {chatOpen
                      ? 'إخفاء المحادثة النصية'
                      : isChatReadOnly
                        ? 'عرض سجل المحادثة (للقراءة فقط)'
                        : 'المحادثة النصية مع مقدّم الخدمة'}
                  </span>
                  {(view.unread_messages_count ?? 0) > 0 && !chatOpen && (
                    <span className="rounded-full bg-[var(--brand-emergency)] px-2 py-0.5 text-[10px] font-black text-white">
                      {view.unread_messages_count}
                    </span>
                  )}
                </button>

                {chatOpen && (
                  <Suspense
                    fallback={
                      <div className="flex items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-6 text-xs font-bold text-[var(--text-secondary)]">
                        <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                        <span>جاري تحميل المحادثة...</span>
                      </div>
                    }
                  >
                    <OrderChatPanel
                      role="customer"
                      orderCode={orderRef.order_code}
                      trackingToken={orderRef.tracking_token}
                      phone={orderRef.phone}
                      readOnly={isChatReadOnly}
                      readOnlyMessage="أُغلقت هذه المحادثة بعد انتهاء/إلغاء الطلب (للقراءة فقط)."
                      title={
                        view.worker_first_name
                          ? `دردشة الطلب — ${view.worker_first_name}`
                          : 'دردشة الطلب'
                      }
                      onMessagesRead={() => {
                        if ((view.unread_messages_count ?? 0) > 0) {
                          onPatchView?.(orderRef.order_code, { unread_messages_count: 0 });
                        }
                      }}
                    />
                  </Suspense>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </article>
  );
}
