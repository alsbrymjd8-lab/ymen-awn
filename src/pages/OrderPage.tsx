import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Clock,
  Zap,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Trash2,
  User,
  Wrench,
} from 'lucide-react';
import { TradeAccordionPicker } from '../components/TradeAccordionPicker';
import { dataAdapter } from '../services/dataService';
import type {
  District,
  Governorate,
  PreferredWorkerGender,
  Trade,
  TradeCategory,
} from '../types';
import { canonicalYemeniPhone, isValidCanonicalYemeniPhone } from '../utils/authIdentity';
import { saveCustomerOrderRef } from '../utils/customerOrdersStorage';
import { compressImageToBase64 } from '../utils/image';
import { buildWhatsAppUrl } from '../utils/phone';

const CUSTOM_TRADE_VALUE = '__custom__';

const NORMAL_PREFERRED_TIMES = [
  'اليوم',
  'غداً صباحاً',
  'غداً مساءً',
  'خلال هذا الأسبوع',
];

function isOutsideRegularHours(): boolean {
  const hour = new Date().getHours();
  return hour < 5 || hour >= 22;
}

function getHelperKind(tradeName: string): 'tank' | 'cleaning' | 'debris' | 'general_worker' | null {
  if (!tradeName) return null;
  if (tradeName.includes('خزانات مياه')) return 'tank';
  if (tradeName.includes('نوافذ') || tradeName.includes('شقق') || tradeName.includes('أحواش')) {
    return 'cleaning';
  }
  if (tradeName.includes('مخلفات')) return 'debris';
  if (tradeName.includes('عامل حر')) return 'general_worker';
  return null;
}

