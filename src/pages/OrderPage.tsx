import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  Globe,
  Info,
  Loader2,
  LocateFixed,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  ShieldAlert,
  Trash2,
  User,
  UserCheck,
  Wallet,
  Wrench,
  Zap,
} from 'lucide-react';
import { TradeAccordionPicker } from '../components/TradeAccordionPicker';
import { useAppFeedback } from '../context/app-feedback-context';
import { readFormDraft, useFormDraft } from '../hooks/useFormDraft';
import { dataAdapter } from '../services/dataService';
import type {
  District,
  Governorate,
  MaintenanceMode,
  OrderType,
  PreferredTimeMode,
  PreferredWorkerGender,
  Trade,
  TradeCategory,
  WorkScheduleType,
} from '../types';
import { canonicalYemeniPhone, isValidCanonicalYemeniPhone } from '../utils/authIdentity';
import {
  DEFAULT_MAINTENANCE_MODE,
  DEFAULT_PAUSE_ORDERS_MESSAGE,
  UNIFIED_SUPPORT_PHONE,
} from '../utils/constants';
import { saveCustomerOrderRef } from '../utils/customerOrdersStorage';
import { readCatalogCache } from '../utils/catalogCache';
import { compressImageToBase64 } from '../utils/image';
import { toArabicNetworkErrorMessage } from '../utils/networkError';
import { buildWhatsAppUrl } from '../utils/phone';

const ORDER_DRAFT_KEY = 'order_page';

interface OrderPageDraft {
  orderType: OrderType;
  selectedTradeId: string;
  customTradeText: string;
  preferredWorkerGender: PreferredWorkerGender;
  isEmergency: boolean;
  details: string;
  budgetEstimate: string;
  governorateId: string;
  districtId: string;
  useManualArea: boolean;
  customAreaText: string;
  addressNotes: string;
  preferredTimeMode: PreferredTimeMode;
  preferredTime: string;
  preferredDate: string;
  preferredTimeManual: string;
  preferredTimeNote: string;
  companyName: string;
  companyContactPerson: string;
  requestedJobTitle: string;
  requestedSpecialization: string;
  requestedExpYears: string;
  requestedEducation: string;
  requestedWorkSchedule: WorkScheduleType;
  proposedSalary: string;
  workLocationText: string;
  customerName: string;
  customerPhone: string;
}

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

interface ReorderNavState {
  reorderPreferredWorkerId?: string | null;
  reorderTradeId?: string | null;
  reorderCustomTradeText?: string | null;
  reorderTradeName?: string | null;
  reorderGovernorateId?: string | null;
  reorderGovernorateName?: string | null;
  reorderDistrictId?: string | null;
  reorderDistrictName?: string | null;
  reorderCustomAreaText?: string | null;
  reorderIsRemoteService?: boolean;
}

