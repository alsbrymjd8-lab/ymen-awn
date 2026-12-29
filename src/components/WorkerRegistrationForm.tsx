import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  CalendarClock,
  Camera,
  FileText,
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
  Zap,
} from 'lucide-react';
import { DefaultAvatar } from './DefaultAvatar';
import { TradeAccordionPicker } from './TradeAccordionPicker';
import { useAppFeedback } from '../context/app-feedback-context';
import { readFormDraft, useFormDraft } from '../hooks/useFormDraft';
import { dataAdapter } from '../services/dataService';
import type {
  CvMode,
  CvStatement,
  District,
  Governorate,
  Trade,
  TradeCategory,
  WeeklyAvailability,
  WorkerCategory,
  WorkerGender,
  WorkerIdDocType,
  WorkScheduleType,
} from '../types';
import { canonicalYemeniPhone, isValidCanonicalYemeniPhone } from '../utils/authIdentity';
import {
  checkCvStatementForContactInfo,
  checkProfileTextForContactInfo,
} from '../utils/chatFilter';
import { MAX_UPLOAD_FILE_BYTES, MAX_WORKER_BIO_LENGTH } from '../utils/constants';
import { readCatalogCache } from '../utils/catalogCache';
import { compressImageToBase64, isHeicOrHeifFile } from '../utils/image';
import { toArabicNetworkErrorMessage } from '../utils/networkError';

interface WorkerRegDraft {
  workerCategory: WorkerCategory;
  fullName: string;
  gender: WorkerGender | '';
  selectedTradeIds: string[];
  customTrade: string;
  experienceYears: string;
  phone: string;
  altPhones: string[];
  governorateId: string;
  districtId: string;
  useManualArea: boolean;
  customAreaText: string;
  exactAddress: string;
  homeOrigin: string;
  docType: WorkerIdDocType;
  bio: string;
  selectedDays: string[];
  availFrom: string;
  availTo: string;
  acceptsEmergency: boolean;
  jobTitle: string;
  specialization: string;
  educationDegree: string;
  educationInstitution: string;
  expectedSalary: string;
  workScheduleType: WorkScheduleType;
  employeeSkillsText: string;
  cvMode: CvMode;
  cvSummary: string;
  cvExperiencesText: string;
  cvCoursesText: string;
  cvLanguagesText: string;
}

const MAX_WORK_PHOTOS = 6;
const MAX_PORTFOLIO_PDFS = 3;
const MAX_CERTIFICATES = 4;
const MAX_BIO_LENGTH = MAX_WORKER_BIO_LENGTH;

const WEEK_DAYS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'sat', label: 'السبت' },
  { key: 'sun', label: 'الأحد' },
  { key: 'mon', label: 'الإثنين' },
  { key: 'tue', label: 'الثلاثاء' },
  { key: 'wed', label: 'الأربعاء' },
  { key: 'thu', label: 'الخميس' },
  { key: 'fri', label: 'الجمعة' },
];