export function OrderPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTradeParam = searchParams.get('trade') ?? '';
  const initialEmergency =
    searchParams.get('emergency') === 'true' || searchParams.get('emergency') === '1';
  const initialCustom =
    searchParams.get('custom') === 'true' || searchParams.get('custom') === '1';
  const initialCustomLabel = searchParams.get('label') ?? '';

  // Catalogs & Settings
  const [categories, setCategories] = useState<TradeCategory[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [governorates, setGovernorates] = useState<Governorate[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [supportPhone, setSupportPhone] = useState('774347612');
  const [emergencyNote, setEmergencyNote] = useState('');
  const [loadingCatalogs, setLoadingCatalogs] = useState(true);

  // Form state
  const [selectedTradeId, setSelectedTradeId] = useState<string>(
    initialCustom ? CUSTOM_TRADE_VALUE : initialTradeParam
  );
  const [customTradeText, setCustomTradeText] = useState(initialCustom ? initialCustomLabel : '');
  const [preferredWorkerGender, setPreferredWorkerGender] =
    useState<PreferredWorkerGender>('any');
  const [isEmergency, setIsEmergency] = useState(initialEmergency);
  const [details, setDetails] = useState('');
  const [extraAnswers, setExtraAnswers] = useState<Record<string, string>>({});

  // Photo
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Location & time
  const [governorateId, setGovernorateId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [useManualArea, setUseManualArea] = useState(false);
  const [customAreaText, setCustomAreaText] = useState('');
  const [addressNotes, setAddressNotes] = useState('');
  const [preferredTime, setPreferredTime] = useState(
    initialEmergency ? 'فوري (خلال 1–2 ساعة)' : 'اليوم'
  );

  // Contact (no account / no password / no OTP)
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Status
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const outsideHours = isOutsideRegularHours();

  useEffect(() => {
    let active = true;
    Promise.all([
      dataAdapter.getTradeCategories(),
      dataAdapter.getTrades(),
      dataAdapter.getGovernorates(),
      dataAdapter.getDistricts(),
      dataAdapter.getSettings(),
    ])
      .then(([cats, tradeList, govs, dists, settings]) => {
        if (!active) return;
        setCategories(cats);
        setTrades(tradeList);
        setGovernorates(govs);
        setDistricts(dists);
        setSupportPhone(settings.whatsapp_number || '774347612');
        setEmergencyNote(settings.emergency_note || '');

        const defaultGov =
          govs.find((g) => g.name.includes('أمانة العاصمة')) ?? govs[0];
        if (defaultGov) {
          setGovernorateId(defaultGov.id);
        }

        if (initialTradeParam && !initialCustom) {
          const exists = tradeList.some((t) => t.id === initialTradeParam);
          if (exists) {
            setSelectedTradeId(initialTradeParam);
          }
        }
      })
      .catch(() => {
        if (active) setErrorMsg('تعذّر تحميل قائمة الخدمات والمناطق، يرجى إعادة المحاولة.');
      })
      .finally(() => {
        if (active) setLoadingCatalogs(false);
      });

    return () => {
      active = false;
    };
  }, [initialTradeParam, initialCustom]);

  const filteredDistricts = useMemo(
    () => districts.filter((d) => d.governorate_id === governorateId),
    [districts, governorateId]
  );

  const selectedTrade = useMemo(
    () => trades.find((t) => t.id === selectedTradeId) ?? null,
    [trades, selectedTradeId]
  );

  const helperKind = selectedTrade ? getHelperKind(selectedTrade.name) : null;

  const handleToggleEmergency = (next: boolean) => {
    setIsEmergency(next);
    setPreferredTime(next ? 'فوري (خلال 1–2 ساعة)' : 'اليوم');
  };

  const handleTradeChange = (value: string) => {
    setSelectedTradeId(value);
    setExtraAnswers({});
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setCompressingPhoto(true);
    try {
      const compressed = await compressImageToBase64(file, 1024, 0.76);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر معالجة الصورة.');
    } finally {
      setCompressingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const isCustom = selectedTradeId === CUSTOM_TRADE_VALUE;
    if (!selectedTradeId) {
      setErrorMsg('يرجى اختيار نوع الخدمة المطلوبة.');
      return;
    }
    if (isCustom && customTradeText.trim().length < 3) {
      setErrorMsg('يرجى كتابة وصف مختصر للخدمة المطلوبة في الحقل المخصص.');
      return;
    }
    if (details.trim().length < 5) {
      setErrorMsg('يرجى كتابة تفاصيل أوضح عن الطلب (5 أحرف على الأقل).');
      return;
    }
    if (!governorateId) {
      setErrorMsg('يرجى اختيار المحافظة.');
      return;
    }
    if (useManualArea && customAreaText.trim().length < 2) {
      setErrorMsg('يرجى كتابة اسم الحي أو المنطقة يدوياً.');
      return;
    }
    if (!useManualArea && !districtId) {
      setErrorMsg('يرجى اختيار المديرية أو تفعيل الإدخال اليدوي للمنطقة.');
      return;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('يرجى إدخال اسمك الكامل أو اسم التواصل.');
      return;
    }
    if (!isValidCanonicalYemeniPhone(customerPhone)) {
      setErrorMsg('يرجى إدخال رقم جوال يمني صحيح (9 أرقام تبدأ بـ 77/78/73/71/70).');
      return;
    }

    const cleanedExtras = Object.entries(extraAnswers).reduce<Record<string, unknown>>(
      (acc, [key, val]) => {
        if (val.trim()) acc[key] = val.trim();
        return acc;
      },
      {}
    );

    setSubmitting(true);
    try {
      const normalizedPhone = canonicalYemeniPhone(customerPhone);
      const receipt = await dataAdapter.createOrder({
        customer_name: customerName.trim(),
        customer_phone: normalizedPhone,
        governorate_id: governorateId,
        district_id: useManualArea ? null : districtId || null,
        custom_area_text: useManualArea ? customAreaText.trim() : null,
        customer_address_notes: addressNotes.trim(),
        trade_id: isCustom ? null : selectedTradeId,
        custom_trade_text: isCustom ? customTradeText.trim() : null,
        details: details.trim(),
        trade_extra_answers: Object.keys(cleanedExtras).length ? cleanedExtras : null,
        preferred_time: preferredTime,
        preferred_worker_gender: preferredWorkerGender,
        is_emergency: isEmergency,
        order_photo_file: photoDataUrl,
      });

      saveCustomerOrderRef({
        order_code: receipt.order_code,
        tracking_token: receipt.tracking_token,
        phone: normalizedPhone,
        created_at: receipt.created_at,
      });

      navigate('/my-orders', {
        replace: true,
        state: {
          newlyCreatedOrderCode: receipt.order_code,
          newlyCreatedTrackingToken: receipt.tracking_token,
          newlyCreatedPhone: normalizedPhone,
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'حدث خطأ أثناء إرسال الطلب، يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const backupWhatsAppUrl = buildWhatsAppUrl(
    supportPhone,
    `السلام عليكم فريق عون، أحتاج مساعدة في طلب خدمة${
      selectedTrade ? `: ${selectedTrade.name}` : customTradeText ? `: ${customTradeText}` : ''
    }${isEmergency ? ' (طوارئ)' : ''}.`
  );

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl overflow-x-clip px-3.5 pb-28 pt-4 sm:px-6 sm:pt-6 md:pb-12">
      <div className="mb-5">
        <h1 className="text-xl font-black text-[var(--text-primary)] sm:text-2xl">
          طلب خدمة جديدة
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
          بدون تسجيل حساب أو كلمة مرور — أرسل تفاصيلك وسنتواصل معك بالسعر الموحد الشامل.
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-4 py-3 text-xs font-bold leading-5 text-[var(--brand-emergency)] sm:text-sm"
        >
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 1) نوع الخدمة */}
        <section className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <Wrench className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
              1. نوع الخدمة المطلوبة
            </h2>
          </div>

          <TradeAccordionPicker
            mode="single"
            categories={categories}
            trades={trades}
            loading={loadingCatalogs}
            selectedTradeId={selectedTradeId === CUSTOM_TRADE_VALUE ? '' : selectedTradeId}
            isCustomSelected={selectedTradeId === CUSTOM_TRADE_VALUE}
            customText={customTradeText}
            onSelectTrade={(id) => {
              handleTradeChange(id);
            }}
            onSelectCustom={(prefill) => {
              handleTradeChange(CUSTOM_TRADE_VALUE);
              if (prefill !== undefined) {
                setCustomTradeText(prefill);
              }
            }}
            onCustomTextChange={setCustomTradeText}
            customInputLabel="اكتب نوع الخدمة المطلوبة"
            customInputPlaceholder="مثال: تركيب رفوف جدارية، تصوير منتج، معلّم خط..."
          />

          {/* تفضيل جنس مقدّم الخدمة (اختياري) */}
          <div className="mt-4 border-t border-[var(--border-soft)] pt-3.5">
            <span className="mb-2 block text-xs font-bold text-[var(--text-secondary)]">
              تفضيل مقدّم الخدمة (اختياري)
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'any', label: 'لا يهم' },
                  { value: 'male', label: 'مقدّم خدمة (ذكر)' },
                  { value: 'female', label: 'مقدّمة خدمة (أنثى)' },
                ] as const
              ).map((opt) => {
                const active = preferredWorkerGender === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPreferredWorkerGender(opt.value)}
                    className={`rounded-xl border px-2 py-2.5 text-[11px] font-extrabold leading-4 transition sm:text-xs ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-xs'
                        : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]/45 hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {helperKind === 'general_worker' && (
            <div className="mt-3 flex items-start gap-2 rounded-2xl border border-[var(--brand-accent)]/30 bg-[var(--brand-accent-soft)] px-3.5 py-2.5 text-xs font-bold leading-5 text-[var(--text-primary)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-accent)]" />
              <span>ملاحظة: أدوات العمل البسيطة تكون على صاحب العمل.</span>
            </div>
          )}
        </section>

        {/* 2) خيار الطوارئ وتنبيه ساعات العمل */}
        <section className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleToggleEmergency(false)}
              className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-right transition ${
                !isEmergency
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-white'
                  : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-black sm:text-sm">
                <Clock className="h-4 w-4" />
                <span>طلب عادي</span>
              </span>
              <span className="text-[11px] font-medium opacity-85">
                5:00 ص – 10:00 م
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleEmergency(true)}
              className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-right transition ${
                isEmergency
                  ? 'border-[var(--brand-emergency)] bg-[var(--brand-emergency)] text-white shadow-xs'
                  : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)] hover:border-[var(--brand-emergency)]/40'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-black sm:text-sm">
                <Zap className="h-4 w-4 fill-current" />
                <span>طلب طوارئ 24 ساعة</span>
              </span>
              <span className="text-[11px] font-medium opacity-90">
                وصول خلال ساعة إلى ساعتين
              </span>
            </button>
          </div>

          {isEmergency && (
            <p className="mt-3 rounded-2xl border border-[var(--brand-emergency)]/25 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold leading-5 text-[var(--brand-emergency)]">
              رسوم خدمة الطوارئ أعلى قليلاً لتوفير مقدّم خدمة مستعجل على مدار 24 ساعة.
              {emergencyNote ? ` (${emergencyNote})` : ''}
            </p>
          )}

          {outsideHours && !isEmergency && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] px-3.5 py-2.5 text-xs font-semibold leading-5 text-[var(--text-primary)]">
              <p className="flex-1">
                أنت تتصفح خارج أوقات العمل العادية (5:00 ص – 10:00 م). سيتم متابعة طلبك فور بدء الدوام.
              </p>
              <button
                type="button"
                onClick={() => handleToggleEmergency(true)}
                className="shrink-0 rounded-xl bg-[var(--brand-emergency)] px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-[var(--brand-emergency-hover)]"
              >
                تحويل لطوارئ
              </button>
            </div>
          )}
        </section>

        {/* 3) الوصف + أسئلة مساعدة اختيارية + صورة */}
        <section className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
          <label
            htmlFor="order-details"
            className="mb-2 block text-sm font-black text-[var(--text-primary)] sm:text-base"
          >
            2. تفاصيل الطلب
          </label>
          <textarea
            id="order-details"
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="اشرح باختصار ما المطلوب إنجازه لتقديم أدق سعر من أول مرة..."
            className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm leading-6 text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
          />

          {/* أسئلة مساعدة اختيارية حسب المهنة */}
          {helperKind === 'tank' && (
            <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  نوع الخزان (اختياري)
                </label>
                <select
                  value={extraAnswers.tank_type ?? ''}
                  onChange={(e) =>
                    setExtraAnswers((p) => ({ ...p, tank_type: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] outline-none"
                >
                  <option value="">غير محدد</option>
                  <option value="أرضي">أرضي</option>
                  <option value="علوي">علوي</option>
                  <option value="أرضي وعلوي">كلاهما</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  الحجم التقريبي (اختياري)
                </label>
                <input
                  type="text"
                  value={extraAnswers.tank_size ?? ''}
                  onChange={(e) =>
                    setExtraAnswers((p) => ({ ...p, tank_size: e.target.value }))
                  }
                  placeholder="مثلاً: 2000 لتر / برميل"
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  هل يوجد ماء داخله؟
                </label>
                <select
                  value={extraAnswers.has_water ?? ''}
                  onChange={(e) =>
                    setExtraAnswers((p) => ({ ...p, has_water: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] outline-none"
                >
                  <option value="">غير محدد</option>
                  <option value="فارغ">فارغ</option>
                  <option value="يوجد ماء قليل">يوجد ماء قليل</option>
                  <option value="نصف ممتلئ أو أكثر">نصف ممتلئ أو أكثر</option>
                </select>
              </div>
            </div>
          )}

          {helperKind === 'cleaning' && (
            <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  عدد الغرف / النوافذ (اختياري)
                </label>
                <input
                  type="text"
                  value={extraAnswers.rooms_or_windows ?? ''}
                  onChange={(e) =>
                    setExtraAnswers((p) => ({ ...p, rooms_or_windows: e.target.value }))
                  }
                  placeholder="مثال: 3 غرف وصالة / 8 نوافذ"
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  عدد الطوابق / الدور (اختياري)
                </label>
                <input
                  type="text"
                  value={extraAnswers.floors ?? ''}
                  onChange={(e) =>
                    setExtraAnswers((p) => ({ ...p, floors: e.target.value }))
                  }
                  placeholder="مثال: الدور الثاني"
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>
            </div>
          )}

          {helperKind === 'debris' && (
            <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  الكمية التقريبية (اختياري)
                </label>
                <input
                  type="text"
                  value={extraAnswers.quantity ?? ''}
                  onChange={(e) =>
                    setExtraAnswers((p) => ({ ...p, quantity: e.target.value }))
                  }
                  placeholder="مثال: 20 كيس / حمولة دينا"
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                  رقم الدور (اختياري)
                </label>
                <input
                  type="text"
                  value={extraAnswers.floor ?? ''}
                  onChange={(e) =>
                    setExtraAnswers((p) => ({ ...p, floor: e.target.value }))
                  }
                  placeholder="مثال: الدور الثالث بدون مصعد"
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>
            </div>
          )}

          {/* صورة اختيارية */}
          <div className="mt-3.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />
            {photoDataUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)]">
                <img
                  src={photoDataUrl}
                  alt="معاينة صورة الطلب"
                  className="h-44 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(null)}
                  className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-xl bg-black/70 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-black"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>إزالة</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={compressingPhoto}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-xs font-bold text-[var(--text-secondary)] transition hover:border-[var(--brand-accent)] hover:text-[var(--text-primary)]"
              >
                {compressingPhoto ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4 text-[var(--brand-accent)]" />
                )}
                <span>
                  {compressingPhoto
                    ? 'جاري ضغط الصورة...'
                    : 'إرفاق صورة توضيحية للمكان (اختياري)'}
                </span>
              </button>
            )}
          </div>
        </section>

        {/* 4) الموقع والموعد المفضّل */}
        <section className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <MapPin className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
              3. الموقع والموعد المفضّل
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
                المحافظة
              </label>
              <select
                value={governorateId}
                onChange={(e) => {
                  setGovernorateId(e.target.value);
                  setDistrictId('');
                }}
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
              >
                {governorates.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[var(--text-secondary)]">
                  {useManualArea ? 'المنطقة / الحي يدوياً' : 'المديرية'}
                </label>
                <button
                  type="button"
                  onClick={() => setUseManualArea((prev) => !prev)}
                  className="text-[11px] font-extrabold text-[var(--brand-accent)] hover:underline"
                >
                  {useManualArea ? 'اختيار من القائمة' : 'إدخال يدوي للحي'}
                </button>
              </div>
              {useManualArea ? (
                <input
                  type="text"
                  value={customAreaText}
                  onChange={(e) => setCustomAreaText(e.target.value)}
                  placeholder="مثال: حي بيت بوس / سعوان..."
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                />
              ) : (
                <select
                  value={districtId}
                  onChange={(e) => setDistrictId(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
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

          <div className="mt-3">
            <label
              htmlFor="address-notes"
              className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
            >
              العلامة البارزة أو تفاصيل العنوان (خاصة بإدارة عون فقط)
            </label>
            <input
              id="address-notes"
              type="text"
              value={addressNotes}
              onChange={(e) => setAddressNotes(e.target.value)}
              placeholder="مثال: شارع حدة - خلف مسجد كذا - عمارة رقم..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
            />
          </div>

          {!isEmergency && (
            <div className="mt-3">
              <span className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
                الموعد المفضّل
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {NORMAL_PREFERRED_TIMES.map((time) => (
                  <button
                    key={time}
                    type="button"
                    onClick={() => setPreferredTime(time)}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                      preferredTime === time
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                        : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {time}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 5) بيانات التواصل (بلا حساب / بلا كلمة مرور) */}
        <section className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]">
              <User className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
              4. بيانات التواصل
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="customer-name"
                className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
              >
                الاسم
              </label>
              <input
                id="customer-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="مثال: أحمد محمد"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="customer-phone"
                className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
              >
                رقم الجوال اليمني
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  id="customer-phone"
                  type="tel"
                  dir="ltr"
                  inputMode="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="77XXXXXXX"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-3 pl-4 pr-10 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                  required
                />
              </div>
            </div>
          </div>

          <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            <span>لا نطلب منك تسجيل حساب أو كلمة مرور أو رمز تحقق.</span>
          </p>
        </section>

        {/* أزرار الإرسال والتواصل الاحتياطي */}
        <div className="space-y-2.5 pt-1">
          <button
            type="submit"
            disabled={submitting || loadingCatalogs}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-4 text-sm font-black shadow-[var(--shadow-float)] transition active:scale-[0.99] disabled:opacity-60 sm:text-base ${
              isEmergency
                ? 'bg-[var(--brand-emergency)] text-white hover:bg-[var(--brand-emergency-hover)]'
                : 'bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-hover)]'
            }`}
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>جاري إرسال الطلب...</span>
              </>
            ) : (
              <>
                <Send className="h-4.5 w-4.5 text-white" />
                <span>{isEmergency ? 'إرسال طلب الطوارئ الآن' : 'إرسال الطلب الآن'}</span>
              </>
            )}
          </button>

          <a
            href={backupWhatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-400"
          >
            <MessageCircle className="h-4 w-4" />
            <span>أو تواصل مباشرة عبر واتساب الإدارة ({supportPhone})</span>
          </a>
        </div>
      </form>
    </div>
  );
}
