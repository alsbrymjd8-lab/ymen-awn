import { useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Zap,
  Loader2,
  MapPin,
  MessageCircle,
  Star,
  Trash2,
  Upload,
  UserCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { dataAdapter } from '../services/dataService';
import type {
  AppSettings,
  CustomerOrderTrackingView,
  OrderStatusV2,
} from '../types';
import type { SavedCustomerOrderRef } from '../utils/customerOrdersStorage';
import { compressImageToBase64 } from '../utils/image';
import { buildWhatsAppUrl } from '../utils/phone';

const STATUS_STEPS: Array<{ key: Exclude<OrderStatusV2, 'cancelled'>; label: string }> = [
  { key: 'new', label: 'تم الاستلام' },
  { key: 'quoted', label: 'تم التسعير' },
  { key: 'payment_submitted', label: 'مراجعة الدفع' },
  { key: 'confirmed', label: 'مؤكد' },
  { key: 'pending_admin_review', label: 'إغلاق عون' },
  { key: 'completed', label: 'مكتمل' },
];

function getStepIndex(status: OrderStatusV2): number {
  if (status === 'cancelled') return -1;
  return STATUS_STEPS.findIndex((s) => s.key === status);
}

function formatYemeniCurrency(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) return '—';
  return `${Math.round(amount).toLocaleString('en-US')} ريال يمني`;
}

interface CustomerOrderCardProps {
  orderRef: SavedCustomerOrderRef;
  view: CustomerOrderTrackingView;
  settings: AppSettings;
  onRefresh: () => Promise<void>;
  onRemoveLocal: (orderCode: string) => void;
}