function splitLines(raw: string): string[] {
  return raw
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitComma(raw: string): string[] {
  return raw
    .split(/[،,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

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
  const draftKey = mode === 'agent' ? 'agent_worker_reg' : 'self_worker_reg';
  const [initialDraft] = useState<Partial<WorkerRegDraft> | null>(() =>
    readFormDraft<WorkerRegDraft>(draftKey)
  );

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
  const [loadingCatalogs, setLoadingCatalogs] = useState(() => {
    const c = readCatalogCache<TradeCategory[]>('trade_categories');
    const t = readCatalogCache<Trade[]>('trades');
    const g = readCatalogCache<Governorate[]>('governorates');
    const d = readCatalogCache<District[]>('districts');
    return !(c?.length && t?.length && g?.length && d?.length);
  });
  const [catalogLoadFailed, setCatalogLoadFailed] = useState(false);
  const [catalogRetryKey, setCatalogRetryKey] = useState(0);

  // الفئة الكبرى: حرفي يومي | موظف رسمي (B2B)
  const [workerCategory, setWorkerCategory] = useState<WorkerCategory>(
    () => initialDraft?.workerCategory ?? 'craftsman'
  );

  // Core fields
  const [fullName, setFullName] = useState(() => initialDraft?.fullName ?? '');
  const [gender, setGender] = useState<WorkerGender | ''>(
    () => initialDraft?.gender ?? ''
  );
  const [selectedTradeIds, setSelectedTradeIds] = useState<string[]>(
    () => initialDraft?.selectedTradeIds ?? []
  );
  const [customTrade, setCustomTrade] = useState(() => initialDraft?.customTrade ?? '');
  const [experienceYears, setExperienceYears] = useState(
    () => initialDraft?.experienceYears ?? '0'
  );
  const [phone, setPhone] = useState(() => initialDraft?.phone ?? '');
  const [altPhones, setAltPhones] = useState<string[]>(
    () => (initialDraft?.altPhones?.length ? initialDraft.altPhones : [''])
  );

  // Location
  const [governorateId, setGovernorateId] = useState(
    () => initialDraft?.governorateId ?? ''
  );
  const [districtId, setDistrictId] = useState(() => initialDraft?.districtId ?? '');
  const [useManualArea, setUseManualArea] = useState(
    () => Boolean(initialDraft?.useManualArea)
  );
  const [customAreaText, setCustomAreaText] = useState(
    () => initialDraft?.customAreaText ?? ''
  );
  const [exactAddress, setExactAddress] = useState(() => initialDraft?.exactAddress ?? '');
  const [homeOrigin, setHomeOrigin] = useState(() => initialDraft?.homeOrigin ?? '');

  // ID docs (strictly one type — صور الهوية لا تُخزن في localStorage مطلقاً)
  const [docType, setDocType] = useState<WorkerIdDocType>(
    () => initialDraft?.docType ?? 'national_id'
  );
  const [idFrontUrl, setIdFrontUrl] = useState<string | null>(null);
  const [idBackUrl, setIdBackUrl] = useState<string | null>(null);

  // Optional professional profile (avatar & bio)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [bio, setBio] = useState(() => initialDraft?.bio ?? '');

  // Craftsman: work photos, private portfolio PDFs, weekly schedule
  const [workPhotos, setWorkPhotos] = useState<string[]>([]);
  const [portfolioPdfs, setPortfolioPdfs] = useState<File[]>([]);
  const [selectedDays, setSelectedDays] = useState<string[]>(() =>
    initialDraft?.selectedDays?.length
      ? initialDraft.selectedDays
      : ['sat', 'sun', 'mon', 'tue', 'wed', 'thu']
  );
  const [availFrom, setAvailFrom] = useState(() => initialDraft?.availFrom ?? '08:00');
  const [availTo, setAvailTo] = useState(() => initialDraft?.availTo ?? '20:00');
  const [acceptsEmergency, setAcceptsEmergency] = useState(
    () => Boolean(initialDraft?.acceptsEmergency)
  );

  // Employee (B2B): profile, cv_mode, pdf/form/both, certificates
  const [jobTitle, setJobTitle] = useState(() => initialDraft?.jobTitle ?? '');
  const [specialization, setSpecialization] = useState(
    () => initialDraft?.specialization ?? ''
  );
  const [educationDegree, setEducationDegree] = useState(
    () => initialDraft?.educationDegree ?? ''
  );
  const [educationInstitution, setEducationInstitution] = useState(
    () => initialDraft?.educationInstitution ?? ''
  );
  const [expectedSalary, setExpectedSalary] = useState(
    () => initialDraft?.expectedSalary ?? ''
  );
  const [workScheduleType, setWorkScheduleType] = useState<WorkScheduleType>(
    () => initialDraft?.workScheduleType ?? 'full_time'
  );
  const [employeeSkillsText, setEmployeeSkillsText] = useState(
    () => initialDraft?.employeeSkillsText ?? ''
  );
  const [cvMode, setCvMode] = useState<CvMode>(() => initialDraft?.cvMode ?? 'pdf');
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvSummary, setCvSummary] = useState(() => initialDraft?.cvSummary ?? '');
  const [cvExperiencesText, setCvExperiencesText] = useState(
    () => initialDraft?.cvExperiencesText ?? ''
  );
  const [cvCoursesText, setCvCoursesText] = useState(
    () => initialDraft?.cvCoursesText ?? ''
  );
  const [cvLanguagesText, setCvLanguagesText] = useState(
    () => initialDraft?.cvLanguagesText ?? ''
  );
  const [certificateFiles, setCertificateFiles] = useState<File[]>([]);

  // Password (self only — لا تُخزن في المسودة مطلقاً) & policies
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [policiesAccepted, setPoliciesAccepted] = useState(false);

  const workerDraftSnapshot = useMemo<Record<string, unknown>>(
    () => ({
      workerCategory,
      fullName,
      gender,
      selectedTradeIds,
      customTrade,
      experienceYears,
      phone,
      altPhones,
      governorateId,
      districtId,
      useManualArea,
      customAreaText,
      exactAddress,
      homeOrigin,
      docType,
      bio,
      selectedDays,
      availFrom,
      availTo,
      acceptsEmergency,
      jobTitle,
      specialization,
      educationDegree,
      educationInstitution,
      expectedSalary,
      workScheduleType,
      employeeSkillsText,
      cvMode,
      cvSummary,
      cvExperiencesText,
      cvCoursesText,
      cvLanguagesText,
    }),
    [
      workerCategory,
      fullName,
      gender,
      selectedTradeIds,
      customTrade,
      experienceYears,
      phone,
      altPhones,
      governorateId,
      districtId,
      useManualArea,
      customAreaText,
      exactAddress,
      homeOrigin,
      docType,
      bio,
      selectedDays,
      availFrom,
      availTo,
      acceptsEmergency,
      jobTitle,
      specialization,
      educationDegree,
      educationInstitution,
      expectedSalary,
      workScheduleType,
      employeeSkillsText,
      cvMode,
      cvSummary,
      cvExperiencesText,
      cvCoursesText,
      cvLanguagesText,
    ]
  );
  const { hasDraft, clearDraft } = useFormDraft(draftKey, workerDraftSnapshot);

  // Upload/submit states
  const [compressingTarget, setCompressingTarget] = useState<string | null>(null);
  const { showAlert } = useAppFeedback();
  const [errorMsg, setErrorMsgRaw] = useState('');
  const setErrorMsg = useCallback(
    (msg: string) => {
      setErrorMsgRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );
  const [submitting, setSubmitting] = useState(false);

  const frontRef = useRef<HTMLInputElement | null>(null);
  const backRef = useRef<HTMLInputElement | null>(null);
  const avatarRef = useRef<HTMLInputElement | null>(null);
  const workRef = useRef<HTMLInputElement | null>(null);
  const portfolioPdfRef = useRef<HTMLInputElement | null>(null);
  const cvPdfRef = useRef<HTMLInputElement | null>(null);
  const certRef = useRef<HTMLInputElement | null>(null);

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
        setCatalogLoadFailed(false);
        const defaultGov = govs.find((g) => g.name.includes('أمانة العاصمة')) ?? govs[0];
        if (defaultGov) setGovernorateId((prev) => prev || defaultGov.id);
      })
      .catch((err) => {
        if (!active) return;
        const c = readCatalogCache<TradeCategory[]>('trade_categories');
        const t = readCatalogCache<Trade[]>('trades');
        const g = readCatalogCache<Governorate[]>('governorates');
        const d = readCatalogCache<District[]>('districts');
        if (c?.length && t?.length && g?.length && d?.length) {
          setCategories(c);
          setTrades(t);
          setGovernorates(g);
          setDistricts(d);
          const defaultGov = g.find((item) => item.name.includes('أمانة العاصمة')) ?? g[0];
          if (defaultGov) setGovernorateId((prev) => prev || defaultGov.id);
          setCatalogLoadFailed(false);
        } else {
          setCatalogLoadFailed(true);
          setErrorMsg(
            toArabicNetworkErrorMessage(
              err,
              'تعذّر تحميل القوائم بسبب الشبكة، يرجى المحاولة مرة أخرى.'
            )
          );
        }
      })
      .finally(() => {
        if (active) setLoadingCatalogs(false);
      });
    return () => {
      active = false;
    };
  }, [setErrorMsg, catalogRetryKey]);

  const filteredDistricts = useMemo(
    () => districts.filter((d) => d.governorate_id === governorateId),
    [districts, governorateId]
  );

  const toggleTrade = (tradeId: string) => {
    setSelectedTradeIds((prev) =>
      prev.includes(tradeId) ? prev.filter((id) => id !== tradeId) : [...prev, tradeId]
    );
  };

  const toggleDay = (dayKey: string) => {
    setSelectedDays((prev) =>
      prev.includes(dayKey) ? prev.filter((d) => d !== dayKey) : [...prev, dayKey]
    );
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

  const handlePickPdf = (
    file: File | undefined,
    kind: 'portfolio' | 'cv' | 'cert'
  ) => {
    if (!file) return;
    setErrorMsg('');
    if (file.size > MAX_UPLOAD_FILE_BYTES) {
      setErrorMsg('حجم الملف يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    if (kind === 'cv') {
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        setErrorMsg('ملف السيرة الذاتية يجب أن يكون بصيغة PDF فقط.');
        return;
      }
      setCvFile(file);
    } else if (kind === 'portfolio') {
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        setErrorMsg('نماذج الأعمال المرفقة كملفات يجب أن تكون بصيغة PDF فقط.');
        return;
      }
      setPortfolioPdfs((prev) => [...prev, file].slice(0, MAX_PORTFOLIO_PDFS));
    } else {
      if (isHeicOrHeifFile(file)) {
        setErrorMsg('يُرجى اختيار صورة JPG أو PNG أو WebP، أو التصوير مباشرةً من داخل التطبيق.');
        return;
      }
      setCertificateFiles((prev) => [...prev, file].slice(0, MAX_CERTIFICATES));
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
    setPortfolioPdfs([]);
    setAcceptsEmergency(false);
    setJobTitle('');
    setSpecialization('');
    setEducationDegree('');
    setEducationInstitution('');
    setExpectedSalary('');
    setEmployeeSkillsText('');
    setCvMode('pdf');
    setCvFile(null);
    setCvSummary('');
    setCvExperiencesText('');
    setCvCoursesText('');
    setCvLanguagesText('');
    setCertificateFiles([]);
    setPassword('');
    setConfirmPassword('');
    setPoliciesAccepted(false);
    setErrorMsg('');
    clearDraft();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    if (fullName.trim().length < 3) {
      setErrorMsg('يرجى إدخال الاسم الكامل.');
      return;
    }
    if (gender !== 'male' && gender !== 'female') {
      setErrorMsg('يرجى اختيار الجنس (ذكر أو أنثى).');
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
      setErrorMsg('يرجى كتابة العنوان الدقيق للسكن بالعلامات.');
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

    if (mode === 'self' && bio.trim()) {
      const bioCheck = checkProfileTextForContactInfo(bio);
      if (bioCheck.blocked) {
        setErrorMsg(bioCheck.reason || 'يُمنع كتابة بيانات تواصل داخل النبذة المهنية.');
        return;
      }
    }

    let builtCvStatement: CvStatement | null = null;
    if (workerCategory === 'craftsman') {
      if (selectedTradeIds.length === 0 && !customTrade.trim()) {
        setErrorMsg('يرجى اختيار مهنة واحدة على الأقل أو كتابة المهنة يدوياً.');
        return;
      }
    } else {
      if (jobTitle.trim().length < 2) {
        setErrorMsg('يرجى إدخال المسمى الوظيفي للموظف الرسمي.');
        return;
      }
      if (cvMode === 'pdf' || cvMode === 'both') {
        if (!cvFile) {
          setErrorMsg('يرجى إرفاق ملف السيرة الذاتية بصيغة PDF أو اختيار «بيان رقمي داخل التطبيق».');
          return;
        }
      }
      if (cvMode === 'form' || cvMode === 'both') {
        builtCvStatement = {
          summary: cvSummary.trim(),
          work_experiences: splitLines(cvExperiencesText),
          courses: splitLines(cvCoursesText),
          languages: splitComma(cvLanguagesText),
        };
        const hasStatementData =
          Boolean(builtCvStatement.summary) ||
          builtCvStatement.work_experiences.length > 0 ||
          builtCvStatement.courses.length > 0 ||
          builtCvStatement.languages.length > 0;
        if (!hasStatementData) {
          setErrorMsg('يرجى تعبئة ملخص أو خبرات في البيان الرقمي للسيرة الذاتية.');
          return;
        }
        const cvCheck = checkCvStatementForContactInfo(builtCvStatement);
        if (cvCheck.blocked) {
          setErrorMsg(cvCheck.reason || 'يُمنع كتابة أرقام أو إيميلات أو روابط داخل البيان الرقمي.');
          return;
        }
      }
    }

    if (!policiesAccepted) {
      setErrorMsg('يرجى الموافقة على الشروط والسياسات وسياسة الخصوصية.');
      return;
    }

    if (mode === 'self' && password.trim().length < 6) {
      setErrorMsg('يرجى إنشاء كلمة سر مكونة من 6 خانات على الأقل.');
      return;
    }
    if (mode === 'self' && password !== confirmPassword) {
      setErrorMsg('كلمتا السر غير متطابقتين.');
      return;
    }

    const weeklyAvailability: WeeklyAvailability | null =
      workerCategory === 'craftsman'
        ? WEEK_DAYS.reduce<WeeklyAvailability>((acc, day) => {
            acc[day.key] = {
              enabled: selectedDays.includes(day.key),
              from: availFrom,
              to: availTo,
            };
            return acc;
          }, {})
        : null;

    const salaryNum = expectedSalary.trim() ? Number(expectedSalary) : null;

    setSubmitting(true);
    try {
      const normalizedPhone = canonicalYemeniPhone(phone);
      const result = await dataAdapter.registerWorker({
        worker_category: workerCategory,
        full_name: fullName.trim(),
        gender,
        trade_ids: workerCategory === 'craftsman' ? selectedTradeIds : [],
        trades_custom:
          workerCategory === 'craftsman'
            ? customTrade.trim()
              ? [customTrade.trim()]
              : []
            : [jobTitle.trim()],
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
        work_photo_files: workerCategory === 'craftsman' ? workPhotos.slice(0, MAX_WORK_PHOTOS) : [],
        portfolio_pdf_files: workerCategory === 'craftsman' ? portfolioPdfs : [],
        weekly_availability: weeklyAvailability,
        accepts_emergency: workerCategory === 'craftsman' ? acceptsEmergency : false,
        job_title: workerCategory === 'employee' ? jobTitle.trim() : null,
        specialization: workerCategory === 'employee' ? specialization.trim() || null : null,
        education_degree: workerCategory === 'employee' ? educationDegree.trim() || null : null,
        education_institution:
          workerCategory === 'employee' ? educationInstitution.trim() || null : null,
        expected_salary:
          workerCategory === 'employee' && salaryNum !== null && Number.isFinite(salaryNum) && salaryNum >= 0
            ? salaryNum
            : null,
        work_schedule_type: workerCategory === 'employee' ? workScheduleType : null,
        employee_skills:
          workerCategory === 'employee' ? splitComma(employeeSkillsText) : [],
        cv_mode: workerCategory === 'employee' ? cvMode : undefined,
        cv_file: workerCategory === 'employee' && (cvMode === 'pdf' || cvMode === 'both') ? cvFile : null,
        cv_statement: workerCategory === 'employee' ? builtCvStatement : null,
        certificate_files: workerCategory === 'employee' ? certificateFiles : [],
        terms_accepted: true,
        privacy_accepted: true,
        password: mode === 'self' ? password.trim() || undefined : undefined,
        registered_by_agent_id: mode === 'agent' ? agentId ?? null : null,
        registered_by_agent_name: mode === 'agent' ? agentName ?? null : null,
      });

      const savedName = fullName.trim();
      clearDraft();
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
        toArabicNetworkErrorMessage(
          err,
          'حدث خطأ أثناء حفظ بيانات التسجيل، يرجى المحاولة مرة أخرى.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full min-w-0 max-w-full space-y-4 overflow-x-clip">
      {hasDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/8 px-3.5 py-2 text-[11px] font-bold text-sky-900 dark:text-sky-100">
          <span>تم حفظ مسودة البيانات النصية تلقائياً (دون الصور أو كلمة السر).</span>
          <button
            type="button"
            onClick={resetForm}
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
          className="flex flex-wrap items-center justify-between gap-2 break-words rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-4 py-3 text-xs font-bold leading-5 text-[var(--brand-emergency)] sm:text-sm"
        >
          <span className="min-w-0 flex-1">{errorMsg}</span>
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

      {/* 0) اختيار الفئة الكبرى (حرفي يومي | موظف رسمي B2B) */}
      <section className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <h2 className="mb-3 text-sm font-black text-[var(--text-primary)] sm:text-base">
          نوع التسجيل (اختر الفئة الكبرى)
        </h2>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setWorkerCategory('craftsman')}
            className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-right transition ${
              workerCategory === 'craftsman'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-white'
                : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-black sm:text-sm">
              <Wrench className="h-4 w-4" />
              <span>حرفي / مقدّم خدمة يومي</span>
            </span>
            <span className="text-[10px] font-medium opacity-85">
              أعمال وصيانة يومية أو عن بُعد
            </span>
          </button>
          <button
            type="button"
            onClick={() => setWorkerCategory('employee')}
            className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-right transition ${
              workerCategory === 'employee'
                ? 'border-indigo-600 bg-indigo-500/12 text-indigo-700 dark:text-indigo-200'
                : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-black sm:text-sm">
              <Briefcase className="h-4 w-4" />
              <span>موظف رسمي (B2B)</span>
            </span>
            <span className="text-[10px] font-medium opacity-85">
              للتوظيف لدى الشركات والجهات
            </span>
          </button>
        </div>
      </section>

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
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none focus:border-[var(--brand-accent)]"
              required
            />
          </div>

          <div className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
              الجنس (إجباري)
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {(['male', 'female'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={gender === g}
                  onClick={() => setGender(g)}
                  className={`rounded-2xl border px-4 py-3 text-sm font-black transition ${
                    gender === g
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                      : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-primary)]'
                  }`}
                >
                  {g === 'male' ? 'ذكر' : 'أنثى'}
                </button>
              ))}
            </div>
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
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold outline-none focus:border-[var(--brand-accent)]"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
              سنوات الخبرة
            </label>
            <input
              type="number"
              min={0}
              max={60}
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none"
            />
          </div>
        </div>

        {/* أرقام بديلة / قريب */}
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-[var(--text-secondary)]">
              رقم بديل / قريب أو معرّف (إجباري)
            </label>
            {altPhones.length < 4 && (
              <button
                type="button"
                onClick={() => setAltPhones((p) => [...p, ''])}
                className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[var(--brand-accent)] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة رقم</span>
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
                onChange={(e) =>
                  setAltPhones((prev) => prev.map((item, i) => (i === idx ? e.target.value : item)))
                }
                placeholder="77XXXXXXX / 73XXXXXXX"
                className="flex-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-left text-sm font-bold outline-none"
                required={idx === 0}
              />
              {idx > 0 && (
                <button
                  type="button"
                  onClick={() => setAltPhones((prev) => prev.filter((_, i) => i !== idx))}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2) المهن (للحرفي) أو السيرة الذاتية والبيانات المهنية (للموظف الرسمي) */}
      {workerCategory === 'craftsman' ? (
        <>
          <section className="min-w-0 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]">
                <Wrench className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                2. المهن والخبرات (الفئات العشر)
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
              customInputPlaceholder="مثال: تركيب ألواح طاقة، صيانة مولدات..."
            />
          </section>

          {/* جدول التوفر الأسبوعي البسيط */}
          <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                <CalendarClock className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                جدول التوفر الأسبوعي وقبول الطوارئ
              </h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WEEK_DAYS.map((day) => {
                const active = selectedDays.includes(day.key);
                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => toggleDay(day.key)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-black transition ${
                      active
                        ? 'bg-[var(--brand-primary)] text-white'
                        : 'border border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="mb-1 block font-bold text-[var(--text-secondary)]">من الساعة</label>
                <input
                  type="time"
                  value={availFrom}
                  onChange={(e) => setAvailFrom(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 font-bold outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-[var(--text-secondary)]">إلى الساعة</label>
                <input
                  type="time"
                  value={availTo}
                  onChange={(e) => setAvailTo(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 font-bold outline-none"
                />
              </div>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--brand-emergency)]/30 bg-[var(--brand-emergency-soft)]/50 px-3 py-2 text-xs font-black text-[var(--brand-emergency)]">
              <input
                type="checkbox"
                checked={acceptsEmergency}
                onChange={(e) => setAcceptsEmergency(e.target.checked)}
                className="accent-[#D6192C]"
              />
              <Zap className="h-3.5 w-3.5 fill-current" />
              <span>أقبل طلبات الطوارئ (24 ساعة)</span>
            </label>
          </section>
        </>
      ) : (
        <section className="space-y-3 rounded-3xl border border-indigo-500/35 bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
              <Briefcase className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
              2. بيانات الموظف الرسمي والسيرة الذاتية (B2B)
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                المسمى الوظيفي (إجباري)
              </label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="مثال: محاسب مالي / مطوّر ويب"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-sm font-bold outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                التخصص
              </label>
              <input
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="مثال: علوم حاسوب / إدارة أعمال"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                المؤهل العلمي
              </label>
              <input
                type="text"
                value={educationDegree}
                onChange={(e) => setEducationDegree(e.target.value)}
                placeholder="مثال: بكالوريوس / دبلوم"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                الجامعة / المعهد
              </label>
              <input
                type="text"
                value={educationInstitution}
                onChange={(e) => setEducationInstitution(e.target.value)}
                placeholder="مثال: جامعة صنعاء"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                الراتب المتوقع الشهري (ر.ي)
              </label>
              <input
                type="number"
                min={0}
                value={expectedSalary}
                onChange={(e) => setExpectedSalary(e.target.value)}
                placeholder="مثال: 180000"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-sm font-bold outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                نوع الدوام المفضّل
              </label>
              <select
                value={workScheduleType}
                onChange={(e) => setWorkScheduleType(e.target.value as WorkScheduleType)}
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-sm font-bold outline-none"
              >
                <option value="full_time">دوام كامل</option>
                <option value="part_time">دوام جزئي</option>
                <option value="both">مرن (كامل أو جزئي)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                المهارات (مفصولة بفاصلة)
              </label>
              <input
                type="text"
                value={employeeSkillsText}
                onChange={(e) => setEmployeeSkillsText(e.target.value)}
                placeholder="مثال: Excel، محاسبة تكاليف، التواصل، اللغة الإنجليزية"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
          </div>

          {/* اختيار طريقة تقديم السيرة الذاتية: PDF | بيان رقمي | الاثنان */}
          <div className="space-y-2.5 border-t border-[var(--border-soft)] pt-3">
            <span className="block text-xs font-black text-[var(--text-primary)]">
              طريقة تقديم السيرة الذاتية (CV)
            </span>
            <div className="grid grid-cols-3 gap-2 text-[11px] font-black">
              {(
                [
                  { key: 'pdf', label: 'ملف PDF فقط' },
                  { key: 'form', label: 'بيان رقمي داخل التطبيق' },
                  { key: 'both', label: 'الاثنان معاً' },
                ] as ReadonlyArray<{ key: CvMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setCvMode(opt.key)}
                  className={`rounded-xl border px-2 py-2.5 transition ${
                    cvMode === opt.key
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {(cvMode === 'pdf' || cvMode === 'both') && (
              <div>
                <input
                  ref={cvPdfRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => {
                    handlePickPdf(e.target.files?.[0], 'cv');
                    if (cvPdfRef.current) cvPdfRef.current.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => cvPdfRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-indigo-500/50 bg-[var(--surface-bg)] px-4 py-3 text-xs font-bold text-indigo-700 dark:text-indigo-300"
                >
                  <FileText className="h-4 w-4" />
                  <span>{cvFile ? `تم اختيار: ${cvFile.name}` : 'رفع ملف السيرة الذاتية (PDF — حد 5MB)'}</span>
                </button>
              </div>
            )}

            {(cvMode === 'form' || cvMode === 'both') && (
              <div className="space-y-2.5 rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-3">
                <p className="text-[10px] font-bold text-[var(--text-secondary)]">
                  يُمنع كتابة رقم هاتف أو بريد إلكتروني أو روابط داخل البيان الرقمي.
                </p>
                <textarea
                  rows={2}
                  value={cvSummary}
                  onChange={(e) => setCvSummary(e.target.value)}
                  placeholder="نبذة مهنية مختصرة..."
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                />
                <textarea
                  rows={2}
                  value={cvExperiencesText}
                  onChange={(e) => setCvExperiencesText(e.target.value)}
                  placeholder="الخبرات السابقة (كل خبرة في سطر منفصل)..."
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                />
                <textarea
                  rows={2}
                  value={cvCoursesText}
                  onChange={(e) => setCvCoursesText(e.target.value)}
                  placeholder="الدورات والشهادات (كل دورة في سطر منفصل)..."
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                />
                <input
                  type="text"
                  value={cvLanguagesText}
                  onChange={(e) => setCvLanguagesText(e.target.value)}
                  placeholder="اللغات مفصولة بفاصلة (مثال: العربية، الإنجليزية)"
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs outline-none"
                />
              </div>
            )}

            {/* الشهادات */}
            <div>
              <input
                ref={certRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  handlePickPdf(e.target.files?.[0], 'cert');
                  if (certRef.current) certRef.current.value = '';
                }}
                className="hidden"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => certRef.current?.click()}
                  disabled={certificateFiles.length >= MAX_CERTIFICATES}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 text-[11px] font-bold disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5 text-indigo-600" />
                  <span>إرفاق شهادة (PDF أو صورة — {certificateFiles.length}/{MAX_CERTIFICATES})</span>
                </button>
              </div>
              {certificateFiles.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {certificateFiles.map((f, idx) => (
                    <span
                      key={`${f.name}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/12 px-2 py-1 text-[10px] font-bold"
                    >
                      <span className="max-w-[140px] truncate">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => setCertificateFiles((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3 w-3 text-rose-600" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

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
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none"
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
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none"
              />
            ) : (
              <select
                value={districtId}
                onChange={(e) => setDistrictId(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm font-bold outline-none"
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
              العنوان الدقيق للسكن بالعلامات (للإدارة فقط)
            </label>
            <input
              type="text"
              value={exactAddress}
              onChange={(e) => setExactAddress(e.target.value)}
              placeholder="مثال: خلف مسجد كذا، أمام بقالة كذا..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none"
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
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-sm outline-none"
              required
            />
          </div>
        </div>
      </section>

      {/* 4) الوثائق الإجبارية */}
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
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          onChange={(e) => void handleCompressAndSet(e.target.files?.[0], 'front')}
          className="hidden"
        />
        <input
          ref={backRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          onChange={(e) => void handleCompressAndSet(e.target.files?.[0], 'back')}
          className="hidden"
        />

        <div
          className={`mt-3 grid gap-3 ${
            docType === 'national_id' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          <div className="rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 text-center">
            {idFrontUrl ? (
              <div className="relative overflow-hidden rounded-xl">
                <img src={idFrontUrl} alt="الوثيقة" className="h-32 w-full object-cover" />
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
                className="flex w-full flex-col items-center gap-1.5 py-4 text-xs font-bold text-[var(--text-secondary)]"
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

          {docType === 'national_id' && (
            <div className="rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 text-center">
              {idBackUrl ? (
                <div className="relative overflow-hidden rounded-xl">
                  <img src={idBackUrl} alt="البطاقة الخلفية" className="h-32 w-full object-cover" />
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
                  className="flex w-full flex-col items-center gap-1.5 py-4 text-xs font-bold text-[var(--text-secondary)]"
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

        {/* نماذج أعمال (صور + PDF خاصة للحرفي فقط) */}
        {workerCategory === 'craftsman' && (
          <div className="mt-4 space-y-3 border-t border-[var(--border-soft)] pt-3.5">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold text-[var(--text-secondary)]">
                <span>صور أعمال سابقة (اختياري — حتى {MAX_WORK_PHOTOS})</span>
                <span>{workPhotos.length}/{MAX_WORK_PHOTOS}</span>
              </div>
              <input
                ref={workRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                onChange={(e) => void handleCompressAndSet(e.target.files?.[0], 'work')}
                className="hidden"
              />
              <div className="grid grid-cols-3 gap-2">
                {workPhotos.map((src, idx) => (
                  <div key={idx} className="relative overflow-hidden rounded-xl border border-[var(--border-soft)]">
                    <img src={src} alt={`عمل ${idx + 1}`} className="h-20 w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setWorkPhotos((prev) => prev.filter((_, i) => i !== idx))}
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
                    className="flex h-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] text-[10px] font-bold text-[var(--text-secondary)]"
                  >
                    <Plus className="h-4 w-4 text-[var(--brand-accent)]" />
                    <span>إضافة صورة</span>
                  </button>
                )}
              </div>
            </div>

            <div>
              <input
                ref={portfolioPdfRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => {
                  handlePickPdf(e.target.files?.[0], 'portfolio');
                  if (portfolioPdfRef.current) portfolioPdfRef.current.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={portfolioPdfs.length >= MAX_PORTFOLIO_PDFS}
                onClick={() => portfolioPdfRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 text-[11px] font-bold disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                <span>إرفاق ملف أعمال PDF خاص (بلا روابط خارجية — {portfolioPdfs.length}/{MAX_PORTFOLIO_PDFS})</span>
              </button>
              {portfolioPdfs.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {portfolioPdfs.map((f, idx) => (
                    <span key={`${f.name}-${idx}`} className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand-primary-soft)] px-2 py-1 text-[10px] font-bold">
                      <span className="max-w-[150px] truncate">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => setPortfolioPdfs((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3 w-3 text-rose-600" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* قسم الصورة الشخصية والنبذة عند التسجيل الذاتي */}
      {mode === 'self' && (
        <section className="min-w-0 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
              الصورة الشخصية والنبذة المهنية (اختياري)
            </h2>
          </div>

          <input
            ref={avatarRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            onChange={(e) => void handleCompressAndSet(e.target.files?.[0], 'avatar')}
            className="hidden"
          />

          <div className="flex items-center gap-3">
            {avatarUrl ? (
              <img src={avatarUrl} alt="الصورة الشخصية" className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--border-soft)] object-cover" />
            ) : (
              <DefaultAvatar gender={gender === 'female' ? 'female' : 'male'} size="lg" />
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => avatarRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-1.5 text-[11px] font-extrabold"
              >
                <Camera className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                <span>{avatarUrl ? 'تغيير الصورة' : 'رفع صورة (اختياري)'}</span>
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl(null)}
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-600"
                >
                  إزالة
                </button>
              )}
            </div>
          </div>

          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-xs font-bold text-[var(--text-secondary)]">
              <span>نبذة مهنية قصيرة (بلا أرقام أو إيميلات أو روابط)</span>
              <span>{bio.length}/{MAX_BIO_LENGTH}</span>
            </div>
            <textarea
              rows={2}
              maxLength={MAX_BIO_LENGTH}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="اكتب خبرتك ومهاراتك باختصار..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs outline-none sm:text-sm"
            />
          </div>
        </section>
      )}

      {/* 5) كلمة السر للتسجيل الذاتي فقط */}
      {mode === 'self' ? (
        <section className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-2 flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <Lock className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
              5. كلمة سر الدخول لحسابي المهني (إجباري)
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="كلمة السر (6 خانات+)"
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold outline-none"
              required
            />
            <input
              type="password"
              dir="ltr"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="تأكيد كلمة السر"
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold outline-none"
              required
            />
          </div>
        </section>
      ) : (
        <section className="flex items-start gap-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs font-bold leading-6 shadow-[var(--shadow-card)]">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
          <p>
            سيُراجَع السجل من إدارة عون، وتفعيل أو إعادة تعيين كلمة سر حساب مقدّم الخدمة يتم من قِبل الإدارة فقط.
          </p>
        </section>
      )}

      {/* الموافقة على الشروط والخصوصية */}
      <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5 text-xs font-bold leading-6 text-[var(--text-primary)] shadow-[var(--shadow-card)]">
        <input
          type="checkbox"
          checked={policiesAccepted}
          onChange={(e) => setPoliciesAccepted(e.target.checked)}
          className="mt-1 h-4 w-4 shrink-0 accent-[#D6192C]"
          required
        />
        <span>
          أوافق على{' '}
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

      <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] p-3.5 text-xs font-bold leading-6 text-[var(--text-primary)]">
        <ShieldAlert className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--brand-accent)]" />
        <p>
          تبقى وثائق هويتك وعنوانك الدقيق سرّية لدى فريق عون فقط.
          {workerCategory === 'craftsman'
            ? ' تُحوّل مستحقاتك عبر جيب/محفظة/حوالة بعد إتمام العمل ومراجعة عون وتأكيد العميل.'
            : ' في التوظيف الرسمي للشركات (B2B) عمولة عون على الشركة فقط ولا يُقتطع من راتبك شيء.'}
        </p>
      </div>

      <button
        type="submit"
        disabled={submitting || loadingCatalogs}
        className={`flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-4 text-sm font-black text-white shadow-[var(--shadow-float)] transition disabled:cursor-not-allowed disabled:opacity-60 sm:text-base ${
          workerCategory === 'employee'
            ? 'bg-indigo-600 hover:bg-indigo-700'
            : 'bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)]'
        }`}
      >
        {submitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>جارٍ الإرسال...</span>
          </>
        ) : (
          <span>
            {mode === 'self'
              ? workerCategory === 'employee'
                ? 'إرسال طلب التسجيل كموظف رسمي'
                : 'إرسال طلب الانضمام كمقدّم خدمة'
              : 'حفظ السجل وإرساله للمراجعة'}
          </span>
        )}
      </button>
    </form>
  );
}
