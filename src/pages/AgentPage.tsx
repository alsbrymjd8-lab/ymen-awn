import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  IdCard,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  Monitor,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sun,
  Upload,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import type { AgentTabKey } from '../components/AgentBottomNav';
import { AgentPwaShortcutModal } from '../components/AgentPwaShortcutModal';
import { useAppFeedback } from '../components/ui/AppFeedback';
import { DefaultAvatar } from '../components/DefaultAvatar';
import { TiltCard } from '../components/TiltCard';
import { WorkerRegistrationForm } from '../components/WorkerRegistrationForm';
import { useAgentShell } from '../context/agent-shell-context';
import type { ThemeMode } from '../context/theme-context';
import { useTheme } from '../hooks/useTheme';
import { dataAdapter } from '../services/dataService';
import type {
  AgentPortalStats,
  AgentWorkerSummary,
  CvMode,
  CvStatement,
  WorkerIdDocType,
  WorkerStatusV2,
} from '../types';
import { normalizeArabic } from '../utils/arabicSearch';
import { checkCvStatementForContactInfo } from '../utils/chatFilter';
import { MAX_UPLOAD_FILE_BYTES } from '../utils/constants';
import { compressImageToBase64 } from '../utils/image';

const ADMIN_WA_NUMBER = '967774347612';
const VALID_TABS = new Set<AgentTabKey>(['stats', 'register', 'list', 'account']);

type ListFilter = 'all' | 'action_needed' | 'pending_review' | 'needs_docs' | 'approved' | 'rejected' | 'inactive';