export function OrderPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const reorderState = (location.state ?? null) as ReorderNavState | null;
  const hasReorderState = Boolean(reorderState?.reorderPreferredWorkerId);

  const initialTradeParam = searchParams.get('trade') ?? '';
  const initialOrderType: OrderType =
    !hasReorderState && searchParams.get('type') === 'employee' ? 'employee' : 'daily';
  const initialEmergency =
    initialOrderType === 'daily' &&
    (searchParams.get('emergency') === 'true' || searchParams.get('emergency') === '1');
  const initialCustom =
    searchParams.get('custom') === 'true' || searchParams.get('custom') === '1';
  const initialCustomLabel = searchParams.get('label') ?? '';

  const [initialDraft] = useState<Partial<OrderPageDraft> | null>(() =>
    readFormDraft<OrderPageDraft>(ORDER_DRAFT_KEY)
  );
  const hasUrlOrderOverrides = Boolean(
    hasReorderState ||
      initialTradeParam ||
      initialCustom ||
      searchParams.get('type') ||
      searchParams.get('emergency')
  );

  // Catalogs & Settings (مع قراءة الكاش المحلي فوراً لتسريع الفتح على الشبكة الضعيفة)
  const [categories, setCategories] = useState<TradeCategory[]>(
    () => readCatalogCache<TradeCategory[]>('trade_categories') ?? []
  );
  const [trades, setTrades] = useState<Trade[]>(
    () => readCatalogCache<Trade[]>('trades') ?? []
  );
  const [governorates, setGovernorates] = useState<Governorate[]>(
    () => readCatalogCache<Governorate[]>('governorates') ?? []
  );
  const [districts, setDistricts] = useState<District[]>(
    () => readCatalogCache<District[]>('districts') ?? []
  );
  const [supportPhone, setSupportPhone] = useState(UNIFIED_SUPPORT_PHONE);
  const [emergencyNote, setEmergencyNote] = useState('');
  const [emergencyEnabled, setEmergencyEnabled] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState<MaintenanceMode>(
    DEFAULT_MAINTENANCE_MODE
  );
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [loadingCatalogs, setLoadingCatalogs] = useState(() => {
    const cachedCats = readCatalogCache<TradeCategory[]>('trade_categories');
    const cachedTrades = readCatalogCache<Trade[]>('trades');
    const cachedGovs = readCatalogCache<Governorate[]>('governorates');
    const cachedDists = readCatalogCache<District[]>('districts');
    return !(
      cachedCats?.length &&
      cachedTrades?.length &&
      cachedGovs?.length &&
      cachedDists?.length
    );
  });
  const [catalogLoadFailed, setCatalogLoadFailed] = useState(false);
  const [catalogRetryKey, setCatalogRetryKey] = useState(0);

  // Preferred worker (طلب نفس مقدّم الخدمة السابق — معرّف داخلي فقط دون أي بيانات شخصية)
  const [preferredWorkerId, setPreferredWorkerId] = useState<string | null>(() =>
    reorderState?.reorderPreferredWorkerId ?? null
  );

  // Order type (daily vs B2B employee)
  const [orderType, setOrderType] = useState<OrderType>(() =>
    !hasUrlOrderOverrides && initialDraft?.orderType ? initialDraft.orderType : initialOrderType
  );

  // Daily form state
  const [selectedTradeId, setSelectedTradeId] = useState<string>(() => {
    if (reorderState?.reorderTradeId) return reorderState.reorderTradeId;
    if (hasReorderState && reorderState?.reorderCustomTradeText) return CUSTOM_TRADE_VALUE;
    if (initialCustom) return CUSTOM_TRADE_VALUE;
    return (
      initialTradeParam ||
      (!hasUrlOrderOverrides && initialDraft?.selectedTradeId
        ? initialDraft.selectedTradeId
        : '')
    );
  });
  const [customTradeText, setCustomTradeText] = useState(() =>
    hasReorderState
      ? reorderState?.reorderCustomTradeText ?? ''
      : initialCustom
        ? initialCustomLabel
        : initialDraft?.customTradeText ?? ''
  );
  const [preferredWorkerGender, setPreferredWorkerGender] =
    useState<PreferredWorkerGender>(() => initialDraft?.preferredWorkerGender ?? 'any');
  const [isEmergency, setIsEmergency] = useState(() =>
    !hasUrlOrderOverrides && typeof initialDraft?.isEmergency === 'boolean'
      ? initialDraft.isEmergency
      : initialEmergency
  );
  const [details, setDetails] = useState(() => initialDraft?.details ?? '');
  const [extraAnswers, setExtraAnswers] = useState<Record<string, string>>({});
  const [budgetEstimate, setBudgetEstimate] = useState(
    () => initialDraft?.budgetEstimate ?? ''
  );

  // Photo (لا يُحفظ في localStorage مطلقاً)
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Location & time
  const [governorateId, setGovernorateId] = useState(
    () => reorderState?.reorderGovernorateId ?? initialDraft?.governorateId ?? ''
  );
  const [districtId, setDistrictId] = useState(
    () => reorderState?.reorderDistrictId ?? initialDraft?.districtId ?? ''
  );
  const [useManualArea, setUseManualArea] = useState(() => {
    if (hasReorderState) {
      return Boolean(
        !reorderState?.reorderIsRemoteService &&
          !reorderState?.reorderDistrictId &&
          reorderState?.reorderCustomAreaText
      );
    }
    return Boolean(initialDraft?.useManualArea);
  });
  const [customAreaText, setCustomAreaText] = useState(() =>
    hasReorderState
      ? !reorderState?.reorderIsRemoteService && !reorderState?.reorderDistrictId
        ? reorderState?.reorderCustomAreaText ?? ''
        : ''
      : initialDraft?.customAreaText ?? ''
  );
  const [addressNotes, setAddressNotes] = useState(() => initialDraft?.addressNotes ?? '');
  const [customerLat, setCustomerLat] = useState<number | null>(null);
  const [customerLng, setCustomerLng] = useState<number | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState('');

  const [preferredTimeMode, setPreferredTimeMode] = useState<PreferredTimeMode>(
    () => initialDraft?.preferredTimeMode ?? 'preset'
  );
  const [preferredTime, setPreferredTime] = useState(() =>
    initialEmergency
      ? 'فوري (خلال 1–2 ساعة)'
      : initialDraft?.preferredTime ?? 'اليوم'
  );
  const [preferredDate, setPreferredDate] = useState(() => initialDraft?.preferredDate ?? '');
  const [preferredTimeManual, setPreferredTimeManual] = useState(
    () => initialDraft?.preferredTimeManual ?? ''
  );
  const [preferredTimeNote, setPreferredTimeNote] = useState(
    () => initialDraft?.preferredTimeNote ?? ''
  );

  // B2B Company fields
  const [companyName, setCompanyName] = useState(() => initialDraft?.companyName ?? '');
  const [companyContactPerson, setCompanyContactPerson] = useState(
    () => initialDraft?.companyContactPerson ?? ''
  );
  const [requestedJobTitle, setRequestedJobTitle] = useState(
    () => initialDraft?.requestedJobTitle ?? ''
  );
  const [requestedSpecialization, setRequestedSpecialization] = useState(
    () => initialDraft?.requestedSpecialization ?? ''
  );
  const [requestedExpYears, setRequestedExpYears] = useState(
    () => initialDraft?.requestedExpYears ?? ''
  );
  const [requestedEducation, setRequestedEducation] = useState(
    () => initialDraft?.requestedEducation ?? ''
  );
  const [requestedWorkSchedule, setRequestedWorkSchedule] =
    useState<WorkScheduleType>(() => initialDraft?.requestedWorkSchedule ?? 'full_time');
  const [proposedSalary, setProposedSalary] = useState(
    () => initialDraft?.proposedSalary ?? ''
  );
  const [workLocationText, setWorkLocationText] = useState(
    () => initialDraft?.workLocationText ?? ''
  );
  const [noRefundAccepted, setNoRefundAccepted] = useState(false);

  // Contact & legal consent
  const [customerName, setCustomerName] = useState(() => initialDraft?.customerName ?? '');
  const [customerPhone, setCustomerPhone] = useState(() => initialDraft?.customerPhone ?? '');
  const [policiesAccepted, setPoliciesAccepted] = useState(false);

  const orderDraftSnapshot = useMemo<Record<string, unknown>>(
    () => ({
      orderType,
      selectedTradeId,
      customTradeText,
      preferredWorkerGender,
      isEmergency,
      details,
      budgetEstimate,
      governorateId,
      districtId,
      useManualArea,
      customAreaText,
      addressNotes,
      preferredTimeMode,
      preferredTime,
      preferredDate,
      preferredTimeManual,
      preferredTimeNote,
      companyName,
      companyContactPerson,
      requestedJobTitle,
      requestedSpecialization,
      requestedExpYears,
      requestedEducation,
      requestedWorkSchedule,
      proposedSalary,
      workLocationText,
      customerName,
      customerPhone,
    }),
    [
      orderType,
      selectedTradeId,
      customTradeText,
      preferredWorkerGender,
      isEmergency,
      details,
      budgetEstimate,
      governorateId,
      districtId,
      useManualArea,
      customAreaText,
      addressNotes,
      preferredTimeMode,
      preferredTime,
      preferredDate,
      preferredTimeManual,
      preferredTimeNote,
      companyName,
      companyContactPerson,
      requestedJobTitle,
      requestedSpecialization,
      requestedExpYears,
      requestedEducation,
      requestedWorkSchedule,
      proposedSalary,
      workLocationText,
      customerName,
      customerPhone,
    ]
  );
  const { hasDraft, clearDraft } = useFormDraft(ORDER_DRAFT_KEY, orderDraftSnapshot);

  // Status
  const { showAlert, showToast } = useAppFeedback();
  const [errorMsg, setErrorMsgRaw] = useState('');
  const setErrorMsg = useCallback(
    (msg: string) => {
      setErrorMsgRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );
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
        setSupportPhone(settings.whatsapp_number || UNIFIED_SUPPORT_PHONE);
        setEmergencyNote(settings.emergency_note || '');
        setMaintenanceMode(settings.maintenance_mode ?? DEFAULT_MAINTENANCE_MODE);
        setMaintenanceMessage(settings.maintenance_message?.trim() || '');
        const isEmgOn = settings.emergency_enabled !== false;
        setEmergencyEnabled(isEmgOn);
        if (!isEmgOn) {
          setIsEmergency(false);
          setPreferredTime('اليوم');
        }

        const defaultGov =
          govs.find((g) => g.name.includes('أمانة العاصمة')) ?? govs[0];
        if (defaultGov) {
          setGovernorateId((prev) => prev || defaultGov.id);
        }
        setCatalogLoadFailed(false);

        if (initialTradeParam && !initialCustom) {
          const exists = tradeList.some((t) => t.id === initialTradeParam);
          if (exists) {
            setSelectedTradeId(initialTradeParam);
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        const cachedCats = readCatalogCache<TradeCategory[]>('trade_categories');
        const cachedTrades = readCatalogCache<Trade[]>('trades');
        const cachedGovs = readCatalogCache<Governorate[]>('governorates');
        const cachedDists = readCatalogCache<District[]>('districts');
        if (
          cachedCats?.length &&
          cachedTrades?.length &&
          cachedGovs?.length &&
          cachedDists?.length
        ) {
          setCategories(cachedCats);
          setTrades(cachedTrades);
          setGovernorates(cachedGovs);
          setDistricts(cachedDists);
          const defaultGov =
            cachedGovs.find((g) => g.name.includes('أمانة العاصمة')) ?? cachedGovs[0];
          if (defaultGov) setGovernorateId((prev) => prev || defaultGov.id);
          setCatalogLoadFailed(false);
        } else {
          setCatalogLoadFailed(true);
          setErrorMsg(
            toArabicNetworkErrorMessage(
              err,
              'تعذّر تحميل قائمة الخدمات والمناطق، يرجى التحقق من الشبكة وإعادة المحاولة.'
            )
          );
        }
      })
      .finally(() => {
        if (active) setLoadingCatalogs(false);
      });

    const handleSettingsUpdated = () => {
      void dataAdapter
        .getSettings()
        .then((settings) => {
          if (!active) return;
          setSupportPhone(settings.whatsapp_number || UNIFIED_SUPPORT_PHONE);
          setEmergencyNote(settings.emergency_note || '');
          setMaintenanceMode(settings.maintenance_mode ?? DEFAULT_MAINTENANCE_MODE);
          setMaintenanceMessage(settings.maintenance_message?.trim() || '');
          const isEmgOn = settings.emergency_enabled !== false;
          setEmergencyEnabled(isEmgOn);
          if (!isEmgOn) {
            setIsEmergency(false);
          }
        })
        .catch(() => {
          // Keep current state
        });
    };
    window.addEventListener('awn-settings-updated', handleSettingsUpdated);

    return () => {
      active = false;
      window.removeEventListener('awn-settings-updated', handleSettingsUpdated);
    };
  }, [initialTradeParam, initialCustom, setErrorMsg, catalogRetryKey]);

  const resetOrderDraft = () => {
    clearDraft();
    setSelectedTradeId(initialCustom ? CUSTOM_TRADE_VALUE : initialTradeParam);
    setCustomTradeText(initialCustom ? initialCustomLabel : '');
    setPreferredWorkerGender('any');
    setIsEmergency(initialEmergency);
    setDetails('');
    setExtraAnswers({});
    setBudgetEstimate('');
    setDistrictId('');
    setUseManualArea(false);
    setCustomAreaText('');
    setAddressNotes('');
    setPreferredTimeMode('preset');
    setPreferredTime(initialEmergency ? 'فوري (خلال 1–2 ساعة)' : 'اليوم');
    setPreferredDate('');
    setPreferredTimeManual('');
    setPreferredTimeNote('');
    setCompanyName('');
    setCompanyContactPerson('');
    setRequestedJobTitle('');
    setRequestedSpecialization('');
    setRequestedExpYears('');
    setRequestedEducation('');
    setRequestedWorkSchedule('full_time');
    setProposedSalary('');
    setWorkLocationText('');
    setCustomerName('');
    setCustomerPhone('');
    setErrorMsg('');
    showToast('تم مسح المسودة المحفوظة.');
  };

  const ordersPaused =
    maintenanceMode === 'pause_orders' || maintenanceMode === 'full';
  const pauseNoticeMessage =
    maintenanceMessage || DEFAULT_PAUSE_ORDERS_MESSAGE;

  const filteredDistricts = useMemo(
    () => districts.filter((d) => d.governorate_id === governorateId),
    [districts, governorateId]
  );

  const selectedTrade = useMemo(
    () => trades.find((t) => t.id === selectedTradeId) ?? null,
    [trades, selectedTradeId]
  );

  const isRemoteTrade = Boolean(selectedTrade?.is_remote_allowed);
  const helperKind = selectedTrade ? getHelperKind(selectedTrade.name) : null;

  const handleToggleEmergency = (next: boolean) => {
    if (next && !emergencyEnabled) return;
    setIsEmergency(next);
    if (next) {
      setPreferredTimeMode('preset');
      setPreferredTime('فوري (خلال 1–2 ساعة)');
    } else {
      setPreferredTime('اليوم');
    }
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

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      const msg = 'جهازك لا يدعم تحديد الموقع التلقائي.';
      setGpsStatusMsg(msg);
      showAlert(msg);
      return;
    }
    setLocatingGps(true);
    setGpsStatusMsg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomerLat(Number(pos.coords.latitude.toFixed(6)));
        setCustomerLng(Number(pos.coords.longitude.toFixed(6)));
        const msg = 'تم حفظ إحداثيات موقعك اختيارياً لإدارة عون فقط.';
        setGpsStatusMsg(msg);
        showToast(msg);
        setLocatingGps(false);
      },
      () => {
        const msg = 'تعذّر الوصول للموقع — يمكنك إكمال الطلب بالعنوان النصي.';
        setGpsStatusMsg(msg);
        showAlert(msg);
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    if (ordersPaused) {
      setErrorMsg(pauseNoticeMessage);
      return;
    }

    if (!policiesAccepted) {
      setErrorMsg('يرجى الموافقة على الشروط والسياسات وسياسة الخصوصية قبل الإرسال.');
      return;
    }

    if (!governorateId) {
      setErrorMsg('يرجى اختيار المحافظة.');
      return;
    }

    if (!isValidCanonicalYemeniPhone(customerPhone)) {
      setErrorMsg('يرجى إدخال رقم جوال يمني صحيح (9 أرقام تبدأ بـ 77/78/73/71/70).');
      return;
    }

    const normalizedPhone = canonicalYemeniPhone(customerPhone);

    // ===== مسار طلب توظيف الشركات (B2B) =====
    if (orderType === 'employee') {
      if (companyName.trim().length < 2) {
        setErrorMsg('يرجى إدخال اسم الشركة أو الجهة.');
        return;
      }
      if (companyContactPerson.trim().length < 2) {
        setErrorMsg('يرجى إدخال اسم مسؤول التواصل.');
        return;
      }
      if (requestedJobTitle.trim().length < 2) {
        setErrorMsg('يرجى إدخال المسمى الوظيفي المطلوب.');
        return;
      }
      if (!noRefundAccepted) {
        setErrorMsg('يرجى الإقرار بسياسة عدم الاسترداد بعد تسليم السيرة الذاتية الكاملة.');
        return;
      }

      setSubmitting(true);
      try {
        const expNum = requestedExpYears.trim() ? Number.parseInt(requestedExpYears, 10) : null;
        const salNum = proposedSalary.trim() ? Number(proposedSalary) : null;

        const receipt = await dataAdapter.createOrder({
          order_type: 'employee',
          customer_name: companyContactPerson.trim(),
          customer_phone: normalizedPhone,
          governorate_id: governorateId,
          district_id: districtId || null,
          custom_area_text: workLocationText.trim() || null,
          customer_address_notes: workLocationText.trim(),
          trade_id: null,
          custom_trade_text: `توظيف: ${requestedJobTitle.trim()}`,
          details:
            details.trim() ||
            `طلب توظيف (${requestedJobTitle.trim()}) لجهة ${companyName.trim()}`,
          preferred_time: 'حسب التنسيق مع الجهة',
          preferred_time_mode: 'preset',
          preferred_worker_gender: preferredWorkerGender,
          is_emergency: false,
          company_name: companyName.trim(),
          company_contact_person: companyContactPerson.trim(),
          requested_job_title: requestedJobTitle.trim(),
          requested_specialization: requestedSpecialization.trim() || null,
          requested_experience_years:
            expNum !== null && Number.isFinite(expNum) && expNum >= 0 ? expNum : null,
          requested_education: requestedEducation.trim() || null,
          requested_work_schedule: requestedWorkSchedule,
          proposed_salary:
            salNum !== null && Number.isFinite(salNum) && salNum >= 0 ? salNum : null,
          work_location_text: workLocationText.trim() || null,
          no_refund_policy_accepted: true,
          terms_accepted: true,
          privacy_accepted: true,
        });

        clearDraft();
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
        const raw = err instanceof Error ? err.message : '';
        if (/محظور|blocked/i.test(raw)) {
          setErrorMsg(
            'عذراً، هذا الرقم مقيّد حالياً من إرسال طلبات جديدة عبر منصة «عون». للاستفسار تواصل معنا على الرقم الموحّد 774347612.'
          );
        } else {
          setErrorMsg(
            toArabicNetworkErrorMessage(err, 'حدث خطأ أثناء إرسال طلب التوظيف.')
          );
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // ===== مسار الطلب اليومي (عادي / طوارئ) =====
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
    if (!isRemoteTrade) {
      if (useManualArea && customAreaText.trim().length < 2) {
        setErrorMsg('يرجى كتابة اسم الحي أو المنطقة يدوياً.');
        return;
      }
      if (!useManualArea && !districtId) {
        setErrorMsg('يرجى اختيار المديرية أو تفعيل الإدخال اليدوي للمنطقة.');
        return;
      }
    }
    if (!isEmergency && preferredTimeMode === 'manual') {
      if (!preferredDate.trim() || !preferredTimeManual.trim()) {
        setErrorMsg('يرجى تحديد التاريخ والوقت يدوياً أو العودة للاختيار السريع.');
        return;
      }
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('يرجى إدخال اسمك الكامل أو اسم التواصل.');
      return;
    }

    const cleanedExtras = Object.entries(extraAnswers).reduce<Record<string, unknown>>(
      (acc, [key, val]) => {
        if (val.trim()) acc[key] = val.trim();
        return acc;
      },
      {}
    );

    const parsedBudget = budgetEstimate.trim() ? Number(budgetEstimate) : null;
    const effectivePreferredTime =
      !isEmergency && preferredTimeMode === 'manual'
        ? `${preferredDate} — ${preferredTimeManual}`.trim()
        : preferredTime;

    setSubmitting(true);
    try {
      const receipt = await dataAdapter.createOrder({
        order_type: 'daily',
        customer_name: customerName.trim(),
        customer_phone: normalizedPhone,
        governorate_id: governorateId,
        district_id: useManualArea ? null : districtId || null,
        custom_area_text: useManualArea ? customAreaText.trim() : isRemoteTrade ? 'خدمة عن بُعد' : null,
        customer_address_notes: addressNotes.trim(),
        trade_id: isCustom ? null : selectedTradeId,
        custom_trade_text: isCustom ? customTradeText.trim() : null,
        details: details.trim(),
        trade_extra_answers: Object.keys(cleanedExtras).length ? cleanedExtras : null,
        preferred_time: effectivePreferredTime,
        preferred_time_mode: isEmergency ? 'preset' : preferredTimeMode,
        preferred_date: !isEmergency && preferredTimeMode === 'manual' ? preferredDate : null,
        preferred_time_manual:
          !isEmergency && preferredTimeMode === 'manual' ? preferredTimeManual.trim() : null,
        preferred_time_note:
          !isEmergency && preferredTimeMode === 'manual'
            ? preferredTimeNote.trim() || null
            : null,
        preferred_worker_gender: preferredWorkerGender,
        is_emergency: emergencyEnabled && isEmergency,
        order_photo_file: photoDataUrl,
        customer_lat: isRemoteTrade ? null : customerLat,
        customer_lng: isRemoteTrade ? null : customerLng,
        customer_budget_estimate:
          parsedBudget !== null && Number.isFinite(parsedBudget) && parsedBudget >= 0
            ? parsedBudget
            : null,
        preferred_worker_id: preferredWorkerId,
        terms_accepted: true,
        privacy_accepted: true,
      });

      clearDraft();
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
      const raw = err instanceof Error ? err.message : '';
      if (/محظور|blocked/i.test(raw)) {
        setErrorMsg(
          'عذراً، هذا الرقم مقيّد حالياً من إرسال طلبات جديدة عبر منصة «عون». للاستفسار يمكنك التواصل معنا على الرقم الموحّد 774347612.'
        );
      } else {
        setErrorMsg(
          toArabicNetworkErrorMessage(
            err,
            'حدث خطأ أثناء إرسال الطلب، يرجى المحاولة مرة أخرى.'
          )
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const backupWhatsAppUrl = buildWhatsAppUrl(
    supportPhone,
    orderType === 'employee'
      ? `السلام عليكم فريق عون، أحتاج مساعدة في طلب توظيف موظف رسمي لشركة${companyName ? `: ${companyName}` : ''}.`
      : `السلام عليكم فريق عون، أحتاج مساعدة في طلب خدمة${
          selectedTrade ? `: ${selectedTrade.name}` : customTradeText ? `: ${customTradeText}` : ''
        }${isEmergency ? ' (طوارئ)' : ''}.`
  );

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl overflow-x-clip px-3.5 pb-28 pt-4 sm:px-6 sm:pt-6 md:pb-12">
      <div className="mb-4">
        <h1 className="text-xl font-black text-[var(--text-primary)] sm:text-2xl">
          {orderType === 'employee' ? 'طلب موظف رسمي للشركات (B2B)' : 'طلب خدمة جديدة'}
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
          {orderType === 'employee'
            ? 'ارسل متطلبات الوظيفة وسيقوم فريق عون بترشيح أفضل الكفاءات الموثّقة بسيرة ذاتية منزوعة الهوية قبل الدفع.'
            : 'بدون تسجيل حساب أو كلمة مرور — أرسل تفاصيلك وسنتواصل معك بالسعر الموحد الشامل.'}
        </p>
      </div>

      {ordersPaused && (
        <div
          role="alert"
          className="mb-5 space-y-3 rounded-3xl border border-amber-400/55 bg-amber-50 p-4 text-amber-950 shadow-xs dark:border-amber-500/35 dark:bg-amber-950/60 dark:text-amber-100 sm:p-5"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-black">استقبال الطلبات الجديدة متوقف مؤقتاً</p>
              <p className="text-xs leading-6 opacity-90">{pauseNoticeMessage}</p>
            </div>
          </div>
          <a
            href={buildWhatsAppUrl(
              supportPhone || UNIFIED_SUPPORT_PHONE,
              'السلام عليكم فريق عون، أحتاج مساعدة طارئة أثناء إيقاف استقبال الطلبات الجديدة مؤقتاً.'
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white transition hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" />
            <span>التواصل عبر واتساب للطوارئ ({supportPhone || UNIFIED_SUPPORT_PHONE})</span>
          </a>
        </div>
      )}

      {/* مبدّل نوع الطلب (خدمة يومية | توظيف شركات B2B) */}
      <div className="mb-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setOrderType('daily');
            setErrorMsg('');
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-black transition ${
            orderType === 'daily'
              ? 'bg-[var(--brand-primary)] text-white shadow-xs'
              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <Wrench className="h-4 w-4" />
          <span>خدمة يومية / صيانة</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setOrderType('employee');
            setIsEmergency(false);
            setErrorMsg('');
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-black transition ${
            orderType === 'employee'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <Briefcase className="h-4 w-4" />
          <span>موظف لشركة (B2B)</span>
        </button>
      </div>

      {orderType === 'daily' && preferredWorkerId && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-bold text-emerald-900 dark:text-emerald-100"
        >
          <span className="flex min-w-0 flex-1 items-start gap-2 leading-6">
            <UserCheck className="mt-1 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              طلب نفس مقدّم الخدمة السابق — سيتم ترشيحه إن كان متاحاً، أو توفير بديل بنفس الكفاءة.
            </span>
          </span>
          <button
            type="button"
            onClick={() => setPreferredWorkerId(null)}
            className="shrink-0 rounded-xl border border-emerald-600/30 bg-[var(--surface-card)] px-3 py-1.5 text-[11px] font-black text-emerald-700 transition hover:bg-emerald-500/15 dark:text-emerald-300"
          >
            إلغاء التفضيل
          </button>
        </div>
      )}

      {hasDraft && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/8 px-3.5 py-2 text-[11px] font-bold text-sky-900 dark:text-sky-100">
          <span>تم حفظ مسودة بيانات الطلب تلقائياً (دون الصور).</span>
          <button
            type="button"
            onClick={resetOrderDraft}
            className="inline-flex items-center gap-1 rounded-xl border border-sky-500/40 bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-black text-sky-700 transition hover:bg-sky-500/15 dark:text-sky-300"
          >
            <Trash2 className="h-3 w-3" />
            <span>مسح المسودة</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-4 py-3 text-xs font-bold leading-5 text-[var(--brand-emergency)] sm:text-sm"
        >
          <span className="flex min-w-0 flex-1 items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          {catalogLoadFailed && (
            <button
              type="button"
              onClick={() => {
                setLoadingCatalogs(true);
                setErrorMsg('');
                setCatalogRetryKey((k) => k + 1);
              }}
              className="shrink-0 rounded-xl bg-[var(--brand-emergency)] px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-[var(--brand-emergency-hover)]"
            >
              إعادة المحاولة
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {orderType === 'employee' ? (
          <>
            {/* بيانات الشركة */}
            <section className="space-y-3 rounded-3xl border border-indigo-500/30 bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                  <Briefcase className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                  1. بيانات الشركة أو الجهة
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    اسم الشركة / الجهة (إجباري)
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="مثال: شركة سبأ للتجارة"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none focus:border-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    اسم مسؤول التواصل (إجباري)
                  </label>
                  <input
                    type="text"
                    value={companyContactPerson}
                    onChange={(e) => setCompanyContactPerson(e.target.value)}
                    placeholder="الاسم الكامل للمسؤول"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none focus:border-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    رقم جوال المسؤول / الواتساب (إجباري)
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    inputMode="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="77XXXXXXX"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold outline-none focus:border-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    المحافظة
                  </label>
                  <select
                    value={governorateId}
                    onChange={(e) => {
                      setGovernorateId(e.target.value);
                      setDistrictId('');
                    }}
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none"
                  >
                    {governorates.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    موقع العمل / المقر (مثال: شارع الستين / عمل عن بُعد)
                  </label>
                  <input
                    type="text"
                    value={workLocationText}
                    onChange={(e) => setWorkLocationText(e.target.value)}
                    placeholder="العنوان العام أو عن بُعد"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </section>

            {/* مواصفات الوظيفة المطلوبة */}
            <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
              <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                2. مواصفات الموظف والوظيفة المطلوبة
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    المسمى الوظيفي المطلوب (إجباري)
                  </label>
                  <input
                    type="text"
                    value={requestedJobTitle}
                    onChange={(e) => setRequestedJobTitle(e.target.value)}
                    placeholder="مثال: محاسب، مطوّر ويب، مدير مبيعات"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none focus:border-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    التخصص (اختياري)
                  </label>
                  <input
                    type="text"
                    value={requestedSpecialization}
                    onChange={(e) => setRequestedSpecialization(e.target.value)}
                    placeholder="مثال: محاسبة مالية / React"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    سنوات الخبرة المطلوبة (اختياري)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={requestedExpYears}
                    onChange={(e) => setRequestedExpYears(e.target.value)}
                    placeholder="مثال: 2"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    المؤهل العلمي (اختياري)
                  </label>
                  <input
                    type="text"
                    value={requestedEducation}
                    onChange={(e) => setRequestedEducation(e.target.value)}
                    placeholder="مثال: بكالوريوس"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    نوع الدوام
                  </label>
                  <select
                    value={requestedWorkSchedule}
                    onChange={(e) => setRequestedWorkSchedule(e.target.value as WorkScheduleType)}
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none"
                  >
                    <option value="full_time">دوام كامل</option>
                    <option value="part_time">دوام جزئي</option>
                    <option value="both">مرن (كامل أو جزئي)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                    الراتب المقترح الشهري (ر.ي — اختياري)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={proposedSalary}
                    onChange={(e) => setProposedSalary(e.target.value)}
                    placeholder="مثال: 180000"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                  تفاصيل إضافية أو مهام الوظيفة (اختياري)
                </label>
                <textarea
                  rows={3}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="اذكر المهارات المطلوبة أو طبيعة العمل وساعات الدوام..."
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-indigo-500/35 bg-indigo-500/8 p-3.5 text-xs font-bold leading-6 text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={noRefundAccepted}
                  onChange={(e) => setNoRefundAccepted(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-indigo-600"
                  required
                />
                <span>
                  أقرّ بسياسة عدم استرداد عمولة الوساطة بعد فتح أو تسليم السيرة الذاتية الكاملة (البيان الرقمي/PDF) وبيانات التواصل للمرشّح.
                </span>
              </label>
            </section>
          </>
        ) : (
          <>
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
                onSelectTrade={handleTradeChange}
                onSelectCustom={(prefill) => {
                  handleTradeChange(CUSTOM_TRADE_VALUE);
                  if (prefill !== undefined) setCustomTradeText(prefill);
                }}
                onCustomTextChange={setCustomTradeText}
                customInputLabel="اكتب نوع الخدمة المطلوبة"
                customInputPlaceholder="مثال: تركيب رفوف جدارية، تصوير منتج، معلّم خط..."
              />

              {isRemoteTrade && (
                <div className="mt-3 flex items-start gap-2 rounded-2xl border border-indigo-500/35 bg-indigo-500/10 px-3.5 py-2.5 text-xs font-bold leading-5 text-indigo-800 dark:text-indigo-200">
                  <Globe className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    هذه الخدمة متاحة عن بُعد (رقمية) — اختيار المديرية وموقع GPS اختياريان تماماً.
                  </span>
                </div>
              )}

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

            {/* 2) خيار الطوارئ */}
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
                  disabled={!emergencyEnabled}
                  onClick={() => handleToggleEmergency(true)}
                  className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-right transition disabled:cursor-not-allowed disabled:opacity-55 ${
                    isEmergency && emergencyEnabled
                      ? 'border-[var(--brand-emergency)] bg-[var(--brand-emergency)] text-white shadow-xs'
                      : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)] hover:border-[var(--brand-emergency)]/40'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-black sm:text-sm">
                    <Zap className="h-4 w-4 fill-current" />
                    <span>طلب طوارئ 24 ساعة</span>
                  </span>
                  <span className="text-[11px] font-medium opacity-90">
                    {emergencyEnabled ? 'وصول خلال ساعة إلى ساعتين' : 'متوقف مؤقتاً'}
                  </span>
                </button>
              </div>

              {!emergencyEnabled && (
                <p className="mt-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-bold text-amber-800 dark:text-amber-200">
                  طلبات الطوارئ متوقفة مؤقتاً حالياً — يمكنك إرسال طلب عادي وسنتابع معك خلال أوقات العمل (5:00 ص – 10:00 م).
                </p>
              )}

              {isEmergency && emergencyEnabled && (
                <p className="mt-3 rounded-2xl border border-[var(--brand-emergency)]/25 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold leading-5 text-[var(--brand-emergency)]">
                  رسوم خدمة الطوارئ أعلى (تحلّ محل العمولة العادية ولا تُجمع فوقها) لتوفير مقدّم خدمة مستعجل 24 ساعة.
                  {emergencyNote ? ` (${emergencyNote})` : ''}
                </p>
              )}

              {outsideHours && !isEmergency && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] px-3.5 py-2.5 text-xs font-semibold leading-5 text-[var(--text-primary)]">
                  <p className="flex-1">
                    أنت تتصفح خارج أوقات العمل العادية (5:00 ص – 10:00 م). سيتم متابعة طلبك فور بدء الدوام.
                  </p>
                  {emergencyEnabled && (
                    <button
                      type="button"
                      onClick={() => handleToggleEmergency(true)}
                      className="shrink-0 rounded-xl bg-[var(--brand-emergency)] px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-[var(--brand-emergency-hover)]"
                    >
                      تحويل لطوارئ
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* 3) التفاصيل والميزانية والصورة */}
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

              {/* الميزانية التقريبية (اختياري) */}
              <div className="mt-3">
                <label
                  htmlFor="budget-estimate"
                  className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]"
                >
                  <Wallet className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                  <span>الميزانية التقريبية بالريال اليمني (اختياري)</span>
                </label>
                <input
                  id="budget-estimate"
                  type="number"
                  min={0}
                  value={budgetEstimate}
                  onChange={(e) => setBudgetEstimate(e.target.value)}
                  placeholder="مثال: 10000"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-sm font-bold outline-none focus:border-[var(--brand-accent)]"
                />
              </div>

              {/* أسئلة مساعدة اختيارية */}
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
                      placeholder="مثلاً: 2000 لتر"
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
                  <input
                    type="text"
                    value={extraAnswers.rooms_or_windows ?? ''}
                    onChange={(e) =>
                      setExtraAnswers((p) => ({ ...p, rooms_or_windows: e.target.value }))
                    }
                    placeholder="عدد الغرف / النوافذ (اختياري)"
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                  />
                  <input
                    type="text"
                    value={extraAnswers.floors ?? ''}
                    onChange={(e) =>
                      setExtraAnswers((p) => ({ ...p, floors: e.target.value }))
                    }
                    placeholder="عدد الطوابق / الدور (اختياري)"
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                  />
                </div>
              )}

              {helperKind === 'debris' && (
                <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={extraAnswers.quantity ?? ''}
                    onChange={(e) =>
                      setExtraAnswers((p) => ({ ...p, quantity: e.target.value }))
                    }
                    placeholder="الكمية التقريبية (اختياري)"
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                  />
                  <input
                    type="text"
                    value={extraAnswers.floor ?? ''}
                    onChange={(e) =>
                      setExtraAnswers((p) => ({ ...p, floor: e.target.value }))
                    }
                    placeholder="رقم الدور (اختياري)"
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                  />
                </div>
              )}

              {/* صورة اختيارية */}
              <div className="mt-3.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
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

            {/* 4) الموقع والموعد */}
            <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
              <div className="flex items-center gap-2">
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
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold text-[var(--text-primary)] outline-none"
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
                      {useManualArea ? 'المنطقة / الحي يدوياً' : isRemoteTrade ? 'المديرية (اختياري عن بُعد)' : 'المديرية'}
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
                      className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none"
                    />
                  ) : (
                    <select
                      value={districtId}
                      onChange={(e) => setDistrictId(e.target.value)}
                      className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none"
                    >
                      <option value="">{isRemoteTrade ? 'غير محدد (عن بُعد)' : 'اختر المديرية...'}</option>
                      {filteredDistricts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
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
                  placeholder="مثال: شارع حدة - خلف مسجد كذا..."
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none focus:border-[var(--brand-accent)]"
                />
              </div>

              {/* GPS اختياري للعميل فقط */}
              {!isRemoteTrade && (
                <div className="space-y-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={locatingGps}
                      onClick={handleCaptureGps}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 font-black text-sky-700 dark:text-sky-300"
                    >
                      {locatingGps ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LocateFixed className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {customerLat !== null
                          ? 'تم تحديد موقع GPS ✓ (إعادة التحديد)'
                          : 'تحديد موقعي عبر GPS (اختياري)'}
                      </span>
                    </button>
                    {customerLat !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomerLat(null);
                          setCustomerLng(null);
                          setGpsStatusMsg('');
                        }}
                        className="text-[11px] font-bold text-rose-600 dark:text-rose-400"
                      >
                        إزالة
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] font-medium leading-4 text-[var(--text-secondary)]">
                    لخصوصيتك: لا يُعرض موقع GPS لمقدّم الخدمة أبداً إلا بقرار إدارة عون وبعد تأكيد الدفع.
                  </p>
                  {gpsStatusMsg && (
                    <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      {gpsStatusMsg}
                    </p>
                  )}
                </div>
              )}

              {/* مبدّل الموعد (اختيار سريع | تحديد يدوي) */}
              {!isEmergency && (
                <div className="space-y-2.5 border-t border-[var(--border-soft)] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
                      <CalendarClock className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                      <span>الموعد المفضّل</span>
                    </span>
                    <div className="inline-flex rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-0.5 text-[11px] font-black">
                      <button
                        type="button"
                        onClick={() => setPreferredTimeMode('preset')}
                        className={`rounded-lg px-2.5 py-1 transition ${
                          preferredTimeMode === 'preset'
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        اختيار سريع
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreferredTimeMode('manual')}
                        className={`rounded-lg px-2.5 py-1 transition ${
                          preferredTimeMode === 'manual'
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        تحديد موعد ووقت يدوياً
                      </button>
                    </div>
                  </div>

                  {preferredTimeMode === 'preset' ? (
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
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="date"
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2.5 text-xs font-bold outline-none"
                        required
                      />
                      <input
                        type="text"
                        value={preferredTimeManual}
                        onChange={(e) => setPreferredTimeManual(e.target.value)}
                        placeholder="الوقت (مثال: 10:30 صباحاً)"
                        className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2.5 text-xs font-bold outline-none"
                        required
                      />
                      <input
                        type="text"
                        value={preferredTimeNote}
                        onChange={(e) => setPreferredTimeNote(e.target.value)}
                        placeholder="ملاحظة للموعد (اختياري)"
                        className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2.5 text-xs outline-none"
                      />
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 5) بيانات التواصل للطلب اليومي */}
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
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none focus:border-[var(--brand-accent)]"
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
                      className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-3 pl-4 pr-10 text-left text-sm font-bold outline-none focus:border-[var(--brand-accent)]"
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
          </>
        )}

        {/* موافقة الشروط والخصوصية (مشترك لليومي والشركات) */}
        <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5 text-xs font-bold leading-6 text-[var(--text-primary)] shadow-[var(--shadow-card)]">
          <input
            type="checkbox"
            checked={policiesAccepted}
            onChange={(e) => setPoliciesAccepted(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 accent-[#D6192C]"
            required
          />
          <span>
            قرأت وأوافق على{' '}
            <Link to="/terms" target="_blank" className="text-[var(--brand-primary)] underline dark:text-[var(--brand-accent)]">
              الشروط والسياسات التشغيلية
            </Link>{' '}
            و
            <Link to="/privacy" target="_blank" className="text-[var(--brand-primary)] underline dark:text-[var(--brand-accent)]">
              سياسة الخصوصية
            </Link>{' '}
            الخاصة بمنصة «عون».
          </span>
        </label>

        {/* أزرار الإرسال والتواصل الاحتياطي */}
        <div className="space-y-2.5 pt-1">
          <button
            type="submit"
            disabled={submitting || loadingCatalogs || ordersPaused}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-4 text-sm font-black text-white shadow-[var(--shadow-float)] transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55 sm:text-base ${
              orderType === 'employee'
                ? 'bg-indigo-600 hover:bg-indigo-700'
                : isEmergency
                  ? 'bg-[var(--brand-emergency)] hover:bg-[var(--brand-emergency-hover)]'
                  : 'bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)]'
            }`}
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>جارٍ الإرسال...</span>
              </>
            ) : (
              <>
                <Send className="h-4.5 w-4.5 text-white" />
                <span>
                  {orderType === 'employee'
                    ? 'إرسال طلب الموظف الرسمي الآن'
                    : isEmergency
                      ? 'إرسال طلب الطوارئ الآن'
                      : 'إرسال الطلب الآن'}
                </span>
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
