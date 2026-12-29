import { useMemo, useState } from 'react';
import { Loader2, MessageSquarePlus, PhoneCall, X, Zap } from 'lucide-react';
import { dataAdapter } from '../../services/dataService';
import type {
  CreatedOrderReceipt,
  District,
  Governorate,
  OrderSource,
  Trade,
} from '../../types';
import { canonicalYemeniPhone, isValidCanonicalYemeniPhone } from '../../utils/authIdentity';
import { toArabicNetworkErrorMessage } from '../../utils/networkError';
import { useAppFeedback } from '../../context/app-feedback-context';

const CUSTOM_TRADE_VALUE = '__custom__';
const PREFERRED_TIMES = [
  'فوري (خلال 1–2 ساعة)',
  'اليوم',
  'غداً صباحاً',
  'غداً مساءً',
  'خلال هذا الأسبوع',
];

interface AdminPhoneOrderModalProps {
  isOpen: boolean;
  trades: Trade[];
  governorates: Governorate[];
  districts: District[];
  onClose: () => void;
  onCreated: (receipt: CreatedOrderReceipt) => Promise<void> | void;
}

export function AdminPhoneOrderModal({
  isOpen,
  trades,
  governorates,
  districts,
  onClose,
  onCreated,
}: AdminPhoneOrderModalProps) {
  const { showAlert, showToast } = useAppFeedback();
  const activeTrades = useMemo(
    () => trades.filter((t) => t.is_active !== false),
    [trades]
  );
  const activeGovernorates = useMemo(
    () => governorates.filter((g) => g.is_active !== false),
    [governorates]
  );
  const defaultGovId =
    activeGovernorates.find((g) => g.name.includes('أمانة العاصمة'))?.id ??
    activeGovernorates[0]?.id ??
    '';

  const [isEmergency, setIsEmergency] = useState(false);
  const [orderSource, setOrderSource] = useState<OrderSource>('phone');
  const [tradeId, setTradeId] = useState<string>(activeTrades[0]?.id ?? CUSTOM_TRADE_VALUE);
  const [customTradeText, setCustomTradeText] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [governorateId, setGovernorateId] = useState(defaultGovId);
  const [districtId, setDistrictId] = useState('');
  const [useManualArea, setUseManualArea] = useState(false);
  const [customAreaText, setCustomAreaText] = useState('');
  const [addressNotes, setAddressNotes] = useState('');
  const [preferredTime, setPreferredTime] = useState('اليوم');
  const [details, setDetails] = useState('');
  const [budgetEstimate, setBudgetEstimate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const effectiveGovId = governorateId || defaultGovId;
  const filteredDistricts = useMemo(
    () =>
      districts.filter(
        (d) => d.is_active !== false && d.governorate_id === effectiveGovId
      ),
    [districts, effectiveGovId]
  );

  if (!isOpen) return null;

  const selectedTrade = activeTrades.find((t) => t.id === tradeId) ?? null;
  const isRemote = Boolean(selectedTrade?.is_remote_allowed);

  const resetFields = () => {
    setIsEmergency(false);
    setOrderSource('phone');
    setTradeId(activeTrades[0]?.id ?? CUSTOM_TRADE_VALUE);
    setCustomTradeText('');
    setCustomerName('');
    setCustomerPhone('');
    setGovernorateId(defaultGovId);
    setDistrictId('');
    setUseManualArea(false);
    setCustomAreaText('');
    setAddressNotes('');
    setPreferredTime('اليوم');
    setDetails('');
    setBudgetEstimate('');
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const isCustom = tradeId === CUSTOM_TRADE_VALUE;
    if (!tradeId) {
      setErrorMsg('يرجى اختيار الخدمة المطلوبة.');
      return;
    }
    if (isCustom && customTradeText.trim().length < 2) {
      setErrorMsg('يرجى كتابة اسم الخدمة المطلوبة.');
      return;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('يرجى إدخال اسم العميل.');
      return;
    }
    if (!isValidCanonicalYemeniPhone(customerPhone)) {
      setErrorMsg('يرجى إدخال رقم جوال يمني صحيح (9 أرقام تبدأ بـ 77/78/73/71/70).');
      return;
    }
    if (!effectiveGovId) {
      setErrorMsg('يرجى اختيار المحافظة.');
      return;
    }
    if (!isRemote && useManualArea && customAreaText.trim().length < 2) {
      setErrorMsg('يرجى كتابة اسم الحي أو المنطقة.');
      return;
    }
    if (!isRemote && !useManualArea && !districtId) {
      setErrorMsg('يرجى اختيار المديرية أو تفعيل الإدخال اليدوي للمنطقة.');
      return;
    }
    if (details.trim().length < 4) {
      setErrorMsg('يرجى كتابة تفاصيل مختصرة للطلب.');
      return;
    }

    const parsedBudget = budgetEstimate.trim() ? Number(budgetEstimate) : null;
    setSubmitting(true);
    try {
      const receipt = await dataAdapter.createOrder({
        order_type: 'daily',
        order_source: orderSource,
        customer_name: customerName.trim(),
        customer_phone: canonicalYemeniPhone(customerPhone),
        governorate_id: effectiveGovId,
        district_id: isRemote || useManualArea ? null : districtId || null,
        custom_area_text: isRemote ? 'عن بُعد' : useManualArea ? customAreaText.trim() : null,
        customer_address_notes: addressNotes.trim(),
        trade_id: isCustom ? null : tradeId,
        custom_trade_text: isCustom ? customTradeText.trim() : null,
        details: details.trim(),
        preferred_time: preferredTime,
        preferred_time_mode: 'preset',
        is_emergency: isEmergency,
        customer_budget_estimate:
          parsedBudget !== null && Number.isFinite(parsedBudget) && parsedBudget >= 0
            ? parsedBudget
            : null,
        terms_accepted: true,
        privacy_accepted: true,
      });

      showToast(`تم إنشاء الطلب (${receipt.order_code}) بنجاح.`);
      resetFields();
      await onCreated(receipt);
      onClose();
    } catch (err) {
      const msg = toArabicNetworkErrorMessage(err, 'تعذّر إنشاء الطلب الهاتفي حالياً.');
      setErrorMsg(msg);
      showAlert(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-phone-order-title"
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-up max-h-[92vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-t-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 text-right shadow-[var(--shadow-float)] sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <MessageSquarePlus className="h-4.5 w-4.5" />
            </span>
            <div>
              <h3
                id="admin-phone-order-title"
                className="text-base font-black text-[var(--text-primary)]"
              >
                إضافة طلب هاتفي / واتساب سريع
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                يدخل مباشرة إلى قائمة الطلبات لمتابعة الترشيح والتسعيرة والعمولة كالمعتاد.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-xl p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--brand-emergency)]"
          >
            {errorMsg}
          </div>
        )}

        {/* نوع الطلب + المصدر */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              نوع الطلب
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsEmergency(false);
                  if (preferredTime.startsWith('فوري')) setPreferredTime('اليوم');
                }}
                className={`rounded-xl border px-3 py-2 text-xs font-black transition ${
                  !isEmergency
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                    : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-primary)]'
                }`}
              >
                يومي عادي
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEmergency(true);
                  setPreferredTime('فوري (خلال 1–2 ساعة)');
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-black transition ${
                  isEmergency
                    ? 'border-[var(--brand-emergency)] bg-[var(--brand-emergency)] text-white'
                    : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--brand-emergency)]'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>طوارئ</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              مصدر الطلب
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { value: 'phone', label: 'هاتف' },
                  { value: 'whatsapp', label: 'واتساب' },
                  { value: 'admin', label: 'إدارة' },
                ] as const
              ).map((src) => (
                <button
                  key={src.value}
                  type="button"
                  onClick={() => setOrderSource(src.value)}
                  className={`rounded-xl border px-2 py-2 text-xs font-black transition ${
                    orderSource === src.value
                      ? 'border-[var(--brand-secondary)] bg-[var(--brand-secondary)] text-white'
                      : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-primary)]'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* الخدمة المطلوبة */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-[var(--text-secondary)]">
            الخدمة المطلوبة
          </label>
          <select
            value={tradeId}
            onChange={(e) => setTradeId(e.target.value)}
            className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
          >
            {activeTrades.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
            <option value={CUSTOM_TRADE_VALUE}>خدمة أخرى (كتابة يدوية)</option>
          </select>
          {tradeId === CUSTOM_TRADE_VALUE && (
            <input
              type="text"
              value={customTradeText}
              onChange={(e) => setCustomTradeText(e.target.value)}
              placeholder="اكتب اسم الخدمة المطلوبة..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs font-bold outline-none"
            />
          )}
        </div>

        {/* اسم العميل ورقم الجوال */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              اسم العميل
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="الاسم الثلاثي أو الكنية"
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              رقم الجوال اليمني
            </label>
            <input
              type="tel"
              dir="ltr"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="77XXXXXXX"
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-black outline-none focus:border-[var(--brand-accent)]"
              required
            />
          </div>
        </div>

        {/* الموقع */}
        {!isRemote && (
          <div className="space-y-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  المحافظة
                </label>
                <select
                  value={effectiveGovId}
                  onChange={(e) => {
                    setGovernorateId(e.target.value);
                    setDistrictId('');
                  }}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold outline-none"
                >
                  {activeGovernorates.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-[var(--text-secondary)]">
                    {useManualArea ? 'الحي / المنطقة' : 'المديرية'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setUseManualArea((p) => !p)}
                    className="text-[10px] font-black text-[var(--brand-primary)] underline dark:text-[var(--brand-accent)]"
                  >
                    {useManualArea ? 'اختيار من القائمة' : 'إدخال يدوي'}
                  </button>
                </div>
                {useManualArea ? (
                  <input
                    type="text"
                    value={customAreaText}
                    onChange={(e) => setCustomAreaText(e.target.value)}
                    placeholder="اكتب الحي أو المنطقة..."
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                  />
                ) : (
                  <select
                    value={districtId}
                    onChange={(e) => setDistrictId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold outline-none"
                  >
                    <option value="">اختر المديرية...</option>
                    {filteredDistricts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <input
              type="text"
              value={addressNotes}
              onChange={(e) => setAddressNotes(e.target.value)}
              placeholder="العنوان والعلامات التفصيلية (اختياري)"
              className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
            />
          </div>
        )}

        {/* الموعد والميزانية */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              الموعد المفضّل
            </label>
            <select
              value={preferredTime}
              onChange={(e) => setPreferredTime(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs font-bold outline-none"
            >
              {PREFERRED_TIMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              الميزانية المقترحة (ر.ي — اختياري)
            </label>
            <input
              type="number"
              min={0}
              dir="ltr"
              value={budgetEstimate}
              onChange={(e) => setBudgetEstimate(e.target.value)}
              placeholder="10000"
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
            تفاصيل الطلب
          </label>
          <textarea
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="ملخص ما طلبه العميل عبر الهاتف أو الواتساب..."
            className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs leading-5 outline-none focus:border-[var(--brand-accent)]"
            required
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-2xl border border-[var(--border-soft)] px-4 py-2.5 text-xs font-extrabold text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)]"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[var(--brand-primary)] px-5 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-55"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <PhoneCall className="h-4 w-4" />
            )}
            <span>{submitting ? 'جارٍ الإرسال...' : 'حفظ وإضافة الطلب'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
