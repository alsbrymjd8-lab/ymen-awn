import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Ban,
  Briefcase,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  PhoneCall,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { DefaultAvatar } from '../DefaultAvatar';
import { dataAdapter } from '../../services/dataService';
import { useAppFeedback } from '../../context/app-feedback-context';
import type {
  District,
  EmployeeAvailabilityStatus,
  Governorate,
  Trade,
  WorkerCategory,
  WorkerRecord,
  WorkerStatusV2,
  WorkerWarningRecord,
} from '../../types';
import { formatYerAmount } from '../../utils/adminFinance';
import { setAdminPreviewSession } from '../../utils/adminPreviewSession';
import { normalizeArabic } from '../../utils/arabicSearch';
import { MAX_ACTIVE_WORKER_WARNINGS_BEFORE_SUSPEND } from '../../utils/constants';
import { buildWhatsAppUrl } from '../../utils/phone';

export type ProfilesFilterKey =
  | 'all'
  | 'pending_review'
  | 'resubmitted'
  | 'needs_docs'
  | 'updates'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'inactive'
  | 'reactivation_requested';

const STATUS_BADGE: Record<WorkerStatusV2, { label: string; cls: string }> = {
  pending_review: {
    label: 'قيد المراجعة',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  needs_docs: {
    label: 'ناقص وثائق',
    cls: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
  approved: {
    label: 'معتمد',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  rejected: {
    label: 'مرفوض',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  suspended: {
    label: 'موقوف',
    cls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  },
  inactive: {
    label: 'خامل',
    cls: 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300',
  },
};

const QUICK_REVIEW_NOTES = [
  'صورة البطاقة الأمامية غير واضحة',
  'صورة البطاقة الخلفية ناقصة/غير واضحة',
  'صورة الجواز غير واضحة',
  'الوثيقة غير مطابقة',
] as const;

const PROFILE_CHIPS: ReadonlyArray<{ key: ProfilesFilterKey; label: string }> = [
  { key: 'all', label: 'الكل' },
  { key: 'pending_review', label: 'قيد المراجعة' },
  { key: 'resubmitted', label: 'أُعيد رفع وثائقها' },
  { key: 'needs_docs', label: 'ناقص وثائق' },
  { key: 'updates', label: 'تحديثات ملف' },
  { key: 'approved', label: 'معتمد' },
  { key: 'rejected', label: 'مرفوض' },
  { key: 'suspended', label: 'موقوف' },
  { key: 'inactive', label: 'خامل' },
  { key: 'reactivation_requested', label: 'طلبات إعادة تفعيل' },
];

const WORK_SCHEDULE_LABEL: Record<string, string> = {
  full_time: 'دوام كامل',
  part_time: 'دوام جزئي',
  both: 'دوام كامل أو جزئي',
};

interface WorkersTabProps {
  workers: WorkerRecord[];
  trades: Trade[];
  governorates: Governorate[];
  districts: District[];
  activeFilter: ProfilesFilterKey;
  onActiveFilterChange: (next: ProfilesFilterKey) => void;
  onRefresh: (opts?: { silent?: boolean }) => Promise<void>;
  onPatchWorker?: (workerId: string, patch: Partial<WorkerRecord>) => void;
  onPreviewImage: (src: string, title: string) => void;
}

export function WorkersTab({
  workers,
  trades,
  governorates,
  districts,
  activeFilter,
  onActiveFilterChange,
  onRefresh,
  onPatchWorker,
  onPreviewImage,
}: WorkersTabProps) {
  const navigate = useNavigate();
  const [categoryTab, setCategoryTab] = useState<WorkerCategory>('craftsman');
  const [searchQuery, setSearchQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  // إدارة الإنذارات داخل نافذة المعاينة
  const [workerWarnings, setWorkerWarnings] = useState<WorkerWarningRecord[]>([]);
  const [loadingWarnings, setLoadingWarnings] = useState(false);
  const [warningReason, setWarningReason] = useState('');
  const [warningDeduction, setWarningDeduction] = useState('0');
  const [warningBusy, setWarningBusy] = useState(false);

  const [tradeFilter, setTradeFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'self' | agentId

  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const { showAlert, showToast } = useAppFeedback();
  const setToast = useCallback(
    (msg: string) => {
      if (!msg) return;
      const isErr =
        !/[\u0600-\u06FF]/.test(msg) ||
        /تعذّر|يرجى|فشل|حدث خطأ|غير صحيح|غير مفعّل|غير مسموح|ممنوع|لا يمكن|صلاحية/.test(
          msg
        );
      if (isErr) showAlert(msg);
      else showToast(msg);
    },
    [showAlert, showToast]
  );
  const [signedMediaUrls, setSignedMediaUrls] = useState<Record<string, string>>({});

  // نافذة «معاينة» التفاصيل الكاملة (البطاقات الثلاث المفصولة)
  const [previewWorkerId, setPreviewWorkerId] = useState<string | null>(null);
  const previewWorker = useMemo(
    () => (previewWorkerId ? workers.find((w) => w.id === previewWorkerId) ?? null : null),
    [workers, previewWorkerId]
  );

  // نافذة تأكيد التفعيل السريع
  const [activateModal, setActivateModal] = useState<WorkerRecord | null>(null);

  // نافذة تأكيد الإيقاف المؤقت
  const [suspendModal, setSuspendModal] = useState<WorkerRecord | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendTarget, setSuspendTarget] = useState<'admin_notes' | 'review_note'>('admin_notes');

  // نافذة سبب الرفض / الوثائق الناقصة (review_note — منفصل عن admin_notes)
  const [reviewModal, setReviewModal] = useState<{
    worker: WorkerRecord;
    targetStatus: 'needs_docs' | 'rejected';
  } | null>(null);
  const [reviewNoteDraft, setReviewNoteDraft] = useState('');

  // نافذة إدارة / إنشاء / إعادة تعيين كلمة سر مقدّم الخدمة (إدارة فقط)
  const [workerPassModal, setWorkerPassModal] = useState<WorkerRecord | null>(null);
  const [workerManualPass, setWorkerManualPass] = useState('');
  const [workerPassError, setWorkerPassErrorRaw] = useState('');
  const setWorkerPassError = useCallback(
    (msg: string) => {
      setWorkerPassErrorRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );

  // نافذة عرض كلمة السر المؤقتة لمرة واحدة
  const [tempCreds, setTempCreds] = useState<{
    workerName: string;
    phone: string;
    password: string;
  } | null>(null);

  // تحميل Signed URLs للصور الشخصية ومعارض الأعمال فقط (صور الهوية تفتح عند الطلب)
  const mediaPathsKey = useMemo(() => {
    const paths = new Set<string>();
    for (const w of workers) {
      if (w.avatar_path) paths.add(w.avatar_path);
      for (const p of w.work_photo_paths ?? []) {
        if (p) paths.add(p);
      }
    }
    return Array.from(paths).sort().join('|');
  }, [workers]);

  useEffect(() => {
    const paths = mediaPathsKey ? mediaPathsKey.split('|') : [];
    const missing = paths.filter((p) => !signedMediaUrls[p]);
    if (missing.length === 0) return;

    let active = true;
    Promise.all(
      missing.map(async (path) => {
        const url = await dataAdapter.getSignedFileUrl('worker-docs', path, 600);
        return [path, url] as const;
      })
    )
      .then((entries) => {
        if (!active) return;
        const updates: Record<string, string> = {};
        for (const [path, url] of entries) {
          if (url) updates[path] = url;
        }
        if (Object.keys(updates).length > 0) {
          setSignedMediaUrls((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {
        // ignore transient preview errors
      });

    return () => {
      active = false;
    };
  }, [mediaPathsKey, signedMediaUrls]);

  const tradeMap = useMemo(() => new Map(trades.map((t) => [t.id, t.name])), [trades]);
  const govMap = useMemo(() => new Map(governorates.map((g) => [g.id, g.name])), [governorates]);
  const distMap = useMemo(() => new Map(districts.map((d) => [d.id, d.name])), [districts]);

  const agentOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const w of workers) {
      if (w.registered_by_agent_id) {
        map.set(w.registered_by_agent_id, w.registered_by_agent_name || 'مندوب');
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [workers]);

  const scopedWorkers = useMemo(
    () => workers.filter((w) => (w.worker_category ?? 'craftsman') === categoryTab),
    [workers, categoryTab]
  );

  const craftsmanCount = useMemo(
    () => workers.filter((w) => (w.worker_category ?? 'craftsman') === 'craftsman').length,
    [workers]
  );
  const employeeCount = useMemo(
    () => workers.filter((w) => w.worker_category === 'employee').length,
    [workers]
  );

  const chipCounts = useMemo(() => {
    const counts: Record<ProfilesFilterKey, number> = {
      all: scopedWorkers.length,
      pending_review: 0,
      resubmitted: 0,
      needs_docs: 0,
      updates: 0,
      approved: 0,
      rejected: 0,
      suspended: 0,
      inactive: 0,
      reactivation_requested: 0,
    };
    for (const w of scopedWorkers) {
      counts[w.status] += 1;
      if (w.status === 'pending_review' && w.docs_resubmitted_at) counts.resubmitted += 1;
      if (w.profile_update_needs_review) counts.updates += 1;
      if (w.reactivation_requested_at) counts.reactivation_requested += 1;
    }
    return counts;
  }, [scopedWorkers]);

  const activeSecondaryFilterCount =
    Number(Boolean(tradeFilter)) +
    Number(Boolean(districtFilter)) +
    Number(genderFilter !== 'all') +
    Number(availabilityFilter !== 'all') +
    Number(sourceFilter !== 'all');

  const filteredWorkers = useMemo(() => {
    const q = normalizeArabic(searchQuery.trim());
    return scopedWorkers.filter((w) => {
      if (activeFilter === 'resubmitted') {
        if (!(w.status === 'pending_review' && Boolean(w.docs_resubmitted_at))) return false;
      } else if (activeFilter === 'updates') {
        if (!w.profile_update_needs_review) return false;
      } else if (activeFilter === 'reactivation_requested') {
        if (!w.reactivation_requested_at) return false;
      } else if (activeFilter !== 'all' && w.status !== activeFilter) {
        return false;
      }

      if (tradeFilter && !w.trade_ids.includes(tradeFilter)) return false;
      if (districtFilter && w.district_id !== districtFilter) return false;
      if (genderFilter !== 'all' && (w.gender ?? 'male') !== genderFilter) return false;
      if (availabilityFilter === 'yes' && !w.is_available_today) return false;
      if (availabilityFilter === 'no' && w.is_available_today) return false;
      if (sourceFilter === 'self' && w.registered_by_agent_id) return false;
      if (sourceFilter !== 'all' && sourceFilter !== 'self' && w.registered_by_agent_id !== sourceFilter) {
        return false;
      }

      if (q) {
        const tradeNames = [
          ...w.trade_ids.map((id) => tradeMap.get(id) ?? ''),
          ...(w.trades_custom ?? []),
        ].join(' ');
        const hay = normalizeArabic(
          `${w.full_name} ${w.phone} ${w.home_origin ?? ''} ${w.employee_code ?? ''} ${w.job_title ?? ''} ${tradeNames}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    scopedWorkers,
    activeFilter,
    tradeFilter,
    districtFilter,
    genderFilter,
    availabilityFilter,
    sourceFilter,
    searchQuery,
    tradeMap,
  ]);

  // تحميل الإنذارات تلقائياً عند فتح معاينة حرفي يومي
  const previewIsDailyCraftsman = Boolean(
    previewWorker && previewWorker.worker_category !== 'employee'
  );
  useEffect(() => {
    if (!previewWorkerId || !previewIsDailyCraftsman) return;
    let active = true;
    dataAdapter
      .adminListWorkerWarnings(previewWorkerId)
      .then((list) => {
        if (active) setWorkerWarnings(list);
      })
      .catch(() => {
        if (active) setWorkerWarnings([]);
      })
      .finally(() => {
        if (active) setLoadingWarnings(false);
      });
    return () => {
      active = false;
    };
  }, [previewWorkerId, previewIsDailyCraftsman]);

  const openSignedDoc = async (path: string | null, title: string) => {
    if (!path) return;
    const url = await dataAdapter.getSignedFileUrl('worker-docs', path, 600);
    if (!url) {
      setToast('تعذّر جلب الرابط المؤقت للملف.');
      return;
    }
    if (path.toLowerCase().endsWith('.pdf')) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      onPreviewImage(url, title);
    }
  };

  const notifyWorkerSafely = (workerId: string, title: string, body: string) => {
    void (async () => {
      try {
        await dataAdapter.createNotification({ worker_id: workerId, title, body });
      } catch (err) {
        console.warn('[Awn Worker Notify] createNotification failed:', err);
      }
      try {
        await dataAdapter.sendWorkerPush({ worker_id: workerId, title, body });
      } catch (err) {
        console.warn('[Awn Worker Notify] sendWorkerPush failed:', err);
      }
    })();
  };

  const handleConvertMode = async (worker: WorkerRecord, newMode: 'with_dashboard' | 'no_dashboard') => {
    if (newMode === 'no_dashboard') {
      const ok = window.confirm(
        'سيتم تحويل الحساب إلى «بدون لوحة تحكم» وتفعيل وضع القراءة فقط (is_read_only_mode = true). هل تريد المتابعة؟'
      );
      if (!ok) return;
    }
    setBusyId(worker.id);
    setToast('');
    try {
      await dataAdapter.adminConvertWorkerProfileMode(worker.id, newMode);
      onPatchWorker?.(worker.id, {
        profile_mode: newMode,
        is_read_only_mode: newMode === 'no_dashboard',
      });
      notifyWorkerSafely(
        worker.id,
        newMode === 'with_dashboard'
          ? 'تم تفعيل لوحة التحكم لحسابك'
          : 'تم تحويل حسابك إلى وضع القراءة فقط',
        newMode === 'with_dashboard'
          ? 'أصبحت لوحة تحكم مقدّم الخدمة متاحة لك بالكامل في منصة عون.'
          : 'تم تحويل حسابك إلى وضع القراءة فقط؛ التنسيق والطلبات تتم عبر فريق عون.'
      );
      setToast(
        newMode === 'with_dashboard'
          ? 'تمت ترقية الملف إلى «بلوحة تحكم (with_dashboard)».'
          : 'تم التحويل العكسي إلى «بدون لوحة تحكم» وتفعيل وضع القراءة فقط.'
      );
      void onRefresh({ silent: true });
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'تعذّر تحويل نوع الملف.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddWarning = async (e: React.FormEvent, worker: WorkerRecord) => {
    e.preventDefault();
    const reason = warningReason.trim();
    if (!reason) {
      setToast('يرجى كتابة سبب الإنذار.');
      return;
    }
    const ded = Number(warningDeduction);
    setWarningBusy(true);
    try {
      const res = await dataAdapter.adminAddWorkerWarning({
        worker_id: worker.id,
        reason,
        deduction_amount: Number.isFinite(ded) && ded > 0 ? ded : 0,
      });
      setWarningReason('');
      setWarningDeduction('0');
      setWorkerWarnings((prev) => [res.warning, ...prev]);
      notifyWorkerSafely(
        worker.id,
        `تم تسجيل إنذار جديد (${res.warnings_count}/${MAX_ACTIVE_WORKER_WARNINGS_BEFORE_SUSPEND})`,
        res.warnings_count >= MAX_ACTIVE_WORKER_WARNINGS_BEFORE_SUSPEND
          ? `السبب: ${reason} — تم إيقاف الحساب تلقائياً لحين مراجعة الإدارة.`
          : `السبب: ${reason}`
      );
      setToast(
        res.warnings_count >= MAX_ACTIVE_WORKER_WARNINGS_BEFORE_SUSPEND
          ? `تم تسجيل الإنذار (${res.warnings_count}/3) وإيقاف الحساب تلقائياً (suspended).`
          : `تم تسجيل الإنذار (${res.warnings_count}/3).`
      );
      onPatchWorker?.(worker.id, {
        warnings_count: res.warnings_count,
        ...(res.warnings_count >= MAX_ACTIVE_WORKER_WARNINGS_BEFORE_SUSPEND
          ? { status: 'suspended' }
          : {}),
      });
      void onRefresh({ silent: true });
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'تعذّر تسجيل الإنذار.');
    } finally {
      setWarningBusy(false);
    }
  };

  const handleResolveWarning = async (warningId: string) => {
    setWarningBusy(true);
    try {
      const res = await dataAdapter.adminResolveWorkerWarning(warningId);
      setWorkerWarnings((prev) =>
        prev.map((w) => (w.id === warningId ? res.warning : w))
      );
      notifyWorkerSafely(
        res.warning.worker_id,
        'تمت تسوية إنذار على حسابك',
        `تم حل وإلغاء أحد الإنذارات المسجلة على حسابك (العدّاد النشط الآن: ${res.warnings_count}/${MAX_ACTIVE_WORKER_WARNINGS_BEFORE_SUSPEND}).`
      );
      setToast(
        `تم حل/إلغاء الإنذار يدوياً (العدّاد النشط: ${res.warnings_count}/3). إعادة التفعيل قرار يدوي للإدارة.`
      );
      void onRefresh({ silent: true });
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'تعذّر حل الإنذار.');
    } finally {
      setWarningBusy(false);
    }
  };

  const handleIncrementNoResponse = async (worker: WorkerRecord) => {
    setBusyId(worker.id);
    try {
      const res = await dataAdapter.adminIncrementWorkerNoResponse(worker.id);
      onPatchWorker?.(worker.id, {
        no_response_count: res.no_response_count,
        status: res.status,
      });
      if (res.status === 'inactive') {
        notifyWorkerSafely(
          worker.id,
          'تم تحويل حسابك إلى خامل',
          'بسبب عدم الاستجابة، تم تحويل حسابك إلى خامل. يمكنك طلب إعادة التفعيل من لوحتك عند الاستعداد.'
        );
      }
      setToast(
        res.status === 'inactive'
          ? `تم تسجيل عدم رد (${res.no_response_count}/${res.threshold}) وتحويل الحساب إلى «خامل (inactive)».`
          : `تم تسجيل عدم رد (${res.no_response_count}/${res.threshold}).`
      );
      void onRefresh({ silent: true });
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'تعذّر تحديث عداد عدم الرد.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetNoResponse = async (worker: WorkerRecord) => {
    setBusyId(worker.id);
    try {
      await dataAdapter.adminResetWorkerNoResponse(worker.id);
      onPatchWorker?.(worker.id, {
        no_response_count: 0,
        status: 'approved',
        reactivation_requested_at: null,
      });
      notifyWorkerSafely(
        worker.id,
        'تمت إعادة تفعيل حسابك',
        'تم تصفير عدّاد عدم الرد وإعادة تفعيل حسابك لاستقبال الطلبات في منصة عون.'
      );
      setToast('تم تصفير عدّاد عدم الرد وإعادة تفعيل الحساب.');
      void onRefresh({ silent: true });
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'تعذّر تصفير العداد.');
    } finally {
      setBusyId(null);
    }
  };

  const updateWorker = async (
    workerId: string,
    patch: Parameters<typeof dataAdapter.adminUpdateWorker>[1],
    doneText: string
  ) => {
    setBusyId(workerId);
    try {
      await dataAdapter.adminUpdateWorker(workerId, patch);
      onPatchWorker?.(workerId, {
        ...patch,
        ...(patch.status === 'approved' ? { reactivation_requested_at: null } : {}),
      });
      setToast(doneText);
      void onRefresh({ silent: true });
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'تعذّر تحديث مقدّم الخدمة.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEnterWorkerAccount = (worker: WorkerRecord) => {
    const queueIds = filteredWorkers.map((w) => w.id);
    setAdminPreviewSession(worker.id, queueIds.length > 0 ? queueIds : [worker.id]);
    navigate('/worker?tab=orders');
  };

  const handleCopyPhone = (rawPhone: string) => {
    void navigator.clipboard?.writeText(rawPhone);
    setToast(`تم نسخ رقم الهاتف: ${rawPhone}`);
  };

  const openReviewModal = (worker: WorkerRecord, targetStatus: 'needs_docs' | 'rejected') => {
    setReviewModal({ worker, targetStatus });
    setReviewNoteDraft(worker.review_note ?? '');
  };

  const handleConfirmReviewStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal) return;
    const { worker, targetStatus } = reviewModal;
    const note = reviewNoteDraft.trim() || null;
    await updateWorker(
      worker.id,
      {
        status: targetStatus,
        review_note: note,
      },
      targetStatus === 'needs_docs'
        ? 'تم تحويل السجل إلى «ناقص وثائق / يحتاج استكمال» وإرسال الملاحظة للمندوب.'
        : 'تم رفض السجل وحفظ سبب الرفض الظاهر للمندوب.'
    );
    notifyWorkerSafely(
      worker.id,
      targetStatus === 'needs_docs' ? 'ملفك يحتاج استكمال وثائق' : 'تم تحديث حالة طلب الانضمام',
      targetStatus === 'needs_docs'
        ? note || 'يرجى استكمال الوثائق المطلوبة والتواصل مع فريق عون.'
        : note || 'تم تحديث حالة طلبك من إدارة عون.'
    );
    setReviewModal(null);
    setReviewNoteDraft('');
  };

  const openSuspendModal = (worker: WorkerRecord) => {
    setSuspendModal(worker);
    setSuspendReason('');
    setSuspendTarget('admin_notes');
  };

  const handleConfirmSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendModal) return;
    const reason = suspendReason.trim();
    const patch: Parameters<typeof dataAdapter.adminUpdateWorker>[1] = {
      status: 'suspended',
    };
    if (reason) {
      if (suspendTarget === 'review_note') {
        patch.review_note = reason;
      } else {
        patch.admin_notes = suspendModal.admin_notes
          ? `${suspendModal.admin_notes} | سبب الإيقاف: ${reason}`
          : `سبب الإيقاف: ${reason}`;
      }
    }
    await updateWorker(suspendModal.id, patch, 'تم إيقاف حساب مقدّم الخدمة مؤقتاً.');
    notifyWorkerSafely(
      suspendModal.id,
      'تم إيقاف حسابك مؤقتاً',
      reason ? `السبب: ${reason}` : 'تم إيقاف حسابك مؤقتاً من إدارة عون.'
    );
    setSuspendModal(null);
    setSuspendReason('');
  };

  const handleConfirmQuickActivate = async () => {
    if (!activateModal) return;
    await updateWorker(
      activateModal.id,
      { status: 'approved', review_note: null },
      `تم تفعيل واعتماد حساب «${activateModal.full_name}».`
    );
    notifyWorkerSafely(
      activateModal.id,
      'تم اعتماد وتفعيل حسابك',
      'تمت مراجعة ملفك واعتماد حسابك في منصة عون. يمكنك الآن استقبال الطلبات.'
    );
    setActivateModal(null);
  };

  const openWorkerPasswordModal = (worker: WorkerRecord) => {
    setWorkerPassModal(worker);
    setWorkerManualPass('');
    setWorkerPassError('');
  };

  const handleWorkerRandomPassword = async (worker: WorkerRecord) => {
    setBusyId(worker.id);
    setWorkerPassError('');
    setToast('');
    try {
      const result = worker.auth_user_id
        ? await dataAdapter.adminManageUser({
            action: 'reset_random_password',
            user_id: worker.auth_user_id,
          })
        : await dataAdapter.adminManageUser({
            action: 'create_account',
            role: 'worker',
            full_name: worker.full_name,
            phone: worker.phone,
            gender: worker.gender === 'female' ? 'female' : 'male',
            worker_id: worker.id,
          });

      if (!result.ok || !result.temp_password) {
        setWorkerPassError(result.message ?? 'تعذّر توليد كلمة سر مؤقتة.');
        return;
      }

      if (!worker.auth_user_id) {
        onPatchWorker?.(worker.id, {
          auth_user_id: result.user_id ?? worker.auth_user_id,
          profile_mode: 'with_dashboard',
          is_read_only_mode: false,
        });
      }

      setWorkerPassModal(null);
      setTempCreds({
        workerName: worker.full_name,
        phone: worker.phone,
        password: result.temp_password,
      });
      void onRefresh({ silent: true });
    } catch (err) {
      setWorkerPassError(err instanceof Error ? err.message : 'حدث خطأ أثناء إعادة التعيين.');
    } finally {
      setBusyId(null);
    }
  };

  const handleWorkerManualPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerPassModal) return;
    setWorkerPassError('');
    if (workerManualPass.length < 6 || !workerManualPass.trim()) {
      setWorkerPassError('كلمة السر يجب أن تكون 6 خانات على الأقل.');
      return;
    }

    const worker = workerPassModal;
    setBusyId(worker.id);
    try {
      const result = worker.auth_user_id
        ? await dataAdapter.adminManageUser({
            action: 'set_password',
            user_id: worker.auth_user_id,
            new_password: workerManualPass,
          })
        : await dataAdapter.adminManageUser({
            action: 'create_account',
            role: 'worker',
            full_name: worker.full_name,
            phone: worker.phone,
            gender: worker.gender === 'female' ? 'female' : 'male',
            password: workerManualPass,
            worker_id: worker.id,
          });

      if (!result.ok) {
        setWorkerPassError(result.message ?? 'تعذّر حفظ كلمة السر.');
        return;
      }

      if (!worker.auth_user_id) {
        onPatchWorker?.(worker.id, {
          auth_user_id: result.user_id ?? worker.auth_user_id,
          profile_mode: 'with_dashboard',
          is_read_only_mode: false,
        });
      }

      const savedPass = workerManualPass;
      setWorkerPassModal(null);
      setWorkerManualPass('');
      setTempCreds({
        workerName: worker.full_name,
        phone: worker.phone,
        password: savedPass,
      });
      setToast(
        worker.auth_user_id
          ? 'تم تحديث كلمة سر مقدّم الخدمة بنجاح.'
          : 'تم إنشاء حساب دخول لمقدّم الخدمة بنجاح.'
      );
      void onRefresh({ silent: true });
    } catch (err) {
      setWorkerPassError(err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ كلمة السر.');
    } finally {
      setBusyId(null);
    }
  };

  const renderPreviewDetailModalContent = (worker: WorkerRecord) => {
    const badge = STATUS_BADGE[worker.status];
    const tradeLabels = [
      ...worker.trade_ids.map((id) => tradeMap.get(id)).filter(Boolean),
      ...worker.trades_custom,
    ];
    const area = [
      govMap.get(worker.governorate_id),
      worker.district_id ? distMap.get(worker.district_id) : worker.custom_area_text,
    ]
      .filter(Boolean)
      .join(' — ');
    const noteValue =
      notesDraft[worker.id] !== undefined
        ? notesDraft[worker.id]
        : worker.admin_notes ?? '';
    const workerGender = worker.gender === 'female' ? 'female' : 'male';
    const avatarSignedUrl = worker.avatar_path
      ? signedMediaUrls[worker.avatar_path] ?? null
      : null;

    return (
      <div className="space-y-3 text-xs">
        {/* البطاقة 1: الملف المهني */}
        <section className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)]/65 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[var(--text-primary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              <span>1) الملف المهني (للمراجعة والتقييم)</span>
            </span>
            <span className="rounded-xl bg-[var(--surface-muted)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
              {worker.registered_by_agent_name
                ? `المصدر: مندوب — ${worker.registered_by_agent_name}`
                : 'المصدر: تسجيل ذاتي'}
            </span>
          </div>

          <div className="flex items-start gap-3">
            {avatarSignedUrl ? (
              <button
                type="button"
                onClick={() =>
                  onPreviewImage(avatarSignedUrl, `الصورة الشخصية — ${worker.full_name}`)
                }
                className="shrink-0 overflow-hidden rounded-full border border-[var(--border-soft)] shadow-xs"
              >
                <img
                  src={avatarSignedUrl}
                  alt={worker.full_name}
                  className="h-16 w-16 object-cover"
                />
              </button>
            ) : (
              <DefaultAvatar gender={workerGender} size="lg" className="!rounded-full" />
            )}

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                  {worker.full_name}
                </h3>
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${badge.cls}`}>
                  {badge.label}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                    workerGender === 'female'
                      ? 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300'
                      : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  {workerGender === 'female' ? 'أنثى' : 'ذكر'}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    worker.is_available_today
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                  }`}
                >
                  {worker.is_available_today ? 'متاح اليوم' : 'مشغول'}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                خبرة {worker.experience_years} سنوات • المكتملة: {worker.completed_orders_count} • التقييم:{' '}
                {Number(worker.avg_rating || 0).toFixed(1)}
              </p>
              {worker.bio ? (
                <p className="rounded-xl bg-[var(--surface-card)] px-3 py-2 text-xs leading-5 text-[var(--text-primary)]">
                  {worker.bio}
                </p>
              ) : (
                <p className="text-[11px] italic text-[var(--text-secondary)]">
                  لا توجد نبذة مهنية مضافة بعد.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {tradeLabels.length > 0 ? (
              tradeLabels.map((label, idx) => (
                <span
                  key={`${worker.id}-trade-${idx}`}
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)]"
                >
                  {label}
                </span>
              ))
            ) : (
              <span className="text-[11px] text-[var(--text-secondary)]">غير محدد</span>
            )}
          </div>

          {worker.work_photo_paths.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                معرض صور الأعمال ({worker.work_photo_paths.length}/6 — اضغط للتكبير)
              </span>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {worker.work_photo_paths.map((p, idx) => {
                  const thumbUrl = signedMediaUrls[p];
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() =>
                        void openSignedDoc(p, `عمل ${idx + 1} — ${worker.full_name}`)
                      }
                      className="group relative h-18 overflow-hidden rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)]"
                    >
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={`عمل ${idx + 1}`}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-[10px] text-[var(--text-secondary)]">
                          عمل {idx + 1}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* البطاقة 2: الوثائق والبيانات السرية */}
        <section className="space-y-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/6 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[var(--text-primary)]">
              <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>2) الوثائق والبيانات السرية (للإدارة فقط)</span>
            </span>
            {worker.docs_resubmitted_at && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-2.5 py-0.5 text-[10px] font-black text-white">
                <Clock className="h-3 w-3" />
                <span>
                  أُعيد رفع الوثائق (
                  {new Date(worker.docs_resubmitted_at).toLocaleDateString('ar-YE', {
                    month: 'short',
                    day: 'numeric',
                  })}
                  )
                </span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                <strong className="text-[var(--text-primary)]">الهاتف:</strong>{' '}
                <span dir="ltr" className="font-bold">
                  {worker.phone}
                </span>
              </span>
              <a
                href={`tel:${worker.phone}`}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] px-2 py-1 text-[10px] font-black text-[var(--text-primary)]"
              >
                <PhoneCall className="h-3 w-3" />
                <span>اتصال</span>
              </a>
              <a
                href={buildWhatsAppUrl(
                  worker.phone,
                  `مرحباً ${worker.full_name}، نتواصل معك من إدارة منصة عون.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-black text-white"
              >
                <MessageCircle className="h-3 w-3" />
                <span>واتساب</span>
              </a>
            </div>
            <p>
              <strong className="text-[var(--text-primary)]">أرقام بديلة/قريب:</strong>{' '}
              <span dir="ltr" className="font-bold">
                {worker.alt_phones.length ? worker.alt_phones.join(' , ') : '—'}
              </span>
            </p>
            <p>
              <strong className="text-[var(--text-primary)]">المنطقة:</strong> {area || '—'}
            </p>
            <p>
              <strong className="text-[var(--text-primary)]">البلاد الأصلية:</strong>{' '}
              {worker.home_origin || '—'}
            </p>
            <p className="sm:col-span-2">
              <strong className="text-[var(--text-primary)]">العنوان الدقيق بالعلامات:</strong>{' '}
              {worker.exact_address_landmarks || '—'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {worker.id_front_path && (
              <button
                type="button"
                onClick={() =>
                  void openSignedDoc(
                    worker.id_front_path,
                    worker.id_doc_type === 'passport'
                      ? `جواز سفر — ${worker.full_name}`
                      : `البطاقة الأمامية — ${worker.full_name}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold hover:border-[var(--brand-accent)]"
              >
                <Eye className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                <span>
                  {worker.id_doc_type === 'passport'
                    ? 'تكبير صورة الجواز'
                    : 'تكبير البطاقة (أمام)'}
                </span>
              </button>
            )}
            {worker.id_back_path && (
              <button
                type="button"
                onClick={() =>
                  void openSignedDoc(
                    worker.id_back_path,
                    `البطاقة الخلفية — ${worker.full_name}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold hover:border-[var(--brand-accent)]"
              >
                <Eye className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                <span>تكبير البطاقة (خلف)</span>
              </button>
            )}
          </div>
        </section>

        {/* البطاقة 3: القرار وإدارة الحساب والحماية */}
        <section className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[var(--text-primary)]">
              <ShieldAlert className="h-3.5 w-3.5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              <span>3) القرار وإدارة الحساب والحماية</span>
            </span>
            <span className="text-[10px] font-bold text-[var(--text-secondary)]">
              {worker.auth_user_id ? 'لديه حساب دخول ✓' : 'لا يملك حساب دخول بعد'}
            </span>
          </div>

          {worker.review_note && (
            <div className="rounded-xl border border-orange-500/35 bg-orange-500/10 px-3 py-2 text-[11px] font-bold leading-5 text-orange-800 dark:text-orange-200">
              <span className="inline-flex items-center gap-1 font-black">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>ملاحظة ظاهرة للمندوب (review_note):</span>
              </span>{' '}
              {worker.review_note}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {(worker.status === 'pending_review' ||
              worker.status === 'needs_docs' ||
              worker.status === 'rejected') && (
              <>
                <button
                  type="button"
                  disabled={busyId === worker.id}
                  onClick={() =>
                    void updateWorker(
                      worker.id,
                      { status: 'approved', review_note: null },
                      'تم اعتماد الملف بنجاح.'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-black text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>اعتماد الملف</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === worker.id}
                  onClick={() => openReviewModal(worker, 'needs_docs')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 font-black text-white hover:bg-orange-700"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>ناقص وثائق</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === worker.id}
                  onClick={() => openReviewModal(worker, 'rejected')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 font-black text-white hover:bg-rose-700"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>رفض</span>
                </button>
              </>
            )}

            {worker.status === 'approved' && (
              <button
                type="button"
                disabled={busyId === worker.id}
                onClick={() => openSuspendModal(worker)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/12 px-3.5 py-2 font-black text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>إيقاف الحساب مؤقتاً</span>
              </button>
            )}

            {(worker.status === 'suspended' || worker.status === 'inactive') && (
              <button
                type="button"
                disabled={busyId === worker.id}
                onClick={() => setActivateModal(worker)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-black text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>إعادة التفعيل / الاعتماد مجدداً</span>
              </button>
            )}

            {worker.profile_update_needs_review && (
              <button
                type="button"
                disabled={busyId === worker.id}
                onClick={() =>
                  void updateWorker(
                    worker.id,
                    { profile_update_needs_review: false },
                    'تم تأكيد مراجعة تحديثات الملف والصور.'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-accent)] px-3.5 py-2 font-black text-white"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>تمت مراجعة تحديثات الملف والصور</span>
              </button>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-black text-[var(--text-secondary)]">
              ملاحظات الإدارة الداخلية السرية (<span dir="ltr">admin_notes</span> — لا تظهر للمندوب أو مقدّم الخدمة)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={noteValue}
                onChange={(e) =>
                  setNotesDraft((prev) => ({ ...prev, [worker.id]: e.target.value }))
                }
                placeholder="ملاحظات سرية خاصة بفريق الإدارة فقط..."
                className="flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none"
              />
              <button
                type="button"
                disabled={busyId === worker.id}
                onClick={() =>
                  void updateWorker(
                    worker.id,
                    { admin_notes: noteValue.trim() || null },
                    'تم حفظ ملاحظات الإدارة السرية.'
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2 font-bold"
              >
                <Save className="h-3.5 w-3.5" />
                <span>حفظ</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-soft)] pt-2.5">
            <span className="text-[11px] font-bold text-[var(--text-secondary)]">
              حساب الدخول وكلمة المرور (إدارة فقط)
            </span>
            <button
              type="button"
              disabled={busyId === worker.id}
              onClick={() => openWorkerPasswordModal(worker)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] px-3 py-2 font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
            >
              {busyId === worker.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              <span>
                {worker.auth_user_id
                  ? 'إعادة تعيين كلمة سر عشوائية / يدوية'
                  : 'إنشاء حساب دخول وتعيين كلمة سر'}
              </span>
            </button>
          </div>
        </section>

        {/* البطاقة 4: إعدادات النسخة 6.1 (تحويل الوضع والإنذارات والخمول للحرفي، أو السيرة الذاتية والشهادات للموظف الرسمي) */}
        {worker.worker_category === 'employee' ? (
          <section className="space-y-3 rounded-2xl border border-indigo-500/35 bg-indigo-500/6 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-500/20 pb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-indigo-800 dark:text-indigo-200">
                <Briefcase className="h-3.5 w-3.5" />
                <span>4) البيان الرقمي والسيرة الذاتية والشهادات (موظف رسمي B2B)</span>
              </span>
              {worker.employee_code && (
                <span dir="ltr" className="rounded-lg bg-indigo-600 px-2 py-0.5 text-[10px] font-black text-white">
                  {worker.employee_code}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3 sm:grid-cols-2">
              <p><strong>المسمى الوظيفي:</strong> {worker.job_title || '—'}</p>
              <p><strong>التخصص:</strong> {worker.specialization || '—'}</p>
              <p><strong>المؤهل العلمي:</strong> {worker.education_degree || '—'}</p>
              <p><strong>الجامعة / المعهد:</strong> {worker.education_institution || '—'}</p>
              <p>
                <strong>نوع الدوام المفضّل:</strong>{' '}
                {worker.work_schedule_type
                  ? WORK_SCHEDULE_LABEL[worker.work_schedule_type] ?? worker.work_schedule_type
                  : '—'}
              </p>
              <p>
                <strong>الراتب المتوقع:</strong>{' '}
                {worker.expected_salary ? `${formatYerAmount(worker.expected_salary)} ر.ي` : '—'}
              </p>
              <p className="sm:col-span-2">
                <strong>المهارات:</strong>{' '}
                {(worker.employee_skills ?? []).length > 0
                  ? worker.employee_skills!.join('، ')
                  : '—'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3">
              <span className="font-black text-[var(--text-primary)]">
                حالة التوظيف الحالية:
              </span>
              <div className="flex gap-2">
                {(
                  [
                    { key: 'available', label: 'متاح' },
                    { key: 'hired', label: 'تم توظيفه' },
                  ] as ReadonlyArray<{ key: EmployeeAvailabilityStatus; label: string }>
                ).map((opt) => {
                  const active = (worker.employee_availability_status ?? 'available') === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={busyId === worker.id || active}
                      onClick={() =>
                        void updateWorker(
                          worker.id,
                          { employee_availability_status: opt.key },
                          opt.key === 'hired'
                            ? 'تم تحديث حالة الموظف إلى «تم توظيفه».'
                            : 'تم تحديث حالة الموظف إلى «متاح».'
                        )
                      }
                      className={`rounded-xl px-3 py-1.5 text-[11px] font-black transition ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'border border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {worker.cv_path && (
                <button
                  type="button"
                  onClick={() =>
                    void openSignedDoc(worker.cv_path!, `السيرة الذاتية — ${worker.full_name}`)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-black text-white hover:bg-indigo-700"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>معاينة / تحميل CV (PDF)</span>
                </button>
              )}
              {(worker.certificate_paths ?? []).map((certPath, idx) => (
                <button
                  key={certPath}
                  type="button"
                  onClick={() =>
                    void openSignedDoc(certPath, `شهادة ${idx + 1} — ${worker.full_name}`)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-[var(--surface-card)] px-3 py-2 font-bold text-indigo-700 dark:text-indigo-300"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>شهادة {idx + 1}</span>
                </button>
              ))}
              {!worker.cv_path && (worker.certificate_paths ?? []).length === 0 && (
                <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                  لا توجد ملفات CV أو شهادات مرفوعة بعد.
                </span>
              )}
            </div>
          </section>
        ) : (
          <section className="space-y-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)]/65 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[var(--text-primary)]">
                <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
                <span>4) نوع الملف (التحويل)، الإنذارات، وإدارة الخمول</span>
              </span>
              <span className="rounded-full bg-[var(--surface-card)] px-2.5 py-0.5 text-[10px] font-black text-[var(--text-primary)]">
                {worker.profile_mode === 'with_dashboard' ? 'بلوحة تحكم (with_dashboard)' : 'بدون لوحة (no_dashboard)'}
                {worker.is_read_only_mode ? ' • قراءة فقط' : ''}
              </span>
            </div>

            {/* التحويل بالاتجاهين */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3">
              <div className="space-y-0.5">
                <p className="font-black text-[var(--text-primary)]">التحويل بين وضعي الملف</p>
                <p className="text-[10px] font-medium text-[var(--text-secondary)]">
                  التحويل العكسي إلى no_dashboard يفعّل وضع القراءة فقط (is_read_only_mode = true) تلقائياً.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {worker.profile_mode !== 'with_dashboard' ? (
                  <button
                    type="button"
                    disabled={busyId === worker.id}
                    onClick={() => void handleConvertMode(worker, 'with_dashboard')}
                    className="rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    ترقية إلى with_dashboard
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === worker.id}
                    onClick={() => void handleConvertMode(worker, 'no_dashboard')}
                    className="rounded-xl border border-amber-500/40 bg-amber-500/12 px-3 py-1.5 text-[11px] font-black text-amber-800 hover:bg-amber-500/20 dark:text-amber-200 disabled:opacity-50"
                  >
                    تحويل عكسي إلى no_dashboard (قراءة فقط)
                  </button>
                )}
              </div>
            </div>

            {/* إدارة الخمول وعدم الرد */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3">
              <div className="space-y-0.5">
                <p className="font-black text-[var(--text-primary)]">
                  عدّاد عدم الرد والخمول:{' '}
                  <span className="text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                    {worker.no_response_count ?? 0}
                  </span>
                </p>
                {worker.reactivation_requested_at && (
                  <p className="text-[10px] font-black text-sky-700 dark:text-sky-300">
                    طلب إعادة تفعيل بتاريخ{' '}
                    {new Date(worker.reactivation_requested_at).toLocaleDateString('ar-YE')}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === worker.id}
                  onClick={() => void handleIncrementNoResponse(worker)}
                  className="rounded-xl border border-zinc-500/40 bg-zinc-500/12 px-3 py-1.5 text-[11px] font-black text-zinc-700 hover:bg-zinc-500/20 dark:text-zinc-200 disabled:opacity-50"
                >
                  لم يرد (+1)
                </button>
                <button
                  type="button"
                  disabled={busyId === worker.id}
                  onClick={() => void handleResetNoResponse(worker)}
                  className="rounded-xl bg-sky-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  تصفير العداد / إعادة التفعيل
                </button>
              </div>
            </div>

            {/* إدارة الإنذارات (worker_warnings — دائمة حتى تحلّها الإدارة يدوياً) */}
            <div className="space-y-2.5 rounded-xl border border-rose-500/30 bg-rose-500/6 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-black text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="h-4 w-4" />
                  <span>
                    الإنذارات ({worker.warnings_count ?? 0}/{MAX_ACTIVE_WORKER_WARNINGS_BEFORE_SUSPEND})
                  </span>
                </span>
                <span className="text-[10px] font-bold text-[var(--text-secondary)]">
                  دائمة حتى يحلّها المدير يدوياً • الإيقاف التلقائي عند 3
                </span>
              </div>

              <form onSubmit={(e) => void handleAddWarning(e, worker)} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={warningReason}
                  onChange={(e) => setWarningReason(e.target.value)}
                  placeholder="سبب الإنذار..."
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold outline-none sm:col-span-6"
                />
                <input
                  type="number"
                  min={0}
                  value={warningDeduction}
                  onChange={(e) => setWarningDeduction(e.target.value)}
                  placeholder="خصم يدوي (ر.ي)"
                  className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2.5 py-2 text-xs font-bold outline-none sm:col-span-3"
                />
                <button
                  type="submit"
                  disabled={warningBusy || !warningReason.trim()}
                  className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-50 sm:col-span-3"
                >
                  إضافة إنذار
                </button>
              </form>

              {loadingWarnings ? (
                <p className="text-[11px] font-bold text-[var(--text-secondary)]">جاري تحميل الإنذارات...</p>
              ) : workerWarnings.length === 0 ? (
                <p className="text-[11px] font-bold text-[var(--text-secondary)]">لا توجد إنذارات مسجّلة على هذا الحساب.</p>
              ) : (
                <div className="space-y-1.5">
                  {workerWarnings.map((warn) => (
                    <div
                      key={warn.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                        warn.is_active
                          ? 'border-rose-500/35 bg-[var(--surface-card)]'
                          : 'border-[var(--border-soft)] bg-[var(--surface-bg)] opacity-75'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-[var(--text-primary)]">{warn.reason}</p>
                        <p className="text-[10px] text-[var(--text-secondary)]">
                          خصم: {formatYerAmount(warn.deduction_amount)} ر.ي •{' '}
                          {warn.is_active ? 'نشط' : 'تم حله/إلغاؤه'}
                        </p>
                      </div>
                      {warn.is_active && (
                        <button
                          type="button"
                          disabled={warningBusy}
                          onClick={() => void handleResolveWarning(warn.id)}
                          className="rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1 text-[10px] font-black text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                        >
                          حل / إلغاء الإنذار
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* المبدّل العلوي: الحرفيون اليوميون | الموظفون الرسميون (B2B) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setCategoryTab('craftsman');
            setPreviewWorkerId(null);
          }}
          className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black transition ${
            categoryTab === 'craftsman'
              ? 'bg-[var(--brand-primary)] text-white shadow-xs'
              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <UserCheck className="h-4 w-4" />
          <span>الحرفيون اليوميون ({craftsmanCount})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setCategoryTab('employee');
            setPreviewWorkerId(null);
          }}
          className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black transition ${
            categoryTab === 'employee'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <Briefcase className="h-4 w-4" />
          <span>الموظفون الرسميون (B2B) ({employeeCount})</span>
        </button>
      </div>

      {/* البحث وشرائح الحالات + زر تصفية مطوي للجوال */}
      <div className="space-y-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)]">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم، رقم الهاتف، البلاد الأصلية، أو المهنة..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-2.5 pl-4 pr-10 text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
            />
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen((p) => !p)}
            aria-expanded={filtersOpen}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-xs font-black transition ${
              filtersOpen || activeSecondaryFilterCount > 0
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
                : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-primary)]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>تصفية</span>
            {activeSecondaryFilterCount > 0 && (
              <span className="rounded-full bg-[var(--brand-primary)] px-1.5 py-0.2 text-[10px] font-black text-white">
                {activeSecondaryFilterCount}
              </span>
            )}
          </button>
        </div>

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
          {PROFILE_CHIPS.map((chip) => {
            const active = activeFilter === chip.key;
            const count = chipCounts[chip.key];
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => onActiveFilterChange(chip.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                  active
                    ? 'bg-[var(--brand-primary)] text-white'
                    : chip.key === 'resubmitted' && count > 0
                      ? 'border border-sky-500/40 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                      : chip.key === 'updates' && count > 0
                        ? 'border border-[var(--brand-accent)]/45 bg-[var(--brand-accent-soft)] text-[var(--text-primary)]'
                        : 'border border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
                }`}
              >
                <span>{chip.label}</span>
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

        {filtersOpen && (
          <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-soft)] pt-3 sm:grid-cols-5">
            <select
              value={tradeFilter}
              onChange={(e) => setTradeFilter(e.target.value)}
              className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 text-xs outline-none"
            >
              <option value="">كل المهن</option>
              {trades.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 text-xs outline-none"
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
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value as 'all' | 'male' | 'female')}
              className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 text-xs font-bold outline-none"
            >
              <option value="all">الجنس: الكل</option>
              <option value="male">ذكر</option>
              <option value="female">أنثى</option>
            </select>

            <select
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value as 'all' | 'yes' | 'no')}
              className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 text-xs outline-none"
            >
              <option value="all">التوفر: الكل</option>
              <option value="yes">متاح اليوم</option>
              <option value="no">مشغول</option>
            </select>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="col-span-2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 text-xs outline-none sm:col-span-1"
            >
              <option value="all">المصدر: الكل</option>
              <option value="self">تسجيل ذاتي</option>
              {agentOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  مندوب: {a.name}
                </option>
              ))}
            </select>

            {activeSecondaryFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTradeFilter('');
                  setDistrictFilter('');
                  setGenderFilter('all');
                  setAvailabilityFilter('all');
                  setSourceFilter('all');
                }}
                className="col-span-2 text-center text-[11px] font-black text-[var(--brand-primary)] hover:underline sm:col-span-5"
              >
                مسح كل الفلاتر المساندة
              </button>
            )}
          </div>
        )}
      </div>

      {/* قائمة البطاقات المختصرة النظيفة: الصورة الدائرية + الاسم + شارة الحالة + الهاتف + 3 أزرار */}
      {filteredWorkers.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
          لا توجد ملفات مطابقة للبحث أو الفلاتر الحالية.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredWorkers.map((worker) => {
            const badge = STATUS_BADGE[worker.status];
            const workerGender = worker.gender === 'female' ? 'female' : 'male';
            const avatarSignedUrl = worker.avatar_path
              ? signedMediaUrls[worker.avatar_path] ?? null
              : null;
            const isSuspendedOrInactive =
              worker.status === 'suspended' || worker.status === 'inactive';
            const hasResubmitted =
              worker.status === 'pending_review' && Boolean(worker.docs_resubmitted_at);

            return (
              <article
                key={worker.id}
                className={`card-3d flex flex-col justify-between gap-3 rounded-3xl border bg-[var(--surface-card)] p-4 ${
                  hasResubmitted
                    ? 'border-sky-500/55 ring-1 ring-sky-500/20'
                    : worker.profile_update_needs_review
                      ? 'border-[var(--brand-accent)]/60 ring-1 ring-[var(--brand-accent)]/20'
                      : 'border-[var(--border-soft)]'
                }`}
              >
                {/* الصف العلوي المختصر فقط: صورة دائرية + اسم + شارة حالة + هاتف */}
                <div className="flex items-center gap-3">
                  {avatarSignedUrl ? (
                    <img
                      src={avatarSignedUrl}
                      alt={worker.full_name}
                      className="h-13 w-13 shrink-0 rounded-full border border-[var(--border-soft)] object-cover"
                    />
                  ) : (
                    <DefaultAvatar
                      gender={workerGender}
                      size="md"
                      className="h-13 w-13 !rounded-full"
                    />
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="truncate text-sm font-black text-[var(--text-primary)]">
                        {worker.full_name}
                      </h3>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${
                          hasResubmitted
                            ? 'bg-sky-600 text-white'
                            : badge.cls
                        }`}
                      >
                        {hasResubmitted ? 'أُعيد رفع وثائقها' : badge.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
                      <a
                        href={`tel:${worker.phone}`}
                        dir="ltr"
                        className="inline-flex items-center gap-1 text-[var(--text-primary)] transition hover:text-[var(--brand-primary)]"
                      >
                        <PhoneCall className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
                        <span>{worker.phone}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyPhone(worker.phone)}
                        aria-label={`نسخ رقم ${worker.full_name}`}
                        title="نسخ رقم الهاتف"
                        className="rounded-lg p-1 text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* ثلاثة أزرار واضحة ومتناسقة (min-h-[40px]) */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setWorkerWarnings([]);
                      setLoadingWarnings(worker.worker_category !== 'employee');
                      setPreviewWorkerId(worker.id);
                    }}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-2 text-xs font-black text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45 active:scale-95"
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    <span>معاينة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleEnterWorkerAccount(worker)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-2xl bg-[var(--brand-primary)] px-2 text-[11px] font-black text-white transition hover:bg-[var(--brand-primary-hover)] active:scale-95 sm:text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">الدخول للحساب</span>
                  </button>

                  {isSuspendedOrInactive ? (
                    <button
                      type="button"
                      disabled={busyId === worker.id}
                      onClick={() => setActivateModal(worker)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-2xl bg-emerald-600 px-2 text-xs font-black text-white transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>تفعيل</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === worker.id}
                      onClick={() => openSuspendModal(worker)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-2 text-xs font-black text-rose-700 transition hover:bg-rose-500/20 active:scale-95 disabled:opacity-60 dark:text-rose-300"
                    >
                      <Ban className="h-3.5 w-3.5 shrink-0" />
                      <span>إيقاف</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* نافذة «معاينة» التفاصيل الكاملة (البطاقات الثلاث المفصولة) */}
      {previewWorker && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`معاينة ملف ${previewWorker.full_name}`}
          onClick={() => setPreviewWorkerId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] shadow-[var(--shadow-float)] sm:rounded-3xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-soft)] px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-black text-[var(--text-primary)] sm:text-base">
                  معاينة الملف: {previewWorker.full_name}
                </h2>
                <p className="text-[11px] font-bold text-[var(--text-secondary)]">
                  التفاصيل الكاملة، الوثائق السرية، وقرار المراجعة وإدارة كلمة السر
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleEnterWorkerAccount(previewWorker)}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3 text-[11px] font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>الدخول للحساب</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewWorkerId(null)}
                  aria-label="إغلاق"
                  className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-4 sm:p-5">
              {renderPreviewDetailModalContent(previewWorker)}
            </div>
          </div>
        </div>
      )}

      {/* نافذة تأكيد التفعيل السريع */}
      {activateModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => busyId !== activateModal.id && setActivateModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
          >
            <h3 className="text-base font-black text-[var(--text-primary)]">
              تأكيد تفعيل الحساب
            </h3>
            <p className="text-xs leading-6 text-[var(--text-secondary)]">
              هل تريد تفعيل واعتماد حساب{' '}
              <strong className="text-[var(--text-primary)]">{activateModal.full_name}</strong>{' '}
              ليتمكن من الظهور في قوائم الإسناد النشطة؟
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busyId === activateModal.id}
                onClick={() => void handleConfirmQuickActivate()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busyId === activateModal.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>تأكيد التفعيل</span>
                )}
              </button>
              <button
                type="button"
                disabled={busyId === activateModal.id}
                onClick={() => setActivateModal(null)}
                className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-bold"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة تأكيد الإيقاف المؤقت */}
      {suspendModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => busyId !== suspendModal.id && setSuspendModal(null)}
        >
          <form
            onSubmit={handleConfirmSuspend}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black text-[var(--text-primary)]">
                تأكيد إيقاف الحساب مؤقتاً
              </h3>
              <button
                type="button"
                disabled={busyId === suspendModal.id}
                onClick={() => setSuspendModal(null)}
                className="rounded-lg p-1 text-[var(--text-secondary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <p className="text-xs leading-5 text-[var(--text-secondary)]">
              سيتم إيقاف حساب{' '}
              <strong className="text-[var(--text-primary)]">{suspendModal.full_name}</strong>{' '}
              مؤقتاً ولن يظهر ضمن قوائم الإسناد النشطة حتى إعادة تفعيله.
            </p>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[var(--text-primary)]">
                سبب الإيقاف (اختياري)
              </label>
              <textarea
                rows={2}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="مثال: شكوى عميل قيد التحقيق / عدم التزام بالموعد..."
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs outline-none focus:border-[var(--brand-accent)]"
              />
              <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-1.5">
                  <input
                    type="radio"
                    name="suspendTarget"
                    checked={suspendTarget === 'admin_notes'}
                    onChange={() => setSuspendTarget('admin_notes')}
                  />
                  <span>حفظ في admin_notes (سرّي للإدارة)</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-1.5">
                  <input
                    type="radio"
                    name="suspendTarget"
                    checked={suspendTarget === 'review_note'}
                    onChange={() => setSuspendTarget('review_note')}
                  />
                  <span>حفظ في review_note (ظاهر للمندوب)</span>
                </label>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busyId === suspendModal.id}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-rose-600 px-4 py-2.5 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {busyId === suspendModal.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>تأكيد الإيقاف المؤقت</span>
                )}
              </button>
              <button
                type="button"
                disabled={busyId === suspendModal.id}
                onClick={() => setSuspendModal(null)}
                className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-bold"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* نافذة سبب الرفض / الوثائق الناقصة (review_note — منفصلة عن admin_notes) */}
      {reviewModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => busyId !== reviewModal.worker.id && setReviewModal(null)}
        >
          <form
            onSubmit={handleConfirmReviewStatus}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black text-[var(--text-primary)]">
                {reviewModal.targetStatus === 'needs_docs'
                  ? 'تحويل إلى «ناقص وثائق / يحتاج استكمال»'
                  : 'رفض سجل مقدّم الخدمة'}
              </h3>
              <button
                type="button"
                disabled={busyId === reviewModal.worker.id}
                onClick={() => setReviewModal(null)}
                className="rounded-lg p-1 text-[var(--text-secondary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <p className="text-xs font-bold text-[var(--text-secondary)]">
              مقدّم الخدمة:{' '}
              <strong className="text-[var(--text-primary)]">{reviewModal.worker.full_name}</strong>
            </p>

            <div className="space-y-2">
              <label className="block text-xs font-black text-[var(--text-primary)]">
                سبب الرفض / الملاحظة الظاهرة للمندوب (<span dir="ltr">review_note</span>)
              </label>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_REVIEW_NOTES.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setReviewNoteDraft((prev) =>
                        prev.trim()
                          ? prev.includes(preset)
                            ? prev
                            : `${prev.trim()} — ${preset}`
                          : preset
                      )
                    }
                    className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45"
                  >
                    + {preset}
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                value={reviewNoteDraft}
                onChange={(e) => setReviewNoteDraft(e.target.value)}
                placeholder="اكتب السبب بوضوح ليتمكن المندوب من إعادة رفع الصورة المطلوبة..."
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busyId === reviewModal.worker.id}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-black text-white disabled:opacity-60 ${
                  reviewModal.targetStatus === 'needs_docs'
                    ? 'bg-orange-600 hover:bg-orange-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {busyId === reviewModal.worker.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>
                    {reviewModal.targetStatus === 'needs_docs'
                      ? 'حفظ وتحويل إلى ناقص وثائق'
                      : 'تأكيد الرفض وحفظ السبب'}
                  </span>
                )}
              </button>
              <button
                type="button"
                disabled={busyId === reviewModal.worker.id}
                onClick={() => setReviewModal(null)}
                className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-bold"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* نافذة إدارة / إنشاء / إعادة تعيين كلمة سر مقدّم الخدمة */}
      {workerPassModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => busyId !== workerPassModal.id && setWorkerPassModal(null)}
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[var(--text-primary)]">
                {workerPassModal.auth_user_id
                  ? `كلمة سر (${workerPassModal.full_name})`
                  : `إنشاء حساب دخول (${workerPassModal.full_name})`}
              </h3>
              <button
                type="button"
                disabled={busyId === workerPassModal.id}
                onClick={() => setWorkerPassModal(null)}
                className="rounded-lg p-1 text-[var(--text-secondary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <p className="text-xs leading-5 text-[var(--text-secondary)]">
              إدارة كلمات سر مقدّمي الخدمة بيد الإدارة فقط. لا تُعرض كلمة السر القديمة أبداً.
            </p>

            <button
              type="button"
              disabled={busyId === workerPassModal.id}
              onClick={() => void handleWorkerRandomPassword(workerPassModal)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              {busyId === workerPassModal.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              <span>
                {workerPassModal.auth_user_id
                  ? 'توليد كلمة سر عشوائية مؤقتة'
                  : 'إنشاء حساب وتوليد كلمة سر عشوائية'}
              </span>
            </button>

            <form
              onSubmit={handleWorkerManualPassword}
              className="space-y-2.5 border-t border-[var(--border-soft)] pt-3.5"
            >
              <label className="block text-xs font-bold text-[var(--text-secondary)]">
                أو اكتب كلمة سر جديدة يدوياً:
              </label>
              <input
                type="text"
                dir="ltr"
                value={workerManualPass}
                onChange={(e) => setWorkerManualPass(e.target.value)}
                placeholder="6 خانات أو أكثر"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-sm font-bold outline-none focus:border-[var(--brand-accent)]"
                required
              />
              {workerPassError && (
                <p className="text-xs font-bold text-[var(--brand-emergency)]">{workerPassError}</p>
              )}
              <button
                type="submit"
                disabled={busyId === workerPassModal.id}
                className="w-full rounded-2xl bg-[var(--brand-secondary)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-secondary-hover)] disabled:opacity-60"
              >
                {workerPassModal.auth_user_id
                  ? 'حفظ كلمة السر الجديدة'
                  : 'إنشاء الحساب بكلمة السر هذه'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* نافذة عرض كلمة السر المؤقتة لمرة واحدة */}
      {tempCreds && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setTempCreds(null)}
        >
          <div
            className="w-full max-w-sm space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[var(--text-primary)]">
                كلمة السر المؤقتة ({tempCreds.workerName})
              </h3>
              <button
                type="button"
                onClick={() => setTempCreds(null)}
                className="rounded-lg p-1 text-[var(--text-secondary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p className="text-xs leading-5 text-[var(--text-secondary)]">
              تُعرض هذه الكلمة لمرة واحدة فقط ولا تُخزّن كنص مكشوف. سلّمها لمقدّم الخدمة الآن:
            </p>
            <div
              dir="ltr"
              className="rounded-2xl border border-[var(--brand-accent)]/50 bg-[var(--brand-accent-soft)] px-4 py-3 text-center font-mono text-base font-black tracking-wider text-[var(--text-primary)]"
            >
              {tempCreds.password}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(tempCreds.password);
                  setToast('تم نسخ كلمة السر المؤقتة.');
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2.5 text-xs font-black"
              >
                <Copy className="h-4 w-4" />
                <span>نسخ</span>
              </button>
              <a
                href={buildWhatsAppUrl(
                  tempCreds.phone,
                  `مرحباً ${tempCreds.workerName}، تم تحديث كلمة السر لحسابك المهني في منصة عون.\nرقم الدخول: ${tempCreds.phone}\nكلمة السر المؤقتة: ${tempCreds.password}\nيمكنك تغييرها من تبويب «حسابي» بعد الدخول.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-3 py-2.5 text-xs font-black text-white"
              >
                <MessageCircle className="h-4 w-4" />
                <span>إرسال عبر واتساب</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