export function CustomerOrderCard({
  orderRef,
  view,
  settings,
  onRefresh,
  onRemoveLocal,
}: CustomerOrderCardProps) {
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(view.disclaimer_accepted);
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [showRatingForm, setShowRatingForm] = useState(
    view.status === 'pending_admin_review' && view.customer_rating === null
  );
  const [ratingValue, setRatingValue] = useState<number>(view.customer_rating ?? 5);
  const [feedback, setFeedback] = useState(view.customer_feedback ?? '');
  const [submittingRating, setSubmittingRating] = useState(false);

  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeStepIndex = getStepIndex(view.status);
  const serviceTitle = view.trade_name ?? view.custom_trade_text ?? 'خدمة عامة';
  const generalLocation = [view.governorate_name, view.district_name ?? view.custom_area_text]
    .filter(Boolean)
    .join(' — ');

  const hasWalletConfigured = Boolean(
    settings.payment_wallet_name?.trim() && settings.payment_wallet_number?.trim()
  );

  const whatsappNumber = settings.whatsapp_number || '774347612';
  const walletInquiryUrl = buildWhatsAppUrl(
    whatsappNumber,
    `السلام عليكم فريق عون، أرغب في الحصول على بيانات المحفظة الرسمية لسداد الطلب رقم ${view.order_code} (${serviceTitle}).`
  );
  const supportOrderUrl = buildWhatsAppUrl(
    whatsappNumber,
    `السلام عليكم فريق عون، أتابع الطلب رقم ${view.order_code}.`
  );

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
        setActionSuccess('تم إرسال سند الدفع بنجاح وهو قيد المراجعة الآن.');
        await onRefresh();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'حدث خطأ أثناء رفع السند.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleCancelOrder = async () => {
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
        setActionSuccess('تم إلغاء الطلب بناءً على رغبتك.');
        await onRefresh();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذّر تنفيذ الإلغاء.');
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitRating = async () => {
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
        setActionSuccess('شكراً لك، تم تسجيل تقييمك.');
        await onRefresh();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذّر إرسال التقييم.');
    } finally {
      setSubmittingRating(false);
    }
  };

  return (
    <article className="card-3d overflow-hidden rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
      {/* الرأس: رقم الطلب + الخدمة + شارة الطوارئ */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-soft)] px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              dir="ltr"
              className="rounded-lg bg-[var(--brand-primary-soft)] px-2.5 py-0.5 text-xs font-black tracking-wide text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
            >
              {view.order_code}
            </span>
            {view.is_emergency && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-emergency)] px-2.5 py-0.5 text-[10px] font-black text-white">
                <Zap className="h-3 w-3 fill-white" />
                <span>طوارئ 24 ساعة</span>
              </span>
            )}
            {view.status === 'cancelled' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-black text-rose-600 dark:text-rose-400">
                <XCircle className="h-3 w-3" />
                <span>ملغي</span>
              </span>
            )}
            {(view.preferred_worker_gender === 'male' ||
              view.preferred_worker_gender === 'female') && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--text-primary)]">
                <UserCheck className="h-3 w-3 text-[var(--brand-primary)]" />
                <span>
                  {view.preferred_worker_gender === 'female'
                    ? 'التفضيل: مقدّمة خدمة (أنثى)'
                    : 'التفضيل: مقدّم خدمة (ذكر)'}
                </span>
              </span>
            )}
          </div>
          <h3 className="mt-1.5 text-sm font-black text-[var(--text-primary)] sm:text-base">
            {serviceTitle}
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-[var(--text-secondary)]">
            {generalLocation && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                <span>{generalLocation}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              <span>{view.preferred_time}</span>
            </span>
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

      {/* شريط خطوات الحالة البصري */}
      {view.status !== 'cancelled' && (
        <div className="border-b border-[var(--border-soft)] bg-[var(--surface-bg)]/60 px-3 py-3 sm:px-5">
          <div className="grid grid-cols-6 gap-1">
            {STATUS_STEPS.map((step, idx) => {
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
                    className={`text-[9px] font-bold leading-3 sm:text-[10px] ${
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

      {/* محتوى الحالة */}
      <div className="space-y-3.5 p-4 sm:p-5">
        {actionError && (
          <div className="rounded-2xl border border-[var(--brand-emergency)]/30 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--brand-emergency)]">
            {actionError}
          </div>
        )}
        {actionSuccess && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {/* الحالة: new */}
        {view.status === 'new' && (
          <div className="space-y-3">
            <p className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-xs font-semibold leading-6 text-[var(--text-primary)] sm:text-sm">
              تم استلام طلبك. يتواصل فريق عون الآن مع مقدّمي الخدمة المناسبين لتحديد السعر والموعد.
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

        {/* الحالة: quoted */}
        {view.status === 'quoted' && (
          <div className="space-y-3.5">
            {/* السعر النهائي الشامل فقط */}
            <div className="rounded-2xl bg-[var(--brand-secondary)] p-4 text-white">
              <span className="block text-[11px] font-semibold text-slate-300">
                السعر النهائي الشامل
              </span>
              <strong className="mt-1 block text-2xl font-black text-white">
                {formatYemeniCurrency(view.final_price)}
              </strong>
              {view.scheduled_at_note && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                  <span>الموعد المقترح: {view.scheduled_at_note}</span>
                </p>
              )}
              {view.worker_first_name && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <UserCheck className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                  <span>
                    الفني المخصّص: {view.worker_first_name}
                    {view.worker_general_area ? ` — ${view.worker_general_area}` : ''}
                  </span>
                </p>
              )}
            </div>

            {/* سياسة الإلغاء */}
            <p className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2 text-[11px] font-semibold leading-5 text-[var(--text-secondary)]">
              قبل تحرك مقدّم الخدمة: استرجاع كامل المبلغ. بعد التحرك/الوصول: يُخصم مبلغ مواصلات بسيط.
            </p>

            {/* مربع الإقرار الإجباري بالنص الدقيق */}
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

            {/* بعد الموافقة على الإقرار: بيانات المحفظة ورفع السند */}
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
                      accept="image/*"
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
                      <span>إرسال سند الدفع وتأكيد الموافقة</span>
                    </button>
                  </>
                )}
              </div>
            )}

            {/* زر ثانوي واضح لإلغاء الطلب / عدم مناسبة السعر */}
            <button
              type="button"
              onClick={() => setShowCancelForm((p) => !p)}
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-transparent px-4 py-2.5 text-xs font-extrabold text-[var(--text-secondary)] transition hover:border-rose-400/50 hover:text-rose-600"
            >
              لم يناسبني السعر / إلغاء الطلب
            </button>
          </div>
        )}

        {/* نموذج الإلغاء قبل الدفع (مشترك بين new و quoted) */}
        {showCancelForm && (view.status === 'new' || view.status === 'quoted') && (
          <div className="space-y-2.5 rounded-2xl border border-rose-500/25 bg-rose-500/5 p-3.5">
            <label className="block text-xs font-bold text-[var(--text-primary)]">
              سبب الإلغاء (اختياري)
            </label>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="مثال: السعر غير مناسب حالياً / تأجل الموعد..."
              className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleCancelOrder()}
                disabled={cancelling}
                className="flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-black text-white transition hover:bg-rose-700 disabled:opacity-60"
              >
                {cancelling ? 'جاري الإلغاء...' : 'تأكيد إلغاء الطلب'}
              </button>
              <button
                type="button"
                onClick={() => setShowCancelForm(false)}
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold text-[var(--text-secondary)]"
              >
                تراجع
              </button>
            </div>
          </div>
        )}

        {/* الحالة: payment_submitted */}
        {view.status === 'payment_submitted' && (
          <p className="rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] px-4 py-3 text-xs font-bold leading-6 text-[var(--text-primary)] sm:text-sm">
            تم رفع سند الدفع. فريق عون يتحقق منه وسيتواصل معك هاتفياً لتأكيد تحرك مقدّم الخدمة.
          </p>
        )}

        {/* الحالة: confirmed */}
        {view.status === 'confirmed' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs leading-6 text-[var(--text-primary)] sm:text-sm">
              <p className="font-black text-emerald-700 dark:text-emerald-400">
                تم التأكيد. مقدّم الخدمة مخصّص لك في الموعد المحدد
              </p>
              {view.worker_first_name && (
                <p className="mt-1 font-bold">
                  الفني: {view.worker_first_name}
                  {view.worker_general_area ? ` — ${view.worker_general_area}` : ''}
                </p>
              )}
              {view.scheduled_at_note && (
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  الموعد: {view.scheduled_at_note}
                </p>
              )}
            </div>
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              سيظهر خيار تأكيد الإنجاز وتقييم الخدمة فور إبلاغ مقدّم الخدمة بانتهاء العمل.
            </p>
          </div>
        )}

        {/* الحالة: pending_admin_review */}
        {view.status === 'pending_admin_review' && (
          <p className="rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] px-4 py-3 text-xs font-bold leading-6 text-[var(--text-primary)] sm:text-sm">
            أبلغنا مقدّم الخدمة بإنجاز العمل. يرجى تأكيد رضاك وتقييم الخدمة حتى نُتم الإغلاق.
          </p>
        )}

        {/* نموذج التقييم (pending_admin_review / completed فقط — مرة واحدة) */}
        {(view.status === 'pending_admin_review' || view.status === 'completed') &&
          view.customer_rating === null &&
          !view.rated_at &&
          !showRatingForm &&
          view.status === 'completed' && (
            <button
              type="button"
              onClick={() => setShowRatingForm(true)}
              className="w-full rounded-2xl border border-[var(--brand-accent)]/40 bg-[var(--brand-accent-soft)] px-4 py-2.5 text-xs font-black text-[var(--brand-primary)] transition hover:opacity-90 dark:text-[var(--brand-accent)]"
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
                className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
              />
              <button
                type="button"
                onClick={() => void handleSubmitRating()}
                disabled={submittingRating}
                className="w-full rounded-xl bg-[var(--brand-accent)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
              >
                {submittingRating ? 'جاري الإرسال...' : 'إرسال التقييم'}
              </button>
            </div>
          )}

        {/* الحالة: completed */}
        {view.status === 'completed' && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs leading-6">
            <p className="font-black text-emerald-700 dark:text-emerald-400">
              تم إتمام الطلب وإغلاقه. شكراً لثقتك بمنصة عون.
            </p>
            {view.final_price !== null && (
              <p className="mt-1 font-bold text-[var(--text-primary)]">
                السعر النهائي الشامل: {formatYemeniCurrency(view.final_price)}
              </p>
            )}
          </div>
        )}

        {/* عرض التقييم المحفوظ إن وجد */}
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

        {/* الحالة: cancelled */}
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
      </div>
    </article>
  );
}
