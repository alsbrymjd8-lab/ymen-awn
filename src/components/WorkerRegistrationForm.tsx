import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  IdCard,
  Loader2,
  Lock,
  MapPin,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
  Wrench,
} from 'lucide-react';
import { DefaultAvatar } from './DefaultAvatar';
import { TradeAccordionPicker } from './TradeAccordionPicker';
import { dataAdapter } from '../services/dataService';
import type {
  District,
  Governorate,
  Trade,
  TradeCategory,
  WorkerGender,
  WorkerIdDocType,
} from '../types';
import { canonicalYemeniPhone, isValidCanonicalYemeniPhone } from '../utils/authIdentity';
import { MAX_WORKER_BIO_LENGTH } from '../utils/constants';
import { compressImageToBase64 } from '../utils/image';

const MAX_WORK_PHOTOS = 6;
const MAX_BIO_LENGTH = MAX_WORKER_BIO_LENGTH;

interface WorkerRegistrationFormProps {
  mode: 'self' | 'agent';
  agentId?: string;
  agentName?: string;
  onSuccess: (result: {
    id: string;
    fullName: string;
    phone: string;
    autoSignedIn?: boolean;
  }) => void;
}

export function WorkerRegistrationForm({
  mode,
  agentId,
  agentName,
  onSuccess,
}: WorkerRegistrationFormProps) {
  const [categories, setCategories] = useState<TradeCategory[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [governorates, setGovernorates] = useState<Governorate[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [loadingCatalogs, setLoadingCatalogs] = useState(true);

  // Core fields
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<WorkerGender | ''>('');
  const [selectedTradeIds, setSelectedTradeIds] = useState<string[]>([]);
  const [customTrade, setCustomTrade] = useState('');
  const [experienceYears, setExperienceYears] = useState('0');
  const [phone, setPhone] = useState('');
  const [altPhones, setAltPhones] = useState<string[]>(['']);

  // Location
  const [governorateId, setGovernorateId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [useManualArea, setUseManualArea] = useState(false);
  const [customAreaText, setCustomAreaText] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [homeOrigin, setHomeOrigin] = useState('');

  // ID docs (strictly one type)
  const [docType, setDocType] = useState<WorkerIdDocType>('national_id');
  const [idFrontUrl, setIdFrontUrl] = useState<string | null>(null);
  const [idBackUrl, setIdBackUrl] = useState<string | null>(null);

  // Optional professional profile (avatar & bio — shown for self registration)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [bio, setBio] = useState('');

  // Portfolio (up to 6)
  const [workPhotos, setWorkPhotos] = useState<string[]>([]);

  // Password
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Upload/submit states
  const [compressingTarget, setCompressingTarget] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const frontRef = useRef<HTMLInputElement | null>(null);
  const backRef = useRef<HTMLInputElement | null>(null);
  const avatarRef = useRef<HTMLInputElement | null>(null);
  const workRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      dataAdapter.getTradeCategories(),
      dataAdapter.getTrades(),
      dataAdapter.getGovernorates(),
      dataAdapter.getDistricts(),
    ])
      .then(([cats, tradeList, govs, dists]) => {
        if (!active) return;
        setCategories(cats);
        setTrades(tradeList);
        setGovernorates(govs);
        setDistricts(dists);
        const defaultGov = govs.find((g) => g.name.includes('أمانة العاصمة')) ?? govs[0];
        if (defaultGov) setGovernorateId(defaultGov.id);
      })
      .catch(() => {
        if (active) setErrorMsg('تعذّر تحميل القوائم، يرجى المحاولة مرة أخرى.');
      })
      .finally(() => {
        if (active) setLoadingCatalogs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredDistricts = useMemo(
    () => districts.filter((d) => d.governorate_id === governorateId),
    [districts, governorateId]
  );

  const toggleTrade = (tradeId: string) => {
    setSelectedTradeIds((prev) =>
      prev.includes(tradeId) ? prev.filter((id) => id !== tradeId) : [...prev, tradeId]
    );
  };

  const updateAltPhone = (index: number, value: string) => {
    setAltPhones((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const addAltPhoneField = () => {
    if (altPhones.length >= 4) return;
    setAltPhones((prev) => [...prev, '']);
  };

  const removeAltPhoneField = (index: number) => {
    if (altPhones.length <= 1) return;
    setAltPhones((prev) => prev.filter((_, i) => i !== index));
  };

  const handleCompressAndSet = async (
    file: File | undefined,
    target: 'front' | 'back' | 'avatar' | 'work'
  ) => {
    if (!file) return;
    setErrorMsg('');
    setCompressingTarget(target);
    try {
      const dataUrl = await compressImageToBase64(
        file,
        target === 'avatar' ? 600 : 1024,
        0.78
      );
      if (target === 'front') setIdFrontUrl(dataUrl);
      else if (target === 'back') setIdBackUrl(dataUrl);
      else if (target === 'avatar') setAvatarUrl(dataUrl);
      else setWorkPhotos((prev) => [...prev, dataUrl].slice(0, MAX_WORK_PHOTOS));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر معالجة الصورة.');
    } finally {
      setCompressingTarget(null);
      if (target === 'front' && frontRef.current) frontRef.current.value = '';
      if (target === 'back' && backRef.current) backRef.current.value = '';
      if (target === 'avatar' && avatarRef.current) avatarRef.current.value = '';
      if (target === 'work' && workRef.current) workRef.current.value = '';
    }
  };

  const handleDocTypeSwitch = (next: WorkerIdDocType) => {
    setDocType(next);
    setIdFrontUrl(null);
    setIdBackUrl(null);
  };

  const resetForm = () => {
    setFullName('');
    setGender('');
    setSelectedTradeIds([]);
    setCustomTrade('');
    setExperienceYears('0');
    setPhone('');
    setAltPhones(['']);
    setDistrictId('');
    setUseManualArea(false);
    setCustomAreaText('');
    setExactAddress('');
    setHomeOrigin('');
    setDocType('national_id');
    setIdFrontUrl(null);
    setIdBackUrl(null);
    setAvatarUrl(null);
    setBio('');
    setWorkPhotos([]);
    setPassword('');
    setConfirmPassword('');
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (fullName.trim().length < 3) {
      setErrorMsg('يرجى إدخال الاسم الكامل لمقدّم الخدمة.');
      return;
    }
    if (gender !== 'male' && gender !== 'female') {
      setErrorMsg('يرجى اختيار الجنس (ذكر أو أنثى).');
      return;
    }
    if (selectedTradeIds.length === 0 && !customTrade.trim()) {
      setErrorMsg('يرجى اختيار مهنة واحدة على الأقل أو كتابة المهنة يدوياً.');
      return;
    }
    if (!isValidCanonicalYemeniPhone(phone)) {
      setErrorMsg('يرجى إدخال رقم هاتف / واتساب يمني صحيح.');
      return;
    }
    const validAltPhones = altPhones
      .map((p) => p.trim())
      .filter(Boolean)
      .map(canonicalYemeniPhone);
    if (validAltPhones.length === 0 || validAltPhones.some((p) => !isValidCanonicalYemeniPhone(p))) {
      setErrorMsg('يرجى إدخال رقم بديل / قريب أو معرّف يمني صحيح (إجباري).');
      return;
    }
    if (!governorateId) {
      setErrorMsg('يرجى اختيار المحافظة.');
      return;
    }
    if (useManualArea && customAreaText.trim().length < 2) {
      setErrorMsg('يرجى إدخال اسم الحي يدوياً.');
      return;
    }
    if (!useManualArea && !districtId) {
      setErrorMsg('يرجى اختيار المديرية أو تفعيل الإدخال اليدوي للحي.');
      return;
    }
    if (exactAddress.trim().length < 5) {
      setErrorMsg('يرجى كتابة العنوان الدقيق للسكن بالعلامات (أمام إيش / جنب إيش).');
      return;
    }
    if (homeOrigin.trim().length < 2) {
      setErrorMsg('يرجى إدخال البلاد / المنطقة الأصلية.');
      return;
    }
    if (docType === 'national_id') {
      if (!idFrontUrl || !idBackUrl) {
        setErrorMsg('عند اختيار البطاقة الشخصية يجب رفع الصورتين: الأمامية والخلفية.');
        return;
      }
    } else if (!idFrontUrl) {
      setErrorMsg('عند اختيار جواز السفر يجب رفع صورة صفحة البيانات.');
      return;
    }

    if (mode === 'self' && password.trim().length < 6) {
      setErrorMsg('يرجى إنشاء كلمة سر مكونة من 6 خانات على الأقل.');
      return;
    }
    if (mode === 'self' && password !== confirmPassword) {
      setErrorMsg('كلمتا السر غير متطابقتين — يرجى التأكد من إعادة كتابتها بشكل صحيح.');
      return;
    }

    setSubmitting(true);
    try {
      const normalizedPhone = canonicalYemeniPhone(phone);
      const result = await dataAdapter.registerWorker({
        full_name: fullName.trim(),
        gender,
        trade_ids: selectedTradeIds,
        trades_custom: customTrade.trim() ? [customTrade.trim()] : [],
        experience_years: Number.parseInt(experienceYears, 10) || 0,
        phone: normalizedPhone,
        alt_phones: validAltPhones,
        governorate_id: governorateId,
        district_id: useManualArea ? null : districtId || null,
        custom_area_text: useManualArea ? customAreaText.trim() : null,
        exact_address_landmarks: exactAddress.trim(),
        home_origin: homeOrigin.trim(),
        id_doc_type: docType,
        id_front_file: idFrontUrl,
        id_back_file: docType === 'national_id' ? idBackUrl : null,
        avatar_file: mode === 'self' ? avatarUrl : null,
        bio: mode === 'self' ? bio.trim().slice(0, MAX_BIO_LENGTH) || null : null,
        work_photo_files: workPhotos.slice(0, MAX_WORK_PHOTOS),
        // قاعدة صارمة: المندوب لا يُنشئ ولا يُعيّن أي كلمة سر لمقدّم الخدمة نهائياً.
        password: mode === 'self' ? password.trim() || undefined : undefined,
        registered_by_agent_id: mode === 'agent' ? agentId ?? null : null,
        registered_by_agent_name: mode === 'agent' ? agentName ?? null : null,
      });

      const savedName = fullName.trim();
      if (mode === 'agent') {
        resetForm();
      }
      onSuccess({
        id: result.id,
        fullName: savedName,
        phone: normalizedPhone,
        autoSignedIn: result.autoSignedIn,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ بيانات التسجيل.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full min-w-0 max-w-full space-y-4 overflow-x-clip">
      {errorMsg && (
        <div
          role="alert"
          className="break-words rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-4 py-3 text-xs font-bold leading-5 text-[var(--brand-emergency)] sm:text-sm"
        >
          {errorMsg}
        </div>
      )}

      {/* 1) البيانات الأساسية */}
      <section className="min-w-0 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
            <User className="h-4 w-4" />
          </span>
          <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
            1. البيانات الشخصية والتواصل
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
              الاسم الكامل (إجباري)
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="مثال: عبدالله يحيى المعمري"
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
              required
            />
          </div>

          <div className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
              الجنس (إجباري)
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { value: 'male', label: 'ذكر' },
                  { value: 'female', label: 'أنثى' },
                ] as const
              ).map((opt) => {
                const active = gender === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setGender(opt.value)}
                    className={`card-3d flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-black transition ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                        : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]/45'
                    }`}
                  >
                    <User className="h-4 w-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] font-medium leading-5 text-[var(--text-secondary)]">
              يساعدنا هذا التحديد في توجيه الطلبات المناسبة كالتدريس الخصوصي والتصوير والخدمات المنزلية، مع بقاء البيانات والوثائق خاصة بإدارة عون فقط.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
              رقم الهاتف / الواتساب (إجباري)
            </label>
            <input
              type="tel"
              dir="ltr"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="77XXXXXXX"
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
              سنوات الخبرة (اختياري)
            </label>
            <input
              type="number"
              min={0}
              max={60}
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
            />
          </div>
        </div>

        {/* أرقام بديلة / قريب أو معرّف */}
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-[var(--text-secondary)]">
              رقم بديل / قريب أو معرّف (إجباري)
            </label>
            {altPhones.length < 4 && (
              <button
                type="button"
                onClick={addAltPhoneField}
                className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[var(--brand-accent)] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة رقم آخر</span>
              </button>
            )}
          </div>
          {altPhones.map((val, idx) => (
            <div key={idx} className="flex gap-2">
              <input
                type="tel"
                dir="ltr"
                inputMode="tel"
                value={val}
                onChange={(e) => updateAltPhone(idx, e.target.value)}
                placeholder="77XXXXXXX / 73XXXXXXX"
                className="flex-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                required={idx === 0}
              />
              {idx > 0 && (
                <button
                  type="button"
                  onClick={() => removeAltPhoneField(idx)}
                  aria-label="حذف الرقم"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)] hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2) المهن */}
      <section className="min-w-0 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]">
            <Wrench className="h-4 w-4" />
          </span>
          <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
            2. المهن والخبرات (يمكن اختيار أكثر من مهنة)
          </h2>
        </div>

        <TradeAccordionPicker
          mode="multi"
          categories={categories}
          trades={trades}
          loading={loadingCatalogs}
          selectedTradeIds={selectedTradeIds}
          customText={customTrade}
          onToggleTrade={toggleTrade}
          onCustomTextChange={setCustomTrade}
          customInputLabel="مهنة أخرى يدوياً (اختياري)"
          customInputPlaceholder="مثال: تركيب ألواح طاقة، صيانة مولدات، تصوير أعراس..."
        />
      </section>

      {/* 3) الموقع والسكن */}
      <section className="min-w-0 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
            <MapPin className="h-4 w-4" />
          </span>
          <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
            3. منطقة العمل والسكن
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
                {useManualArea ? 'الحي يدوياً' : 'المديرية'}
              </label>
              <button
                type="button"
                onClick={() => setUseManualArea((p) => !p)}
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
                placeholder="مثال: حي بيت بوس..."
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none"
              />
            ) : (
              <select
                value={districtId}
                onChange={(e) => setDistrictId(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold text-[var(--text-primary)] outline-none"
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

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
              العنوان الدقيق للسكن بالعلامات (أمام إيش / جنب إيش — للإدارة فقط)
            </label>
            <input
              type="text"
              value={exactAddress}
              onChange={(e) => setExactAddress(e.target.value)}
              placeholder="مثال: خلف مسجد كذا، أمام بقالة كذا..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
              required
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
              البلاد / المنطقة الأصلية (إجباري)
            </label>
            <input
              type="text"
              value={homeOrigin}
              onChange={(e) => setHomeOrigin(e.target.value)}
              placeholder="مثال: إب - بعدان / ذمار / صنعاء..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
              required
            />
          </div>
        </div>
      </section>

      {/* 4) الوثائق (نوع واحد إجبارياً) */}
      <section className="min-w-0 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]">
            <IdCard className="h-4 w-4" />
          </span>
          <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
            4. توثيق الهوية (سرّي لدى فريق عون فقط)
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleDocTypeSwitch('national_id')}
            className={`rounded-2xl border px-3 py-2.5 text-xs font-extrabold transition ${
              docType === 'national_id'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
            }`}
          >
            بطاقة شخصية (صورتان)
          </button>
          <button
            type="button"
            onClick={() => handleDocTypeSwitch('passport')}
            className={`rounded-2xl border px-3 py-2.5 text-xs font-extrabold transition ${
              docType === 'passport'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
            }`}
          >
            جواز سفر (صورة واحدة)
          </button>
        </div>

        <input
          ref={frontRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleCompressAndSet(e.target.files?.[0], 'front')}
          className="hidden"
        />
        <input
          ref={backRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleCompressAndSet(e.target.files?.[0], 'back')}
          className="hidden"
        />

        <div
          className={`mt-3 grid gap-3 ${
            docType === 'national_id' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {/* الصورة الأمامية أو صفحة البيانات */}
          <div className="rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 text-center">
            {idFrontUrl ? (
              <div className="relative overflow-hidden rounded-xl">
                <img
                  src={idFrontUrl}
                  alt="الوثيقة"
                  className="h-32 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setIdFrontUrl(null)}
                  className="absolute left-2 top-2 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-bold text-white"
                >
                  حذف
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => frontRef.current?.click()}
                className="flex w-full flex-col items-center gap-1.5 py-4 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {compressingTarget === 'front' ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--brand-accent)]" />
                ) : (
                  <Camera className="h-5 w-5 text-[var(--brand-accent)]" />
                )}
                <span>
                  {docType === 'national_id'
                    ? 'صورة البطاقة الأمامية (إجباري)'
                    : 'صورة صفحة البيانات بالجواز (إجباري)'}
                </span>
              </button>
            )}
          </div>

          {/* الصورة الخلفية للبطاقة فقط */}
          {docType === 'national_id' && (
            <div className="rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 text-center">
              {idBackUrl ? (
                <div className="relative overflow-hidden rounded-xl">
                  <img
                    src={idBackUrl}
                    alt="البطاقة الخلفية"
                    className="h-32 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setIdBackUrl(null)}
                    className="absolute left-2 top-2 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-bold text-white"
                  >
                    حذف
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => backRef.current?.click()}
                  className="flex w-full flex-col items-center gap-1.5 py-4 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {compressingTarget === 'back' ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[var(--brand-accent)]" />
                  ) : (
                    <Camera className="h-5 w-5 text-[var(--brand-accent)]" />
                  )}
                  <span>صورة البطاقة الخلفية (إجباري)</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* صور أعمال اختيارية (حتى 6) */}
        <div className="mt-4 border-t border-[var(--border-soft)] pt-3.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--text-secondary)]">
              صور أعمال سابقة (اختياري — حتى {MAX_WORK_PHOTOS} صور)
            </span>
            <span className="text-[11px] font-bold text-[var(--text-secondary)]">
              {workPhotos.length}/{MAX_WORK_PHOTOS}
            </span>
          </div>
          {mode === 'self' && (
            <p className="mb-2 text-[11px] font-medium text-[var(--text-secondary)]">
              يمكنك إضافتها الآن أو فور الدخول في تبويب «ملفي المهني» — تُحفظ بشكل سرّي لفريق عون فقط.
            </p>
          )}
          <input
            ref={workRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleCompressAndSet(e.target.files?.[0], 'work')}
            className="hidden"
          />
          <div className="grid grid-cols-3 gap-2">
            {workPhotos.map((src, idx) => (
              <div
                key={idx}
                className="relative overflow-hidden rounded-xl border border-[var(--border-soft)]"
              >
                <img src={src} alt={`عمل ${idx + 1}`} className="h-20 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setWorkPhotos((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="حذف صورة العمل"
                  className="absolute left-1 top-1 rounded-md bg-black/70 p-1 text-white"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
            {workPhotos.length < MAX_WORK_PHOTOS && (
              <button
                type="button"
                onClick={() => workRef.current?.click()}
                className="flex h-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] text-[10px] font-bold text-[var(--text-secondary)] hover:border-[var(--brand-accent)]"
              >
                {compressingTarget === 'work' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4 text-[var(--brand-accent)]" />
                )}
                <span>إضافة صورة</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* قسم اختياري للصورة الشخصية والنبذة عند التسجيل الذاتي فقط */}
      {mode === 'self' && (
        <section className="min-w-0 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                الصورة الشخصية والنبذة المهنية (اختياري)
              </h2>
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                يمكنك تخطّيهما الآن وتنسيقهما بهدوء داخل «ملفي المهني» فور التسجيل. ملفك يراه فريق عون فقط.
              </p>
            </div>
          </div>

          <input
            ref={avatarRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleCompressAndSet(e.target.files?.[0], 'avatar')}
            className="hidden"
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="معاينة الصورة الشخصية"
                  className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--border-soft)] object-cover"
                />
              ) : (
                <DefaultAvatar
                  gender={gender === 'female' ? 'female' : 'male'}
                  size="lg"
                />
              )}
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => avatarRef.current?.click()}
                    disabled={compressingTarget === 'avatar'}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-1.5 text-[11px] font-extrabold text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45"
                  >
                    {compressingTarget === 'avatar' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                    )}
                    <span>{avatarUrl ? 'تغيير الصورة' : 'رفع صورة (اختياري)'}</span>
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl(null)}
                      className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400"
                    >
                      إزالة والعودة للافتراضية
                    </button>
                  )}
                </div>
                <p className="text-[10px] font-medium text-[var(--text-secondary)]">
                  عند عدم الرفع تظهر تلقائياً صورة افتراضية محترمة بدون ملامح وجه.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[var(--text-secondary)]">
                نبذة مهنية قصيرة (اختياري)
              </label>
              <span className="text-[10px] font-bold text-[var(--text-secondary)]">
                {bio.length}/{MAX_BIO_LENGTH}
              </span>
            </div>
            <textarea
              rows={2}
              maxLength={MAX_BIO_LENGTH}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="مثال: فني سباكة بخبرة 7 سنوات، أتقن تمديد الشبكات وكشف التسربات وأعمال الطوارئ..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)] sm:text-sm"
            />
          </div>
        </section>
      )}

      {/* 5) كلمة سر حسابي المهني (للتسجيل الذاتي فقط — ممنوع تماماً في وضع المندوب) */}
      {mode === 'self' ? (
        <section className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-2 flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <Lock className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
              5. كلمة سر الدخول لحسابي المهني وتأكيدها (إجباري)
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
                كلمة السر (إجباري)
              </label>
              <input
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6 خانات أو أكثر"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
                تأكيد كلمة السر (إجباري)
              </label>
              <input
                type="password"
                dir="ltr"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="أعد كتابة كلمة السر"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                required
              />
            </div>
          </div>
        </section>
      ) : (
        <section className="flex items-start gap-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs font-bold leading-6 text-[var(--text-secondary)] shadow-[var(--shadow-card)] sm:p-5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
            <Lock className="h-4 w-4" />
          </span>
          <p className="text-[var(--text-primary)]">
            سيُراجَع الطلب من إدارة عون، وتفعيل أو إعادة تعيين كلمة سر حساب مقدّم الخدمة يتم من قِبل الإدارة فقط.
          </p>
        </section>
      )}

      {/* تنبيه واضح قبل الإرسال */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] p-3.5 text-xs font-bold leading-6 text-[var(--text-primary)]">
        <ShieldAlert className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--brand-accent)]" />
        <p>
          تُحوّل مستحقات مقدّم الخدمة عبر جيب/محفظة/حوالة بعد إتمام العمل ومراجعة عون وتأكيد العميل، وتُخصم رسوم الحوالة (إن وُجدت) من أجر مقدّم الخدمة. تبقى بيانات هويتك وعنوانك الدقيق سرّية لدى فريق عون فقط.
        </p>
      </div>

      <button
        type="submit"
        disabled={submitting || loadingCatalogs}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-4 text-sm font-black text-white shadow-[var(--shadow-float)] transition hover:bg-[var(--brand-primary-hover)] active:scale-[0.99] disabled:opacity-60 sm:text-base"
      >
        {submitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>جاري حفظ بيانات مقدّم الخدمة...</span>
          </>
        ) : (
          <span>
            {mode === 'self'
              ? 'إرسال طلب الانضمام كمقدّم خدمة'
              : 'حفظ مقدّم الخدمة وإرساله للمراجعة'}
          </span>
        )}
      </button>
    </form>
  );
}