const splitLines = (raw: string): string[] =>
  raw
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
const splitComma = (raw: string): string[] =>
  raw
    .split(/[،,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

const STATUS_BADGE: Record<WorkerStatusV2, { label: string; className: string }> = {
  pending_review: {
    label: 'قيد المراجعة',
    className: 'border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  needs_docs: {
    label: 'ناقص وثائق / يحتاج استكمال',
    className: 'border-orange-500/35 bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
  approved: {
    label: 'معتمد',
    className: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  rejected: {
    label: 'مرفوض',
    className: 'border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  suspended: {
    label: 'موقوف',
    className: 'border-slate-500/35 bg-slate-500/15 text-slate-700 dark:text-slate-300',
  },
  inactive: {
    label: 'خامل',
    className: 'border-zinc-500/35 bg-zinc-500/15 text-zinc-700 dark:text-zinc-300',
  },
};

const EMPTY_STATS: AgentPortalStats = {
  total: 0,
  today: 0,
  this_month: 0,
  pending_review: 0,
  needs_docs: 0,
  approved: 0,
  rejected: 0,
  suspended: 0,
  inactive: 0,
};

function computeStatsFromList(list: AgentWorkerSummary[]): AgentPortalStats {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const stats: AgentPortalStats = { ...EMPTY_STATS, total: list.length };
  for (const w of list) {
    const ms = new Date(w.created_at).getTime();
    if (ms >= startOfToday) stats.today += 1;
    if (ms >= startOfMonth) stats.this_month += 1;
    if (w.status === 'pending_review') stats.pending_review += 1;
    else if (w.status === 'needs_docs') stats.needs_docs += 1;
    else if (w.status === 'approved') stats.approved += 1;
    else if (w.status === 'rejected') stats.rejected += 1;
    else if (w.status === 'suspended') stats.suspended += 1;
    else if (w.status === 'inactive') stats.inactive = (stats.inactive ?? 0) + 1;
  }
  return stats;
}

function buildAdminWorkerWaUrl(worker: AgentWorkerSummary): string {
  const statusLabel = STATUS_BADGE[worker.status].label;
  const msg = `مرحباً إدارة عون، أستفسر كمندوب عن سجل مقدّم الخدمة: ${worker.full_name} — الحالة الحالية: (${statusLabel}).`;
  return `https://wa.me/${ADMIN_WA_NUMBER}?text=${encodeURIComponent(msg)}`;
}

function buildAdminSupportWaUrl(agentName: string, identifier: string): string {
  const msg = `مرحباً إدارة عون، أتواصل معكم كمندوب ميداني.\nالاسم: ${agentName}\nالمعرّف/الهاتف: ${identifier}`;
  return `https://wa.me/${ADMIN_WA_NUMBER}?text=${encodeURIComponent(msg)}`;
}

function formatArabicDate(iso: string): string {
  return new Date(iso).toLocaleDateString('ar-YE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function AgentPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { authChecked, hasAgentSession, session, setActionRequiredCount, signOutAgent } =
    useAgentShell();
  const { mode: themeMode, setMode: setThemeMode } = useTheme();

  const rawTab = searchParams.get('tab');
  const activeTab: AgentTabKey =
    rawTab && VALID_TABS.has(rawTab as AgentTabKey) ? (rawTab as AgentTabKey) : 'stats';

  const [workers, setWorkers] = useState<AgentWorkerSummary[]>([]);
  const [stats, setStats] = useState<AgentPortalStats>(EMPTY_STATS);
  const [loadingData, setLoadingData] = useState(true);
  const { showAlert, showToast } = useAppFeedback();
  const [dataError, setDataErrorRaw] = useState('');
  const setDataError = useCallback(
    (msg: string) => {
      setDataErrorRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );
  const [toast, setToastRaw] = useState('');
  const setToast = useCallback(
    (msg: string) => {
      setToastRaw(msg);
      if (msg) showToast(msg);
    },
    [showToast]
  );
  const [avatarState, setAvatarState] = useState<{ path: string; url: string | null } | null>(
    null
  );

  // تبويب تسجيل جديد: شاشة نجاح الإرسال
  const [registeredSuccess, setRegisteredSuccess] = useState<{ fullName: string } | null>(null);

  // تبويب سجلّي: بحث + فلاتر (الفلتر مشتق مباشرة من URL لتجنب أي تحديثات متتالية)
  const [searchQuery, setSearchQuery] = useState('');
  const rawFilter = searchParams.get('filter');
  const listFilter: ListFilter =
    rawFilter === 'action_needed' ||
    rawFilter === 'pending_review' ||
    rawFilter === 'needs_docs' ||
    rawFilter === 'approved' ||
    rawFilter === 'rejected' ||
    rawFilter === 'inactive'
      ? rawFilter
      : 'all';

  const setListFilter = useCallback(
    (nextFilter: ListFilter) => {
      const next = new URLSearchParams(searchParams);
      next.set('tab', 'list');
      if (nextFilter === 'all') next.delete('filter');
      else next.set('filter', nextFilter);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  // نافذة إعادة رفع الصور والوثائق الآمنة (وبشكل اختياري السيرة الذاتية/الشهادات للموظف الرسمي)
  const [resubmitTarget, setResubmitTarget] = useState<AgentWorkerSummary | null>(null);
  const [resubmitDocType, setResubmitDocType] = useState<WorkerIdDocType>('national_id');
  const [resubmitFront, setResubmitFront] = useState<string | null>(null);
  const [resubmitBack, setResubmitBack] = useState<string | null>(null);
  const [resubmitCvFile, setResubmitCvFile] = useState<File | null>(null);
  const [resubmitCertFiles, setResubmitCertFiles] = useState<File[]>([]);
  const [resubmitCvMode, setResubmitCvMode] = useState<CvMode>('pdf');
  const [resubmitCvSummary, setResubmitCvSummary] = useState('');
  const [resubmitCvExperiences, setResubmitCvExperiences] = useState('');
  const [resubmitCvCourses, setResubmitCvCourses] = useState('');
  const [resubmitCvLanguages, setResubmitCvLanguages] = useState('');
  const [resubmitCompressing, setResubmitCompressing] = useState<'front' | 'back' | null>(null);
  const [resubmitBusy, setResubmitBusy] = useState(false);
  const [resubmitError, setResubmitErrorRaw] = useState('');
  const setResubmitError = useCallback(
    (msg: string) => {
      setResubmitErrorRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );
  const frontInputRef = useRef<HTMLInputElement | null>(null);
  const backInputRef = useRef<HTMLInputElement | null>(null);
  const cvInputRef = useRef<HTMLInputElement | null>(null);
  const certInputRef = useRef<HTMLInputElement | null>(null);

  // نافذة إرشاد تثبيت الاختصار (PWA)
  const [pwaHelpOpen, setPwaHelpOpen] = useState(false);

  const navigateTab = useCallback(
    (tab: AgentTabKey, extra?: { filter?: ListFilter }) => {
      const next = new URLSearchParams();
      next.set('tab', tab);
      if (tab === 'list' && extra?.filter && extra.filter !== 'all') {
        next.set('filter', extra.filter);
      }
      if (tab === 'register') {
        setRegisteredSuccess(null);
      }
      setSearchParams(next, { replace: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setSearchParams]
  );

  const loadAgentData = useCallback(async () => {
    if (!hasAgentSession) return;
    setLoadingData(true);
    setDataError('');
    try {
      const payload = await dataAdapter.getAgentRegisteredWorkers();
      setWorkers(payload.workers);
      setStats(payload.stats);
      setActionRequiredCount((payload.stats.needs_docs ?? 0) + (payload.stats.rejected ?? 0));
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'تعذّر تحميل بيانات سجل المندوب حالياً.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [hasAgentSession, setActionRequiredCount, setDataError]);

  useEffect(() => {
    if (!hasAgentSession) return;
    let active = true;
    dataAdapter
      .getAgentRegisteredWorkers()
      .then((payload) => {
        if (!active) return;
        setWorkers(payload.workers);
        setStats(payload.stats);
        setActionRequiredCount((payload.stats.needs_docs ?? 0) + (payload.stats.rejected ?? 0));
        setDataError('');
      })
      .catch((err) => {
        if (!active) return;
        setDataError(
          err instanceof Error ? err.message : 'تعذّر تحميل بيانات سجل المندوب حالياً.'
        );
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, [hasAgentSession, setActionRequiredCount, setDataError]);

  // تحميل الصورة الشخصية الاختيارية للمندوب فقط إن وُجدت
  const currentAvatarPath = session?.profile.avatar_path ?? null;
  const agentAvatarUrl =
    currentAvatarPath && avatarState?.path === currentAvatarPath ? avatarState.url : null;

  useEffect(() => {
    if (!currentAvatarPath) return;
    let active = true;
    dataAdapter
      .getSignedFileUrl('worker-docs', currentAvatarPath, 600)
      .then((url) => {
        if (active) setAvatarState({ path: currentAvatarPath, url });
      })
      .catch(() => {
        if (active) setAvatarState({ path: currentAvatarPath, url: null });
      });
    return () => {
      active = false;
    };
  }, [currentAvatarPath]);

  const filteredWorkers = useMemo(() => {
    const normQuery = normalizeArabic(searchQuery.trim());
    return workers.filter((w) => {
      if (listFilter === 'action_needed') {
        if (w.status !== 'needs_docs' && w.status !== 'rejected') return false;
      } else if (listFilter !== 'all' && w.status !== listFilter) {
        return false;
      }

      if (!normQuery) return true;
      const haystack = normalizeArabic(`${w.full_name} ${w.area} ${w.trades.join(' ')}`);
      return haystack.includes(normQuery);
    });
  }, [workers, listFilter, searchQuery]);

  const openResubmitModal = (worker: AgentWorkerSummary) => {
    setResubmitTarget(worker);
    setResubmitDocType(worker.id_doc_type);
    setResubmitFront(null);
    setResubmitBack(null);
    setResubmitCvFile(null);
    setResubmitCertFiles([]);
    setResubmitCvMode('pdf');
    setResubmitCvSummary('');
    setResubmitCvExperiences('');
    setResubmitCvCourses('');
    setResubmitCvLanguages('');
    setResubmitError('');
  };

  const closeResubmitModal = () => {
    if (resubmitBusy) return;
    setResubmitTarget(null);
    setResubmitFront(null);
    setResubmitBack(null);
    setResubmitCvFile(null);
    setResubmitCertFiles([]);
    setResubmitCvSummary('');
    setResubmitCvExperiences('');
    setResubmitCvCourses('');
    setResubmitCvLanguages('');
    setResubmitError('');
  };

  const handleResubmitCvFile = (file: File | undefined) => {
    if (!file) return;
    setResubmitError('');
    if (file.type !== 'application/pdf') {
      setResubmitError('ملف السيرة الذاتية يجب أن يكون بصيغة PDF فقط.');
      return;
    }
    if (file.size > MAX_UPLOAD_FILE_BYTES) {
      setResubmitError('حجم ملف السيرة الذاتية يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    setResubmitCvFile(file);
    if (cvInputRef.current) cvInputRef.current.value = '';
  };

  const handleResubmitCertFile = (file: File | undefined) => {
    if (!file) return;
    setResubmitError('');
    if (file.size > MAX_UPLOAD_FILE_BYTES) {
      setResubmitError('حجم الشهادة يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    setResubmitCertFiles((prev) => [...prev, file].slice(0, 4));
    if (certInputRef.current) certInputRef.current.value = '';
  };

  const handleResubmitFile = async (
    file: File | undefined,
    side: 'front' | 'back'
  ) => {
    if (!file) return;
    setResubmitError('');
    setResubmitCompressing(side);
    try {
      const compressed = await compressImageToBase64(file, 1024, 0.78);
      if (side === 'front') setResubmitFront(compressed);
      else setResubmitBack(compressed);
    } catch (err) {
      setResubmitError(err instanceof Error ? err.message : 'تعذّر معالجة الصورة.');
    } finally {
      setResubmitCompressing(null);
      if (side === 'front' && frontInputRef.current) frontInputRef.current.value = '';
      if (side === 'back' && backInputRef.current) backInputRef.current.value = '';
    }
  };

  const handleResubmitDocTypeChange = (nextType: WorkerIdDocType) => {
    setResubmitDocType(nextType);
    setResubmitFront(null);
    setResubmitBack(null);
    setResubmitError('');
  };

  const handleSubmitResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resubmitTarget) return;
    setResubmitError('');

    const isEmpTarget = resubmitTarget.worker_category === 'employee';
    const switchingType = resubmitDocType !== resubmitTarget.id_doc_type;

    const hasStatementData =
      isEmpTarget &&
      (resubmitCvMode === 'form' || resubmitCvMode === 'both') &&
      Boolean(
        resubmitCvSummary.trim() ||
          resubmitCvExperiences.trim() ||
          resubmitCvCourses.trim() ||
          resubmitCvLanguages.trim()
      );
    const statementPayload: CvStatement | null = hasStatementData
      ? {
          summary: resubmitCvSummary.trim(),
          work_experiences: splitLines(resubmitCvExperiences),
          courses: splitLines(resubmitCvCourses),
          languages: splitComma(resubmitCvLanguages),
        }
      : null;

    if (statementPayload) {
      const check = checkCvStatementForContactInfo(statementPayload);
      if (check.blocked) {
        setResubmitError(check.reason || 'يُمنع كتابة بيانات تواصل داخل البيان الرقمي.');
        return;
      }
    }

    const hasEmpExtras = Boolean(
      isEmpTarget && (resubmitCvFile || resubmitCertFiles.length > 0 || statementPayload)
    );

    if (switchingType) {
      if (resubmitDocType === 'passport' && !resubmitFront) {
        setResubmitError('يرجى رفع صورة صفحة البيانات في جواز السفر.');
        return;
      }
      if (resubmitDocType === 'national_id' && (!resubmitFront || !resubmitBack)) {
        setResubmitError(
          'عند التبديل إلى البطاقة الشخصية يجب رفع الصورتين: الأمامية والخلفية معاً.'
        );
        return;
      }
    } else if (!resubmitFront && !resubmitBack && !hasEmpExtras) {
      setResubmitError(
        isEmpTarget
          ? 'يرجى رفع صورة هوية أو ملف CV أو شهادة أو تعبئة البيان الرقمي.'
          : 'يرجى اختيار صورة جديدة واحدة على الأقل (أمامية أو خلفية أو كلتاهما).'
      );
      return;
    }

    setResubmitBusy(true);
    try {
      const res = await dataAdapter.agentResubmitWorkerDocs({
        worker_id: resubmitTarget.id,
        id_doc_type: resubmitDocType,
        id_front_file: resubmitFront,
        id_back_file: resubmitDocType === 'national_id' ? resubmitBack : null,
        ...(isEmpTarget
          ? {
              cv_file: resubmitCvFile,
              certificate_files: resubmitCertFiles.length > 0 ? resubmitCertFiles : undefined,
              ...(statementPayload
                ? { cv_mode: resubmitCvMode, cv_statement: statementPayload }
                : resubmitCvFile
                  ? { cv_mode: resubmitCvMode }
                  : {}),
            }
          : {}),
      });

      // تحديث فوري للبطاقة والإحصاءات دون إعادة تحميل ثقيلة
      setWorkers((prev) => {
        const updated = prev.map((item) =>
          item.id === resubmitTarget.id
            ? {
                ...item,
                id_doc_type: resubmitDocType,
                status: 'pending_review' as WorkerStatusV2,
                docs_resubmitted_at: res.docs_resubmitted_at,
              }
            : item
        );
        const nextStats = computeStatsFromList(updated);
        setStats(nextStats);
        setActionRequiredCount(nextStats.needs_docs + nextStats.rejected);
        return updated;
      });

      setToast('تم إرسال الوثائق الجديدة لفريق عون للمراجعة');
      setResubmitTarget(null);
      setResubmitFront(null);
      setResubmitBack(null);
      setResubmitCvFile(null);
      setResubmitCertFiles([]);
      setResubmitCvSummary('');
      setResubmitCvExperiences('');
      setResubmitCvCourses('');
      setResubmitCvLanguages('');
    } catch (err) {
      setResubmitError(
        err instanceof Error ? err.message : 'تعذّر إرسال الوثائق الجديدة حالياً.'
      );
    } finally {
      setResubmitBusy(false);
    }
  };

  if (!authChecked) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="h-56 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
      </div>
    );
  }

  if (!hasAgentSession || !session) {
    return <Navigate to="/agent/login" replace />;
  }

  const profile = session.profile;
  const agentGender = profile.gender === 'female' ? 'female' : 'male';
  const agentIdentifier = profile.username || profile.phone || '';
  const actionCount = stats.needs_docs + stats.rejected;
  const isAdminPreviewing = profile.role === 'admin';

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl space-y-4 overflow-x-clip px-3.5 pb-[max(7.5rem,calc(6.5rem+env(safe-area-inset-bottom)))] pt-4 sm:px-6 sm:pt-6">
      {toast && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3 text-xs font-bold text-emerald-700 dark:text-emerald-300"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toast}</span>
          </span>
          <button
            type="button"
            onClick={() => setToast('')}
            aria-label="إخفاء التنبيه"
            className="rounded-lg p-0.5 hover:bg-emerald-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {dataError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-4 py-3 text-xs font-bold text-[var(--brand-emergency)]"
        >
          <span>{dataError}</span>
          <button
            type="button"
            onClick={() => void loadAgentData()}
            className="rounded-xl bg-[var(--brand-emergency)] px-2.5 py-1 text-[11px] font-black text-white"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* ==================== 1) تبويب «إحصائياتي» ==================== */}
      {activeTab === 'stats' && (
        <section className="space-y-4">
          {/* بطاقة الترحيب */}
          <TiltCard className="rounded-3xl" maxTilt={2.5}>
            <div className="card-3d card-3d-secondary flex items-center gap-3.5 rounded-3xl bg-[var(--brand-secondary)] p-5 text-white">
              {agentAvatarUrl ? (
                <img
                  src={agentAvatarUrl}
                  alt={profile.full_name}
                  className="h-14 w-14 shrink-0 rounded-2xl border border-white/20 object-cover"
                />
              ) : (
                <DefaultAvatar
                  gender={agentGender}
                  size="lg"
                  className="h-14 w-14 border-white/15 bg-white/10 text-slate-200 dark:bg-white/10"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-slate-300">
                  أهلاً بك في بوابة المناديب الميدانيين
                </p>
                <h1 className="truncate text-lg font-black sm:text-xl">
                  {profile.full_name}
                </h1>
                <p className="mt-0.5 text-[11px] font-medium text-slate-300">
                  التسجيل متاح في جميع المناطق والمديريات بحرية
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadAgentData()}
                title="تحديث الإحصائيات"
                aria-label="تحديث الإحصائيات"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/12 text-white transition hover:bg-white/20 active:scale-95"
              >
                <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </TiltCard>

          {/* تنبيه لطيف عند وجود سجلات ناقصة وثائق أو مرفوضة */}
          {actionCount > 0 && (
            <button
              type="button"
              onClick={() => navigateTab('list', { filter: 'action_needed' })}
              className="card-3d flex w-full items-center justify-between gap-3 rounded-2xl border border-orange-500/40 bg-orange-500/12 p-4 text-right transition hover:bg-orange-500/18"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-600 dark:text-orange-300" />
                <div>
                  <p className="text-xs font-black text-[var(--text-primary)] sm:text-sm">
                    لديك {actionCount} {actionCount === 1 ? 'سجل يحتاج متابعة' : 'سجلات تحتاج متابعة'}
                  </p>
                  <p className="mt-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                    {stats.needs_docs > 0 ? `ناقص وثائق: ${stats.needs_docs}` : ''}
                    {stats.needs_docs > 0 && stats.rejected > 0 ? ' • ' : ''}
                    {stats.rejected > 0 ? `مرفوض: ${stats.rejected}` : ''}
                    {' — اضغط لعرض السبب وإعادة رفع الصور'}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-xl bg-orange-600 px-3 py-1.5 text-[11px] font-black text-white">
                عرض السجل
              </span>
            </button>
          )}

          {/* الصف الأول: الإجمالي / اليوم / هذا الشهر */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {[
              { label: 'إجمالي المسجّلين', value: stats.total, accent: 'text-[var(--text-primary)]' },
              { label: 'المسجّلون اليوم', value: stats.today, accent: 'text-[var(--brand-primary)] dark:text-[var(--brand-accent)]' },
              { label: 'هذا الشهر', value: stats.this_month, accent: 'text-[var(--text-primary)]' },
            ].map((item) => (
              <div
                key={item.label}
                className="card-3d rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5 text-center sm:p-4"
              >
                <span className="block text-[10px] font-bold text-[var(--text-secondary)] sm:text-xs">
                  {item.label}
                </span>
                <strong className={`mt-1 block text-2xl font-black sm:text-3xl ${item.accent}`}>
                  {item.value}
                </strong>
              </div>
            ))}
          </div>

          {/* الصف الثاني: تفصيل الحالات (أعداد فقط — بدون أي أرقام مالية) */}
          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <BarChart3 className="h-4.5 w-4.5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              <h2 className="text-sm font-black text-[var(--text-primary)]">
                تفصيل حالات التسجيلات
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => navigateTab('list', { filter: 'pending_review' })}
                className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-center transition hover:scale-[1.02]"
              >
                <span className="block text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  قيد المراجعة
                </span>
                <strong className="mt-0.5 block text-xl font-black text-amber-700 dark:text-amber-300">
                  {stats.pending_review}
                </strong>
              </button>

              <button
                type="button"
                onClick={() => navigateTab('list', { filter: 'needs_docs' })}
                className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-3 text-center transition hover:scale-[1.02]"
              >
                <span className="block text-[11px] font-bold text-orange-700 dark:text-orange-300">
                  ناقص وثائق
                </span>
                <strong className="mt-0.5 block text-xl font-black text-orange-700 dark:text-orange-300">
                  {stats.needs_docs}
                </strong>
              </button>

              <button
                type="button"
                onClick={() => navigateTab('list', { filter: 'approved' })}
                className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center transition hover:scale-[1.02]"
              >
                <span className="block text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  معتمد
                </span>
                <strong className="mt-0.5 block text-xl font-black text-emerald-700 dark:text-emerald-300">
                  {stats.approved}
                </strong>
              </button>

              <button
                type="button"
                onClick={() => navigateTab('list', { filter: 'rejected' })}
                className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-center transition hover:scale-[1.02]"
              >
                <span className="block text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  مرفوض
                </span>
                <strong className="mt-0.5 block text-xl font-black text-rose-700 dark:text-rose-300">
                  {stats.rejected}
                </strong>
              </button>
            </div>

            {(stats.suspended > 0 || (stats.inactive ?? 0) > 0) && (
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3 text-[11px] font-bold text-[var(--text-secondary)]">
                {stats.suspended > 0 && <span>سجلات موقوفة: {stats.suspended}</span>}
                {(stats.inactive ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => navigateTab('list', { filter: 'inactive' })}
                    className="underline decoration-dotted hover:text-[var(--text-primary)]"
                  >
                    سجلات خاملة: {stats.inactive}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* زر بارز لبدء تسجيل جديد */}
          <button
            type="button"
            onClick={() => navigateTab('register')}
            className="card-3d card-3d-primary flex w-full items-center justify-center gap-2 rounded-3xl bg-[var(--brand-primary)] px-6 py-4 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)] sm:text-base"
          >
            <UserPlus className="h-5 w-5" />
            <span>بدء تسجيل مقدّم خدمة جديد</span>
          </button>

          <p className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-4 py-3 text-center text-[11px] font-bold leading-5 text-[var(--text-secondary)]">
            تعرض هذه البوابة الأعداد والحالات فقط — جميع المستحقات والاتفاقات تتم خارج التطبيق عبر إدارة عون.
          </p>
        </section>
      )}

      {/* ==================== 2) تبويب «تسجيل جديد» ==================== */}
      {activeTab === 'register' && (
        <section className="space-y-4">
          {registeredSuccess ? (
            <div className="card-3d rounded-3xl border border-emerald-500/35 bg-[var(--surface-card)] p-6 text-center sm:p-8">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="mt-4 text-lg font-black text-[var(--text-primary)] sm:text-xl">
                تم تسجيل مقدّم الخدمة وإرساله للمراجعة
              </h2>
              <p className="mt-2 text-xs leading-6 text-[var(--text-secondary)] sm:text-sm">
                تم حفظ بيانات <strong className="text-[var(--text-primary)]">«{registeredSuccess.fullName}»</strong> بنجاح وإخفاء الوثائق الحساسة تلقائياً. تفعيل حسابه أو تعيين كلمة سر له يتم من قِبل إدارة عون فقط.
              </p>
              <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setRegisteredSuccess(null)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
                >
                  <UserPlus className="h-4.5 w-4.5" />
                  <span>تسجيل شخص آخر</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTab('list', { filter: 'all' })}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-5 py-3 text-sm font-black text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45"
                >
                  <ClipboardList className="h-4.5 w-4.5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
                  <span>عرض سجلّي</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)]">
                <h1 className="text-base font-black text-[var(--text-primary)] sm:text-lg">
                  تسجيل مقدّم خدمة جديد
                </h1>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  سيُربَط السجلّ تلقائياً باسمك ({profile.full_name}). لا توجد صلاحية لتعيين كلمة مرور لمقدّم الخدمة من هنا.
                </p>
              </div>

              <WorkerRegistrationForm
                mode="agent"
                agentId={profile.id}
                agentName={profile.full_name}
                onSuccess={(result) => {
                  setRegisteredSuccess({ fullName: result.fullName });
                showToast(`تم تسجيل «${result.fullName}» بنجاح وإرساله للمراجعة.`);
                  void loadAgentData();
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </>
          )}
        </section>
      )}

      {/* ==================== 3) تبويب «سجلّي» ==================== */}
      {activeTab === 'list' && (
        <section className="space-y-3.5">
          <div className="space-y-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-base font-black text-[var(--text-primary)]">
                سجلّي ({workers.length})
              </h1>
              <button
                type="button"
                onClick={() => void loadAgentData()}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالاسم أو المنطقة أو المهنة..."
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-2.5 pl-4 pr-10 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)] sm:text-sm"
              />
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { key: 'all', label: 'الكل' },
                  { key: 'pending_review', label: 'قيد المراجعة' },
                  { key: 'needs_docs', label: 'ناقص وثائق' },
                  { key: 'approved', label: 'معتمد' },
                  { key: 'rejected', label: 'مرفوض' },
                  { key: 'inactive', label: 'خامل' },
                ] as const
              ).map((chip) => {
                const active = listFilter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setListFilter(chip.key)}
                    className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                      active
                        ? 'bg-[var(--brand-primary)] text-white'
                        : 'border border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {listFilter === 'action_needed' && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-orange-500/35 bg-orange-500/10 px-3 py-2 text-[11px] font-bold text-orange-700 dark:text-orange-300">
                <span>عرض السجلات التي تحتاج متابعة (ناقص وثائق + مرفوض)</span>
                <button
                  type="button"
                  onClick={() => setListFilter('all')}
                  className="underline"
                >
                  عرض الكل
                </button>
              </div>
            )}

            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              لحماية الخصوصية، لا تظهر صور الهوية أو الأرقام البديلة أو العنوان الدقيق أو ملاحظات الإدارة الداخلية بعد الإرسال.
            </p>
          </div>

          {loadingData && workers.length === 0 ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]"
                />
              ))}
            </div>
          ) : filteredWorkers.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
              لا توجد سجلات مطابقة للبحث أو الفلتر الحالي.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredWorkers.map((w) => {
                const badge = STATUS_BADGE[w.status];
                const needsAction = w.status === 'needs_docs' || w.status === 'rejected';
                const wasResubmitted =
                  w.status === 'pending_review' && Boolean(w.docs_resubmitted_at);

                return (
                  <article
                    key={w.id}
                    className={`space-y-3 rounded-3xl border bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] ${
                      needsAction
                        ? 'border-orange-500/45 ring-1 ring-orange-500/15'
                        : 'border-[var(--border-soft)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-black text-[var(--text-primary)]">
                            {w.full_name}
                          </h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                              w.gender === 'female'
                                ? 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300'
                                : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {w.gender === 'female' ? 'أنثى' : 'ذكر'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                              w.worker_category === 'employee'
                                ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                : 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
                            }`}
                          >
                            {w.worker_category === 'employee' && <Briefcase className="h-3 w-3" />}
                            <span>{w.worker_category === 'employee' ? 'موظف رسمي' : 'حرفي يومي'}</span>
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-[var(--text-secondary)]">
                          {w.trades.length > 0 ? w.trades.join('، ') : 'غير محدد'}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-black ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
                        <span>{w.area || '—'}</span>
                      </span>
                      <span>تاريخ الإضافة: {formatArabicDate(w.created_at)}</span>
                    </div>

                    {wasResubmitted && (
                      <div className="flex items-center gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          تمت إعادة رفع الوثائق — بانتظار مراجعة الإدارة
                          {w.docs_resubmitted_at
                            ? ` (${formatArabicDate(w.docs_resubmitted_at)})`
                            : ''}
                        </span>
                      </div>
                    )}

                    {/* سبب الرفض أو الوثائق الناقصة + أزرار إعادة الرفع وواتساب */}
                    {needsAction && (
                      <div className="space-y-2.5">
                        <div
                          className={`rounded-2xl border p-3 text-xs leading-5 ${
                            w.status === 'rejected'
                              ? 'border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                              : 'border-orange-500/35 bg-orange-500/10 text-orange-800 dark:text-orange-200'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 font-black">
                            {w.status === 'rejected' ? (
                              <XCircle className="h-4 w-4 shrink-0" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 shrink-0" />
                            )}
                            <span>
                              {w.status === 'rejected'
                                ? 'سبب الرفض من فريق عون:'
                                : 'الوثائق الناقصة / المطلوب استكماله:'}
                            </span>
                          </div>
                          <p className="mt-1 font-bold">
                            {w.review_note && w.review_note.trim()
                              ? w.review_note
                              : 'يرجى التواصل مع إدارة عون لمعرفة السبب'}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {isAdminPreviewing ? (
                            <span className="inline-flex items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2.5 text-[11px] font-bold text-[var(--text-secondary)]">
                              إعادة الرفع متاحة للمندوب
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openResubmitModal(w)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--brand-primary)] px-3 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] active:scale-95"
                            >
                              <Upload className="h-4 w-4 shrink-0" />
                              <span>{w.worker_category === 'employee' ? 'إعادة رفع الوثائق' : 'إعادة رفع الصور'}</span>
                            </button>
                          )}

                          <a
                            href={buildAdminWorkerWaUrl(w)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-3 py-2.5 text-xs font-black text-white transition hover:bg-emerald-700 active:scale-95"
                          >
                            <MessageCircle className="h-4 w-4 shrink-0" />
                            <span>واتساب الإدارة</span>
                          </a>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ==================== 4) تبويب «حسابي» ==================== */}
      {activeTab === 'account' && (
        <section className="space-y-4">
          <div className="card-3d rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5">
            <div className="flex items-center gap-3.5">
              {agentAvatarUrl ? (
                <img
                  src={agentAvatarUrl}
                  alt={profile.full_name}
                  className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--border-soft)] object-cover"
                />
              ) : (
                <DefaultAvatar gender={agentGender} size="lg" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-primary-soft)] px-2.5 py-0.5 text-[10px] font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                  <ShieldCheck className="h-3 w-3" />
                  <span>{profile.role === 'admin' ? 'إدارة عون' : 'مندوب ميداني معتمد'}</span>
                </span>
                <h1 className="truncate text-lg font-black text-[var(--text-primary)]">
                  {profile.full_name}
                </h1>
                {profile.username && (
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    اسم المستخدم:{' '}
                    <span dir="ltr" className="text-[var(--text-primary)]">
                      {profile.username}
                    </span>
                  </p>
                )}
                {profile.phone && (
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    الهاتف:{' '}
                    <span dir="ltr" className="text-[var(--text-primary)]">
                      {profile.phone}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs font-bold leading-6 text-[var(--text-primary)]">
            متابعة المستحقات والاتفاقات تتم خارج التطبيق عبر إدارة عون. تغيير أو إعادة تعيين كلمة المرور يتم عن طريق الإدارة فقط.
          </div>

          {/* تبديل المظهر */}
          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)]">
            <h2 className="mb-2.5 text-sm font-black text-[var(--text-primary)]">
              المظهر (تلقائي / فاتح / داكن)
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: 'system', label: 'تلقائي', icon: Monitor },
                  { key: 'light', label: 'فاتح', icon: Sun },
                  { key: 'dark', label: 'داكن', icon: Moon },
                ] as ReadonlyArray<{ key: ThemeMode; label: string; icon: typeof Monitor }>
              ).map((opt) => {
                const Icon = opt.icon;
                const active = themeMode === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setThemeMode(opt.key)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-2xl border px-3 py-2.5 text-xs font-extrabold transition ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
                        : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* اختصار الشاشة الرئيسية + تواصل واتساب + تسجيل الخروج */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setPwaHelpOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-4 py-3 text-xs font-black text-[var(--text-primary)] shadow-[var(--shadow-card)] transition hover:border-[var(--brand-primary)]/45 sm:text-sm"
            >
              <Smartphone className="h-4.5 w-4.5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              <span>تثبيت بوابة المندوب على الشاشة الرئيسية</span>
            </button>

            <a
              href={buildAdminSupportWaUrl(profile.full_name, agentIdentifier)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700"
            >
              <MessageCircle className="h-4.5 w-4.5" />
              <span>التواصل مع إدارة عون عبر واتساب (774347612)</span>
            </a>

            <button
              type="button"
              onClick={() => void signOutAgent()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-black text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
            >
              <LogOut className="h-4.5 w-4.5" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </section>
      )}

      {/* ==================== نافذة إعادة رفع صور الوثائق الآمنة ==================== */}
      {resubmitTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="إعادة رفع صور الوثائق"
          onClick={closeResubmitModal}
        >
          <form
            onSubmit={handleSubmitResubmit}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)] sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                  <IdCard className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                    إعادة رفع صور الوثائق
                  </h2>
                  <p className="text-[11px] font-bold text-[var(--text-secondary)]">
                    {resubmitTarget.full_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={resubmitBusy}
                onClick={closeResubmitModal}
                aria-label="إغلاق"
                className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {resubmitTarget.review_note && (
              <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-3 text-[11px] font-bold leading-5 text-orange-800 dark:text-orange-200">
                الملاحظة: {resubmitTarget.review_note}
              </div>
            )}

            <p className="text-[11px] font-medium leading-5 text-[var(--text-secondary)]">
              حفاظاً على الخصوصية لا تُعرض الصور السابقة. يمكنك استبدال صورة وجه واحد فقط عند البقاء على نفس نوع الوثيقة، أو التبديل إلى نوع وثيقة آخر ورفع صورها الجديدة.
            </p>

            {/* اختيار نوع الوثيقة */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleResubmitDocTypeChange('national_id')}
                className={`rounded-2xl border px-3 py-2.5 text-xs font-extrabold transition ${
                  resubmitDocType === 'national_id'
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                    : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
                }`}
              >
                بطاقة شخصية
              </button>
              <button
                type="button"
                onClick={() => handleResubmitDocTypeChange('passport')}
                className={`rounded-2xl border px-3 py-2.5 text-xs font-extrabold transition ${
                  resubmitDocType === 'passport'
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                    : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
                }`}
              >
                جواز سفر
              </button>
            </div>

            <input
              ref={frontInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleResubmitFile(e.target.files?.[0], 'front')}
              className="hidden"
            />
            <input
              ref={backInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleResubmitFile(e.target.files?.[0], 'back')}
              className="hidden"
            />

            <div
              className={`grid gap-3 ${
                resubmitDocType === 'national_id' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {/* الأمامية / صفحة الجواز */}
              <div className="rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 text-center">
                {resubmitFront ? (
                  <div className="relative overflow-hidden rounded-xl">
                    <img
                      src={resubmitFront}
                      alt="الصورة الجديدة المختارة"
                      className="h-32 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setResubmitFront(null)}
                      className="absolute left-2 top-2 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-bold text-white"
                    >
                      إزالة
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => frontInputRef.current?.click()}
                    className="flex w-full flex-col items-center gap-1.5 py-4 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {resubmitCompressing === 'front' ? (
                      <Loader2 className="h-5 w-5 animate-spin text-[var(--brand-accent)]" />
                    ) : (
                      <Camera className="h-5 w-5 text-[var(--brand-accent)]" />
                    )}
                    <span>
                      {resubmitDocType === 'passport'
                        ? 'صورة صفحة البيانات بالجواز'
                        : resubmitDocType !== resubmitTarget.id_doc_type
                          ? 'البطاقة الأمامية (إجباري)'
                          : 'استبدال البطاقة الأمامية (اختياري)'}
                    </span>
                  </button>
                )}
              </div>

              {/* الخلفية للبطاقة فقط */}
              {resubmitDocType === 'national_id' && (
                <div className="rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 text-center">
                  {resubmitBack ? (
                    <div className="relative overflow-hidden rounded-xl">
                      <img
                        src={resubmitBack}
                        alt="الصورة الخلفية الجديدة"
                        className="h-32 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setResubmitBack(null)}
                        className="absolute left-2 top-2 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-bold text-white"
                      >
                        إزالة
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => backInputRef.current?.click()}
                      className="flex w-full flex-col items-center gap-1.5 py-4 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {resubmitCompressing === 'back' ? (
                        <Loader2 className="h-5 w-5 animate-spin text-[var(--brand-accent)]" />
                      ) : (
                        <Camera className="h-5 w-5 text-[var(--brand-accent)]" />
                      )}
                      <span>
                        {resubmitDocType !== resubmitTarget.id_doc_type
                          ? 'البطاقة الخلفية (إجباري)'
                          : 'استبدال البطاقة الخلفية (اختياري)'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* خيارات اختيارية للموظف الرسمي: تحديث السيرة الذاتية / الشهادات / البيان الرقمي */}
            {resubmitTarget.worker_category === 'employee' && (
              <div className="space-y-3 rounded-2xl border border-indigo-500/30 bg-indigo-500/6 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-black text-indigo-700 dark:text-indigo-300">
                  <FileText className="h-4 w-4" />
                  <span>تحديث السيرة الذاتية أو الشهادات (اختياري)</span>
                </div>
                <p className="text-[10px] font-medium leading-4 text-[var(--text-secondary)]">
                  لا تُعرض الملفات السابقة أو الراتب المتوقع حفاظاً على الخصوصية. يمكنك رفع ملف CV جديد أو شهادات أو تعبئة البيان الرقمي.
                </p>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: 'pdf', label: 'ملف PDF' },
                      { key: 'form', label: 'بيان رقمي' },
                      { key: 'both', label: 'الاثنان' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setResubmitCvMode(opt.key)}
                      className={`rounded-xl border px-2 py-1.5 text-[10px] font-black transition ${
                        resubmitCvMode === opt.key
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {(resubmitCvMode === 'pdf' || resubmitCvMode === 'both') && (
                  <div>
                    <input
                      ref={cvInputRef}
                      type="file"
                      accept="application/pdf"
                      onChange={(e) => handleResubmitCvFile(e.target.files?.[0])}
                      className="hidden"
                    />
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-[11px] font-bold">
                      <span className="truncate">
                        {resubmitCvFile ? resubmitCvFile.name : 'إرفاق ملف CV (PDF فقط — 5MB)'}
                      </span>
                      <div className="flex shrink-0 gap-1">
                        {resubmitCvFile && (
                          <button
                            type="button"
                            onClick={() => setResubmitCvFile(null)}
                            className="rounded-lg bg-rose-500/15 px-2 py-1 text-[10px] font-black text-rose-600"
                          >
                            إزالة
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => cvInputRef.current?.click()}
                          className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[10px] font-black text-white"
                        >
                          اختيار
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {(resubmitCvMode === 'form' || resubmitCvMode === 'both') && (
                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      value={resubmitCvSummary}
                      onChange={(e) => setResubmitCvSummary(e.target.value)}
                      placeholder="ملخص مهني جديد (بدون أرقام أو إيميلات أو روابط)..."
                      className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-[11px] outline-none focus:border-indigo-500"
                    />
                    <textarea
                      rows={2}
                      value={resubmitCvExperiences}
                      onChange={(e) => setResubmitCvExperiences(e.target.value)}
                      placeholder="الخبرات العملية (سطر لكل خبرة)..."
                      className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-[11px] outline-none focus:border-indigo-500"
                    />
                    <textarea
                      rows={2}
                      value={resubmitCvCourses}
                      onChange={(e) => setResubmitCvCourses(e.target.value)}
                      placeholder="الدورات التدريبية (سطر لكل دورة)..."
                      className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-[11px] outline-none focus:border-indigo-500"
                    />
                    <input
                      type="text"
                      value={resubmitCvLanguages}
                      onChange={(e) => setResubmitCvLanguages(e.target.value)}
                      placeholder="اللغات (مفصولة بفاصلة)..."
                      className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-[11px] outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                <div className="space-y-1.5 border-t border-[var(--border-soft)] pt-2">
                  <input
                    ref={certInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => handleResubmitCertFile(e.target.files?.[0])}
                    className="hidden"
                  />
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span>شهادات ومؤهلات جديدة ({resubmitCertFiles.length}/4)</span>
                    {resubmitCertFiles.length < 4 && (
                      <button
                        type="button"
                        onClick={() => certInputRef.current?.click()}
                        className="rounded-lg border border-indigo-500/40 bg-[var(--surface-card)] px-2.5 py-1 text-[10px] font-black text-indigo-700 dark:text-indigo-300"
                      >
                        + إضافة شهادة
                      </button>
                    )}
                  </div>
                  {resubmitCertFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-card)] px-2.5 py-1.5 text-[10px] font-bold"
                    >
                      <span className="truncate">{file.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setResubmitCertFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-600"
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {resubmitError && (
              <div
                role="alert"
                className="rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--brand-emergency)]"
              >
                {resubmitError}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={resubmitBusy || resubmitCompressing !== null}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 sm:text-sm"
              >
                {resubmitBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>جاري الرفع والإرسال...</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    <span>إرسال الصور الجديدة للمراجعة</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={resubmitBusy}
                onClick={closeResubmitModal}
                className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-4 py-3 text-xs font-bold text-[var(--text-primary)]"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      <AgentPwaShortcutModal
        open={pwaHelpOpen}
        onClose={() => setPwaHelpOpen(false)}
      />
    </div>
  );
}
