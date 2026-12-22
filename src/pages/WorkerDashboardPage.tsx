import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { DefaultAvatar } from '../components/DefaultAvatar';
import { ImagePreviewModal } from '../components/ImagePreviewModal';
import { ThemeToggle } from '../components/ThemeToggle';
import { TradeAccordionPicker } from '../components/TradeAccordionPicker';
import type { WorkerTabKey } from '../components/WorkerBottomNav';
import { useWorkerShell } from '../context/worker-shell-context';
import { dataAdapter } from '../services/dataService';
import type {
  PayoutMethod,
  Trade,
  TradeCategory,
  WorkerDashboardData,
  WorkerNotification,
  WorkerStatusV2,
} from '../types';
import { MAX_WORKER_BIO_LENGTH } from '../utils/constants';
import { compressImageToBase64 } from '../utils/image';
import { buildWhatsAppUrl } from '../utils/phone';
import { registerWorkerPushNotifications } from '../utils/pushNotifications';

const MAX_WORK_PHOTOS = 6;
const MAX_BIO_LENGTH = MAX_WORKER_BIO_LENGTH;
const VALID_TABS = new Set<WorkerTabKey>(['orders', 'payouts', 'profile', 'account']);

const STATUS_META: Record<
  WorkerStatusV2,
  { label: string; className: string }
> = {
  pending_review: {
    label: 'قيد المراجعة',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  },
  needs_docs: {
    label: 'ناقص وثائق / يحتاج استكمال',
    className: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/35',
  },
  approved: {
    label: 'معتمد',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  },
  rejected: {
    label: 'مرفوض',
    className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
  },
  suspended: {
    label: 'موقوف',
    className: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/35',
  },
};

const PAYOUT_METHOD_LABELS: Record<PayoutMethod, string> = {
  jaib: 'محفظة جيب',
  other_wallet: 'محفظة إلكترونية أخرى',
  hawala: 'حوالة مالية',
};

const ORDER_STATUS_AR: Record<string, string> = {
  new: 'جديد',
  quoted: 'مسعّر',
  payment_submitted: 'مراجعة الدفع',
  confirmed: 'مؤكد — قيد التنفيذ',
  pending_admin_review: 'بانتظار مراجعة عون',
  completed: 'مكتمل',
  cancelled: 'ملغي',
};

function formatYer(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${Math.round(value).toLocaleString('en-US')} ريال`;
}

function resolveTab(searchParams: URLSearchParams): WorkerTabKey {
  const raw = searchParams.get('tab');
  if (raw === 'tasks') return 'orders';
  if (raw && VALID_TABS.has(raw as WorkerTabKey)) {
    return raw as WorkerTabKey;
  }
  return 'orders';
}

export function WorkerDashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const {
    isAdminPreview,
    previewState,
    setPreviewMeta,
    exitAdminPreview,
    setUnreadCount,
    switchToCustomerUI,
  } = useWorkerShell();

  const previewWorkerId = isAdminPreview ? previewState?.previewWorkerId ?? null : null;

  const navState = (location.state ?? null) as { justRegistered?: boolean } | null;
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(Boolean(navState?.justRegistered));

  const activeTab = resolveTab(searchParams);

  const [authChecked, setAuthChecked] = useState(false);
  const [hasWorkerSession, setHasWorkerSession] = useState(false);
  const [dashboard, setDashboard] = useState<WorkerDashboardData | null>(null);
  const [categories, setCategories] = useState<TradeCategory[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [signedAvatarUrl, setSignedAvatarUrl] = useState<string | null>(null);
  const [signedWorkUrls, setSignedWorkUrls] = useState<Record<string, string>>({});
  const [supportPhone, setSupportPhone] = useState('774347612');
  const [previewImg, setPreviewImg] = useState<{ src: string; title: string } | null>(null);

  // إدارة كلمة سر الحساب من داخل وضع الإدارة فقط
  const [adminPassModalOpen, setAdminPassModalOpen] = useState(false);
  const [adminManualPass, setAdminManualPass] = useState('');
  const [adminPassError, setAdminPassError] = useState('');
  const [adminPassBusy, setAdminPassBusy] = useState(false);
  const [adminTempCreds, setAdminTempCreds] = useState<{
    workerName: string;
    phone: string;
    password: string;
  } | null>(null);

  // تغيير كلمة المرور الخاصة بمقدّم الخدمة (في حسابه الحقيقي فقط)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [busyMessage, setBusyMessage] = useState('');
  const [feedbackMsg, setFeedbackMsgState] = useState<{
    tab: WorkerTabKey;
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const setFeedbackMsg = useCallback(
    (next: { type: 'ok' | 'err'; text: string } | null) => {
      setFeedbackMsgState(next ? { ...next, tab: activeTab } : null);
    },
    [activeTab]
  );
  const visibleFeedback = feedbackMsg?.tab === activeTab ? feedbackMsg : null;

  // حالة تصميم وتعديل «ملفي المهني»
  const [editingTrades, setEditingTrades] = useState<string[]>([]);
  const [editingCustomTrade, setEditingCustomTrade] = useState('');
  const [editingBio, setEditingBio] = useState('');
  const [pendingAvatarDataUrl, setPendingAvatarDataUrl] = useState<string | null>(null);
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [keptWorkPaths, setKeptWorkPaths] = useState<string[]>([]);
  const [pendingWorkPhotos, setPendingWorkPhotos] = useState<string[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [compressingTarget, setCompressingTarget] = useState<'avatar' | 'work' | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const workInputRef = useRef<HTMLInputElement | null>(null);

  const loadProfileMediaUrls = useCallback(
    async (avatarPath: string | null, workPaths: string[]) => {
      const [avatarUrl, workEntries] = await Promise.all([
        avatarPath ? dataAdapter.getSignedFileUrl('worker-docs', avatarPath, 600) : null,
        Promise.all(
          workPaths.map(async (path) => {
            const url = await dataAdapter.getSignedFileUrl('worker-docs', path, 600);
            return [path, url] as const;
          })
        ),
      ]);

      setSignedAvatarUrl(avatarUrl);
      const map: Record<string, string> = {};
      for (const [path, url] of workEntries) {
        if (url) map[path] = url;
      }
      setSignedWorkUrls(map);
    },
    []
  );

  const hydrateDraftFromDashboard = useCallback(
    (data: WorkerDashboardData, adminMode = false) => {
      setDashboard(data);
      setEditingTrades(data.worker.trade_ids);
      setEditingCustomTrade(data.worker.trades_custom.join('، '));
      setEditingBio(data.worker.bio ?? '');
      setKeptWorkPaths(data.worker.work_photo_paths);
      setPendingWorkPhotos([]);
      setPendingAvatarDataUrl(null);
      setAvatarRemoved(false);
      setUnreadCount(data.notifications.filter((n) => !n.is_read).length);
      if (adminMode) {
        setPreviewMeta({
          workerId: data.worker.id,
          fullName: data.worker.full_name,
          status: data.worker.status,
          hasAuthAccount: Boolean(data.worker.has_auth_account ?? data.worker.auth_user_id),
        });
      }
      void loadProfileMediaUrls(data.worker.avatar_path, data.worker.work_photo_paths);
    },
    [loadProfileMediaUrls, setPreviewMeta, setUnreadCount]
  );

  const refreshDashboard = useCallback(async () => {
    if (isAdminPreview && previewWorkerId) {
      const data = await dataAdapter.adminGetWorkerDashboardPreview(previewWorkerId);
      if (data) hydrateDraftFromDashboard(data, true);
      return;
    }
    const data = await dataAdapter.getWorkerDashboardData();
    if (data) {
      hydrateDraftFromDashboard(data, false);
    }
  }, [hydrateDraftFromDashboard, isAdminPreview, previewWorkerId]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [session, cats, tradeList, settings] = await Promise.all([
          dataAdapter.getSession(),
          dataAdapter.getTradeCategories(),
          dataAdapter.getTrades(),
          dataAdapter.getSettings(),
        ]);

        if (!active) return;
        setCategories(cats);
        setTrades(tradeList);
        setSupportPhone(settings.whatsapp_number || '774347612');

        // 1) وضع الإدارة: استعراض وتعديل عن بُعد (محمي بصلاحية admin نشطة + sessionStorage فقط)
        if (
          isAdminPreview &&
          previewWorkerId &&
          session?.profile.role === 'admin' &&
          session.profile.is_active
        ) {
          setHasWorkerSession(true);
          const data = await dataAdapter.adminGetWorkerDashboardPreview(previewWorkerId);
          if (!active) return;
          if (data) {
            hydrateDraftFromDashboard(data, true);
          } else {
            setDashboard(null);
            setPreviewMeta(null);
          }
          return;
        }

        // 2) وضع مقدّم الخدمة الحقيقي
        if (!session || session.profile.role !== 'worker') {
          setHasWorkerSession(false);
          setUnreadCount(0);
          setAuthChecked(true);
          return;
        }

        setHasWorkerSession(true);
        const data = await dataAdapter.getWorkerDashboardData();
        if (!active) return;
        if (data) {
          hydrateDraftFromDashboard(data, false);

          // Silent FCM push registration (safe no-op on web or missing Firebase)
          void registerWorkerPushNotifications(async (token) => {
            await dataAdapter.updateWorkerOwnProfile({ fcm_tokens: [token] });
          });
        }
      } finally {
        if (active) setAuthChecked(true);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [hydrateDraftFromDashboard, isAdminPreview, previewWorkerId, setPreviewMeta, setUnreadCount]);

  // Live notifications subscription
  useEffect(() => {
    const workerId = dashboard?.worker.id;
    if (!workerId) return;
    const unsubscribe = dataAdapter.subscribeToWorkerNotifications(
      workerId,
      (incoming: WorkerNotification) => {
        setDashboard((prev) => {
          if (!prev) return prev;
          if (prev.notifications.some((n) => n.id === incoming.id)) return prev;
          const nextNotifications = [incoming, ...prev.notifications];
          setUnreadCount(nextNotifications.filter((n) => !n.is_read).length);
          return {
            ...prev,
            notifications: nextNotifications,
          };
        });
      }
    );
    return unsubscribe;
  }, [dashboard?.worker.id, setUnreadCount]);

  const unreadCount = useMemo(
    () => dashboard?.notifications.filter((n) => !n.is_read).length ?? 0,
    [dashboard?.notifications]
  );

  const tradeNameMap = useMemo(() => new Map(trades.map((t) => [t.id, t.name])), [trades]);

  const payoutSummary = useMemo(() => {
    const orders = dashboard?.orders ?? [];
    const eligible = orders.filter(
      (o) =>
        o.worker_wage !== null &&
        (o.status === 'completed' || o.status === 'pending_admin_review')
    );
    const pendingTotal = eligible
      .filter((o) => o.worker_payout_status === 'unpaid')
      .reduce((acc, o) => acc + (o.worker_wage ?? 0), 0);
    const paidTotal = eligible
      .filter((o) => o.worker_payout_status === 'paid')
      .reduce((acc, o) => acc + (o.worker_wage ?? 0), 0);
    return { eligible, pendingTotal, paidTotal };
  }, [dashboard?.orders]);

  const totalWorkPhotosCount = keptWorkPaths.length + pendingWorkPhotos.length;

  const isProfileDirty = useMemo(() => {
    if (!dashboard) return false;
    const w = dashboard.worker;
    const customList = editingCustomTrade
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const origTrades = [...w.trade_ids].sort().join(',');
    const nextTrades = [...editingTrades].sort().join(',');
    const origCustom = w.trades_custom.join('||');
    const nextCustom = customList.join('||');
    const origBio = (w.bio ?? '').trim();
    const nextBio = editingBio.trim();
    const keptChanged = keptWorkPaths.join('||') !== w.work_photo_paths.join('||');

    return (
      Boolean(pendingAvatarDataUrl) ||
      avatarRemoved ||
      pendingWorkPhotos.length > 0 ||
      keptChanged ||
      origTrades !== nextTrades ||
      origCustom !== nextCustom ||
      origBio !== nextBio
    );
  }, [
    dashboard,
    editingTrades,
    editingCustomTrade,
    editingBio,
    pendingAvatarDataUrl,
    avatarRemoved,
    keptWorkPaths,
    pendingWorkPhotos.length,
  ]);

  const effectiveAvatarPreviewSrc = useMemo(() => {
    if (pendingAvatarDataUrl) return pendingAvatarDataUrl;
    if (avatarRemoved) return null;
    return signedAvatarUrl;
  }, [pendingAvatarDataUrl, avatarRemoved, signedAvatarUrl]);

  const previewTradeLabels = useMemo(() => {
    const customList = editingCustomTrade
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    return [
      ...editingTrades.map((id) => tradeNameMap.get(id)).filter((v): v is string => Boolean(v)),
      ...customList,
    ];
  }, [editingTrades, editingCustomTrade, tradeNameMap]);

  const handleToggleAvailability = async () => {
    if (!dashboard) return;
    const next = !dashboard.worker.is_available_today;
    setFeedbackMsg(null);
    setBusyMessage('avail');
    try {
      if (isAdminPreview) {
        await dataAdapter.adminUpdateWorkerProfile(dashboard.worker.id, {
          is_available_today: next,
          profile_update_needs_review: false,
        });
      } else {
        await dataAdapter.updateWorkerOwnProfile({ is_available_today: next });
      }
      setDashboard((prev) =>
        prev
          ? { ...prev, worker: { ...prev.worker, is_available_today: next } }
          : prev
      );
      setFeedbackMsg({
        type: 'ok',
        text: next ? 'تم تفعيل الحالة: متاح اليوم.' : 'تم تغيير الحالة إلى: مشغول.',
      });
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر تحديث الحالة.',
      });
    } finally {
      setBusyMessage('');
    }
  };

  const handleMarkOrderDone = async (orderId: string) => {
    if (isAdminPreview) {
      const confirmed = window.confirm(
        'أنت في وضع الإدارة: هل أنت متأكد من إعلان إنجاز هذا الطلب نيابةً عن مقدّم الخدمة؟'
      );
      if (!confirmed) return;
    }
    setFeedbackMsg(null);
    setBusyMessage(orderId);
    try {
      if (isAdminPreview) {
        await dataAdapter.adminUpdateOrder(orderId, {
          status: 'pending_admin_review',
          worker_marked_done_at: new Date().toISOString(),
        });
        setFeedbackMsg({
          type: 'ok',
          text: 'تم تحويل الطلب إلى «بانتظار مراجعة عون» بنجاح.',
        });
        await refreshDashboard();
        return;
      }

      const ok = await dataAdapter.workerMarkOrderDone(orderId);
      if (!ok) {
        setFeedbackMsg({ type: 'err', text: 'تعذّر تحديث حالة الطلب.' });
      } else {
        setFeedbackMsg({
          type: 'ok',
          text: 'تم إرسال إشعار الإنجاز لإدارة عون لمراجعة الطلب وتحويل مستحقاتك.',
        });
        await refreshDashboard();
      }
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'حدث خطأ أثناء التحديث.',
      });
    } finally {
      setBusyMessage('');
    }
  };

  const handleMarkNotificationRead = async (id: string) => {
    try {
      await dataAdapter.markNotificationRead(id);
      setDashboard((prev) => {
        if (!prev) return prev;
        const nextNotifications = prev.notifications.map((n) =>
          n.id === id ? { ...n, is_read: true } : n
        );
        setUnreadCount(nextNotifications.filter((n) => !n.is_read).length);
        return { ...prev, notifications: nextNotifications };
      });
    } catch {
      // ignore
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    if (!dashboard) return;
    const unread = dashboard.notifications.filter((n) => !n.is_read);
    if (unread.length === 0) return;
    await Promise.all(unread.map((n) => dataAdapter.markNotificationRead(n.id).catch(() => undefined)));
    setDashboard((prev) =>
      prev
        ? { ...prev, notifications: prev.notifications.map((n) => ({ ...n, is_read: true })) }
        : prev
    );
    setUnreadCount(0);
  };

  const handleSelectAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedbackMsg(null);
    setCompressingTarget('avatar');
    try {
      const compressed = await compressImageToBase64(file, 600, 0.8);
      setPendingAvatarDataUrl(compressed);
      setAvatarRemoved(false);
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر معالجة الصورة الشخصية.',
      });
    } finally {
      setCompressingTarget(null);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = () => {
    setPendingAvatarDataUrl(null);
    setAvatarRemoved(true);
  };

  const handleSelectWorkPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (totalWorkPhotosCount >= MAX_WORK_PHOTOS) {
      setFeedbackMsg({
        type: 'err',
        text: `الحد الأقصى لمعرض الأعمال هو ${MAX_WORK_PHOTOS} صور.`,
      });
      return;
    }
    setFeedbackMsg(null);
    setCompressingTarget('work');
    try {
      const compressed = await compressImageToBase64(file, 1024, 0.78);
      setPendingWorkPhotos((prev) =>
        [...prev, compressed].slice(0, Math.max(0, MAX_WORK_PHOTOS - keptWorkPaths.length))
      );
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر معالجة صورة العمل.',
      });
    } finally {
      setCompressingTarget(null);
      if (workInputRef.current) workInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async () => {
    if (!dashboard) return;
    const customList = editingCustomTrade
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (editingTrades.length === 0 && customList.length === 0) {
      setFeedbackMsg({
        type: 'err',
        text: 'يرجى اختيار مهنة واحدة على الأقل أو كتابة المهنة يدوياً.',
      });
      return;
    }

    setSavingProfile(true);
    setFeedbackMsg(null);
    try {
      let nextAvatarPath: string | null | undefined = dashboard.worker.avatar_path;
      if (pendingAvatarDataUrl) {
        nextAvatarPath = await dataAdapter.uploadWorkerAvatar(pendingAvatarDataUrl);
      } else if (avatarRemoved) {
        nextAvatarPath = null;
      }

      const uploadedNewWorkPaths: string[] = [];
      for (const dataUrl of pendingWorkPhotos) {
        const path = await dataAdapter.uploadWorkerWorkPhoto(dataUrl);
        if (path) uploadedNewWorkPaths.push(path);
      }

      const nextWorkPaths = [...keptWorkPaths, ...uploadedNewWorkPaths].slice(0, MAX_WORK_PHOTOS);

      if (isAdminPreview) {
        await dataAdapter.adminUpdateWorkerProfile(dashboard.worker.id, {
          avatar_path: nextAvatarPath,
          bio: editingBio.trim().slice(0, MAX_BIO_LENGTH) || null,
          trade_ids: editingTrades,
          trades_custom: customList,
          work_photo_paths: nextWorkPaths,
          profile_update_needs_review: false,
        });
      } else {
        await dataAdapter.updateWorkerOwnProfile({
          avatar_path: nextAvatarPath,
          bio: editingBio.trim().slice(0, MAX_BIO_LENGTH) || null,
          trade_ids: editingTrades,
          trades_custom: customList,
          work_photo_paths: nextWorkPaths,
        });
      }

      setShowWelcomeBanner(false);
      await refreshDashboard();
      setFeedbackMsg({
        type: 'ok',
        text: isAdminPreview
          ? 'تم حفظ تعديلات الملف المهني فوراً بصلاحية الإدارة.'
          : 'تم حفظ ملفك المهني بنجاح وإرسال التحديثات لمراجعة فريق عون.',
      });
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر حفظ الملف المهني.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleShareApp = async () => {
    const shareData = {
      title: 'منصة عون',
      text: 'منصة عون لطلب مقدّمي الخدمة والفنيين الموثوقين في اليمن',
      url: window.location.origin,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch {
        // user cancelled
      }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(window.location.origin);
      setFeedbackMsg({ type: 'ok', text: 'تم نسخ رابط منصة عون للمشاركة.' });
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (!currentPassword) {
      setPwFeedback({ type: 'err', text: 'يرجى إدخال كلمة المرور الحالية (أو المؤقتة).' });
      return;
    }
    if (newPassword.length < 6 || !newPassword.trim()) {
      setPwFeedback({ type: 'err', text: 'كلمة المرور الجديدة يجب أن تكون 6 خانات على الأقل.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwFeedback({ type: 'err', text: 'كلمتا المرور الجديدتان غير متطابقتين.' });
      return;
    }

    setPwBusy(true);
    try {
      await dataAdapter.changeOwnPasswordWithCurrent(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwFeedback({
        type: 'ok',
        text: 'تم تغيير كلمة المرور الخاصة بك بنجاح.',
      });
    } catch (err) {
      setPwFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر تغيير كلمة المرور.',
      });
    } finally {
      setPwBusy(false);
    }
  };

  const handleAdminGenerateWorkerPassword = async () => {
    if (!dashboard || !isAdminPreview) return;
    setAdminPassError('');
    setAdminPassBusy(true);
    try {
      const w = dashboard.worker;
      const result = w.auth_user_id
        ? await dataAdapter.adminManageUser({
            action: 'reset_random_password',
            user_id: w.auth_user_id,
          })
        : await dataAdapter.adminManageUser({
            action: 'create_account',
            role: 'worker',
            full_name: w.full_name,
            phone: w.phone ?? '',
            gender: w.gender === 'female' ? 'female' : 'male',
            worker_id: w.id,
          });
      if (!result.ok || !result.temp_password) {
        setAdminPassError(result.message ?? 'تعذّر توليد كلمة سر مؤقتة.');
        return;
      }
      setAdminPassModalOpen(false);
      setAdminTempCreds({
        workerName: w.full_name,
        phone: w.phone ?? '',
        password: result.temp_password,
      });
      await refreshDashboard();
    } catch (err) {
      setAdminPassError(err instanceof Error ? err.message : 'حدث خطأ أثناء إعادة التعيين.');
    } finally {
      setAdminPassBusy(false);
    }
  };

  const handleAdminSetManualWorkerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dashboard || !isAdminPreview) return;
    setAdminPassError('');
    if (adminManualPass.length < 6 || !adminManualPass.trim()) {
      setAdminPassError('كلمة السر يجب أن تكون 6 خانات على الأقل.');
      return;
    }
    setAdminPassBusy(true);
    try {
      const w = dashboard.worker;
      const result = w.auth_user_id
        ? await dataAdapter.adminManageUser({
            action: 'set_password',
            user_id: w.auth_user_id,
            new_password: adminManualPass,
          })
        : await dataAdapter.adminManageUser({
            action: 'create_account',
            role: 'worker',
            full_name: w.full_name,
            phone: w.phone ?? '',
            gender: w.gender === 'female' ? 'female' : 'male',
            password: adminManualPass,
            worker_id: w.id,
          });
      if (!result.ok) {
        setAdminPassError(result.message ?? 'تعذّر حفظ كلمة السر.');
        return;
      }
      const savedPass = adminManualPass;
      setAdminManualPass('');
      setAdminPassModalOpen(false);
      setAdminTempCreds({
        workerName: w.full_name,
        phone: w.phone ?? '',
        password: savedPass,
      });
      await refreshDashboard();
    } catch (err) {
      setAdminPassError(err instanceof Error ? err.message : 'حدث خطأ أثناء الحفظ.');
    } finally {
      setAdminPassBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (isAdminPreview) {
      exitAdminPreview('/admin?tab=profiles');
      return;
    }
    await dataAdapter.signOut();
    setUnreadCount(0);
    navigate('/worker/login', { replace: true });
  };

  if (!authChecked) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="h-44 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
      </div>
    );
  }

  if (!hasWorkerSession) {
    return <Navigate to="/worker/login" replace />;
  }

  if (!dashboard) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="space-y-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 shadow-[var(--shadow-card)]">
          <p className="text-sm font-black text-[var(--text-primary)]">
            لم يتم ربط ملف مهني بهذا الحساب بعد.
          </p>
          <p className="text-xs leading-6 text-[var(--text-secondary)]">
            تواصل مع فريق عون عبر واتساب لتفعيل ملفك أو انضم كمقدّم خدمة جديد.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <a
              href={buildWhatsAppUrl(
                supportPhone,
                'السلام عليكم، أرجو ربط حسابي بملف مقدّم الخدمة.'
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white"
            >
              واتساب الدعم
            </a>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="rounded-2xl border border-[var(--border-soft)] px-4 py-2.5 text-xs font-bold text-[var(--text-primary)]"
            >
              تسجيل الخروج
            </button>
          </div>
          <button
            type="button"
            onClick={switchToCustomerUI}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-bold text-[var(--text-secondary)]"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>العودة إلى واجهة العميل</span>
          </button>
        </div>
      </div>
    );
  }

  const { worker, orders, notifications } = dashboard;
  const workerGender = worker.gender === 'female' ? 'female' : 'male';
  const statusInfo = STATUS_META[worker.status];
  const supportWhatsAppUrl = buildWhatsAppUrl(
    supportPhone,
    `مرحباً فريق عون، أنا مقدّم الخدمة: ${worker.full_name}`
  );

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl space-y-4 overflow-x-clip px-3.5 pb-[max(7.5rem,calc(6.5rem+env(safe-area-inset-bottom)))] pt-4 sm:px-6 sm:pt-5">
      {/* شريط الترحيب بعد إتمام التسجيل الإجباري مباشرة */}
      {showWelcomeBanner && (
        <div className="flex items-start gap-2.5 rounded-3xl border border-emerald-500/35 bg-emerald-500/12 p-4 text-xs font-bold leading-6 text-[var(--text-primary)] shadow-[var(--shadow-card)] sm:text-sm">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p className="flex-1">
            تم استلام بياناتك ووثائقك بنجاح وهي الآن قيد المراجعة لدى فريق عون. يمكنك الآن تنسيق ملفك المهني (الصورة، النبذة، وصور أعمالك) وحفظه بانتظار الاعتماد.
          </p>
          <button
            type="button"
            onClick={() => setShowWelcomeBanner(false)}
            aria-label="إغلاق التنبيه"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {visibleFeedback && (
        <div
          role={visibleFeedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-2xl border px-4 py-3 text-xs font-bold leading-5 ${
            visibleFeedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-[var(--brand-emergency)]/30 bg-[var(--brand-emergency-soft)] text-[var(--brand-emergency)]'
          }`}
        >
          {visibleFeedback.text}
        </div>
      )}

      {/* ==================================================================
          التبويب 1: مهامي
          ================================================================== */}
      {activeTab === 'orders' && (
        <section className="min-w-0 space-y-4">
          {/* شريط الإحصاءات الأحمر المقسّم + زر التوفر اليومي */}
          <div className="card-3d card-3d-primary min-w-0 overflow-hidden rounded-3xl bg-[var(--brand-primary)] text-white">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                {effectiveAvatarPreviewSrc ? (
                  <img
                    src={effectiveAvatarPreviewSrc}
                    alt={worker.full_name}
                    className="h-11 w-11 shrink-0 rounded-2xl border border-white/25 object-cover"
                  />
                ) : (
                  <DefaultAvatar
                    gender={workerGender}
                    size="sm"
                    className="h-11 w-11 border-white/25 bg-white/15 text-white/90"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-base font-black text-white sm:text-lg">
                    {worker.full_name}
                  </h1>
                  <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-black text-white">
                    {statusInfo.label}
                  </span>
                </div>
              </div>
              <span className="shrink-0 rounded-xl bg-black/15 px-2.5 py-1 text-[10px] font-bold text-white/95">
                خبرة {worker.experience_years} سنوات
              </span>
            </div>

            <div className="mt-4 grid min-w-0 grid-cols-2 divide-x divide-x-reverse divide-white/25 border-t border-white/20 py-3">
              <div className="min-w-0 px-2 text-center sm:px-3">
                <span className="block text-[11px] font-bold text-white/85">
                  الطلبات المكتملة
                </span>
                <strong className="mt-0.5 block text-2xl font-black text-white">
                  {worker.completed_orders_count}
                </strong>
              </div>
              <div className="px-3 text-center">
                <span className="block text-[11px] font-bold text-white/85">
                  التقييم العام
                </span>
                <strong className="mt-0.5 inline-flex items-center justify-center gap-1 text-2xl font-black text-white">
                  <Star className="h-4.5 w-4.5 fill-amber-300 text-amber-300" />
                  <span>{Number(worker.avg_rating || 0).toFixed(1)}</span>
                </strong>
              </div>
            </div>

            <div className="bg-black/15 p-3">
              <button
                type="button"
                onClick={() => void handleToggleAvailability()}
                disabled={busyMessage === 'avail'}
                className={`flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-black transition active:scale-[0.98] ${
                  worker.is_available_today
                    ? 'bg-emerald-500 text-white shadow-sm hover:bg-emerald-600'
                    : 'bg-white/18 text-white hover:bg-white/28'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    worker.is_available_today ? 'bg-white' : 'bg-amber-300'
                  }`}
                />
                <span>
                  {worker.is_available_today ? 'متاح اليوم' : 'مشغول'}
                </span>
              </button>
            </div>
          </div>

          {worker.status === 'pending_review' && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs font-bold leading-6 text-[var(--text-primary)]">
              <Clock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600 dark:text-amber-300" />
              <span>
                حسابك ما زال <strong>قيد المراجعة</strong> لدى فريق عون — لن تصلك مهام جديدة إلا بعد اعتماد الحساب. يمكنك الآن تجهيز تبويب «ملفي المهني» بانتظار الاعتماد.
              </span>
            </div>
          )}

          {worker.status === 'needs_docs' && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-orange-500/35 bg-orange-500/10 p-3.5 text-xs font-bold leading-6 text-[var(--text-primary)]">
              <Clock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-orange-600 dark:text-orange-300" />
              <span>
                طلبك بحالة <strong>ناقص وثائق / يحتاج استكمال</strong>. يرجى التواصل مع فريق عون عبر تبويب «حسابي» (أو عبر المندوب الذي سجّلك) لاستكمال الوثائق المطلوبة.
              </span>
            </div>
          )}

          {worker.status === 'rejected' && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs font-bold leading-6 text-rose-700 dark:text-rose-300">
              تم رفض تفعيل الحساب حالياً. يرجى التواصل مع دعم فريق عون عبر تبويب «حسابي» لمعرفة السبب.
            </div>
          )}

          {worker.status === 'suspended' && (
            <div className="rounded-2xl border border-slate-500/35 bg-slate-500/10 p-3.5 text-xs font-bold leading-6 text-[var(--text-primary)]">
              حسابك موقوف مؤقتاً. يرجى التواصل مع فريق عون لإعادة التفعيل.
            </div>
          )}

          <p className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3.5 py-2.5 text-[11px] font-bold text-[var(--text-secondary)]">
            معرفة الموقع الدقيق للعميل والتنسيق يتم عن طريق فريق عون فقط لحماية خصوصية الطرفين.
          </p>

          {orders.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center shadow-[var(--shadow-card)]">
              <p className="text-sm font-black text-[var(--text-primary)]">
                لا توجد مهام مسندة إليك حالياً
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {worker.status === 'approved'
                  ? 'أبقِ حالتك «متاح اليوم» لتصلك الطلبات المناسبة في منطقتك فور توفرها.'
                  : 'ستبدأ المهام بالوصول فور اعتماد ملفك من فريق عون.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order, idx) => (
                <article
                  key={order.id}
                  style={{ '--stagger-i': Math.min(idx, 8) } as CSSProperties}
                  className="stagger-item card-3d min-w-0 space-y-3 overflow-hidden rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          dir="ltr"
                          className="rounded-lg bg-[var(--brand-primary-soft)] px-2 py-0.5 text-xs font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
                        >
                          {order.order_code}
                        </span>
                        {order.is_emergency && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-emergency)] px-2 py-0.5 text-[10px] font-black text-white">
                            <Zap className="h-3 w-3 fill-white" />
                            <span>طوارئ 24 ساعة</span>
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1.5 break-words text-sm font-black text-[var(--text-primary)]">
                        {order.service_name}
                      </h2>
                    </div>

                    <span className="max-w-full shrink-0 break-words rounded-full border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--text-primary)]">
                      {ORDER_STATUS_AR[order.status] ?? order.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 rounded-2xl bg-[var(--surface-bg)] p-3 text-xs sm:grid-cols-2">
                    <p className="flex min-w-0 items-start gap-1.5 font-semibold text-[var(--text-primary)]">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-accent)]" />
                      <span className="min-w-0 break-words">{order.general_area}</span>
                    </p>
                    <p className="flex min-w-0 items-start gap-1.5 font-semibold text-[var(--text-primary)]">
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-accent)]" />
                      <span className="min-w-0 break-words">{order.scheduled_at_note || order.preferred_time}</span>
                    </p>
                  </div>

                  {/* أجر مقدّم الخدمة المتفق عليه فقط — بلا عمولة وبلا رقم أو موقع العميل الدقيق */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--brand-accent)]/30 bg-[var(--brand-accent-soft)] px-3.5 py-2.5">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      أجرتك الصافية المتفق عليها
                    </span>
                    <strong className="text-sm font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                      {formatYer(order.worker_wage)}
                    </strong>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {order.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => void handleMarkOrderDone(order.id)}
                        disabled={busyMessage === order.id}
                        className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-black text-white transition hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {busyMessage === order.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                        <span>تم إنجاز الطلب — يرجى مراجعة وتحويل المبلغ</span>
                      </button>
                    )}

                    {isAdminPreview && (
                      <button
                        type="button"
                        onClick={() => exitAdminPreview('/admin?tab=orders')}
                        className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] px-4 py-2.5 text-xs font-black text-[var(--brand-primary)] transition hover:bg-[var(--brand-primary)] hover:text-white dark:text-[var(--brand-accent)]"
                      >
                        <ClipboardList className="h-4 w-4" />
                        <span>إدارة الطلب من اللوحة</span>
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ==================================================================
          التبويب 2: مستحقاتي
          ================================================================== */}
      {activeTab === 'payouts' && (
        <section className="min-w-0 space-y-4">
          <div>
            <h1 className="text-lg font-black text-[var(--text-primary)] sm:text-xl">
              مستحقاتي المالية
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              ملخص أجورك المعلّقة والمحوّلة عبر فريق عون
            </p>
          </div>

          <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:gap-3">
            <div className="card-3d min-w-0 rounded-3xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] p-3.5 sm:p-4">
              <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-white">
                <Clock className="h-4.5 w-4.5" />
              </div>
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                إجمالي المعلّق عند عون
              </span>
              <strong className="mt-1 block break-words text-base font-black text-[var(--text-primary)] sm:text-xl">
                {formatYer(payoutSummary.pendingTotal)}
              </strong>
            </div>
            <div className="card-3d min-w-0 rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 sm:p-4">
              <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Wallet className="h-4.5 w-4.5" />
              </div>
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                إجمالي المحوّل
              </span>
              <strong className="mt-1 block break-words text-base font-black text-emerald-700 dark:text-emerald-300 sm:text-xl">
                {formatYer(payoutSummary.paidTotal)}
              </strong>
            </div>
          </div>

          <p className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3.5 py-2.5 text-[11px] font-semibold leading-5 text-[var(--text-secondary)]">
            تُحوّل مستحقاتك بعد إتمام العمل ومراجعة عون وتأكيد العميل، وتُخصم رسوم الحوالة (إن وُجدت) من الأجر المتفق عليه.
          </p>

          {payoutSummary.eligible.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)] shadow-[var(--shadow-card)]">
              لا توجد حوالات أو مستحقات مسجّلة حتى الآن.
            </div>
          ) : (
            <div className="space-y-2.5">
              {payoutSummary.eligible.map((item) => (
                <article
                  key={item.id}
                  className="card-3d min-w-0 space-y-1.5 overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span dir="ltr" className="min-w-0 flex-1 break-words text-right font-black text-[var(--text-primary)]">
                      {item.order_code} — {item.service_name}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                        item.worker_payout_status === 'paid'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {item.worker_payout_status === 'paid' ? 'تم التحويل' : 'معلّق'}
                    </span>
                  </div>
                  <p className="font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                    الأجر: {formatYer(item.worker_wage)}
                  </p>
                  {item.payout_method && (
                    <p className="break-words text-[var(--text-secondary)]">
                      طريقة الصرف: <strong className="text-[var(--text-primary)]">{PAYOUT_METHOD_LABELS[item.payout_method]}</strong>
                    </p>
                  )}
                  {item.payout_ref_number && (
                    <p className="break-words text-[var(--text-secondary)]">
                      رقم العملية / الحوالة:{' '}
                      <span dir="ltr" className="inline-block break-all font-bold text-[var(--text-primary)]">
                        {item.payout_ref_number}
                      </span>
                    </p>
                  )}
                  {item.payout_date && (
                    <p className="text-[var(--text-secondary)]">
                      تاريخ التحويل:{' '}
                      {new Date(item.payout_date).toLocaleDateString('ar-YE', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                  )}
                  {item.transfer_fee_note && (
                    <p className="break-words rounded-xl bg-[var(--surface-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                      ملاحظة رسوم الحوالة: {item.transfer_fee_note}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ==================================================================
          التبويب 3: ملفي المهني (المعاينة المرتّبة + التعديل والتنسيق)
          ================================================================== */}
      {activeTab === 'profile' && (
        <section className="min-w-0 space-y-4">
          {isAdminPreview && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--brand-primary)]/30 bg-[var(--brand-primary-soft)] px-4 py-3 text-xs font-bold leading-5 text-[var(--text-primary)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              <span className="min-w-0 break-words">
                التغييرات التي تحفظها هنا تُطبَّق فوراً في ملف هذا الحساب وبصلاحية الإدارة (دون تفعيل تنبيه «تحديثات للمراجعة»).
              </span>
            </div>
          )}

          {/* معاينة بطاقة الملف المهني كما يراها فريق عون فقط */}
          <div className="card-3d min-w-0 overflow-hidden rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--brand-secondary)] px-4 py-2.5 text-[11px] font-extrabold text-white">
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span className="truncate">معاينة ملفك المهني (كما يراه فريق عون)</span>
              </span>
              <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[10px]">
                خاص بإدارة عون
              </span>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                {effectiveAvatarPreviewSrc ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewImg({
                        src: effectiveAvatarPreviewSrc,
                        title: `الصورة الشخصية — ${worker.full_name}`,
                      })
                    }
                    className="shrink-0 overflow-hidden rounded-2xl border border-[var(--border-soft)] shadow-xs"
                  >
                    <img
                      src={effectiveAvatarPreviewSrc}
                      alt={worker.full_name}
                      className="h-18 w-18 object-cover sm:h-20 sm:w-20"
                    />
                  </button>
                ) : (
                  <DefaultAvatar gender={workerGender} size="lg" className="sm:h-20 sm:w-20" />
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h1 className="truncate text-base font-black text-[var(--text-primary)] sm:text-lg">
                      {worker.full_name}
                    </h1>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${statusInfo.className}`}
                    >
                      {statusInfo.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                        workerGender === 'female'
                          ? 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300'
                          : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      }`}
                    >
                      {workerGender === 'female' ? 'أنثى' : 'ذكر'}
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    خبرة {worker.experience_years} سنوات
                    {worker.profile_update_needs_review && (
                      <span className="mr-1.5 inline-block rounded-full bg-[var(--brand-primary-soft)] px-2 py-0.5 text-[10px] font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                        تحديث قيد مراجعة الإدارة
                      </span>
                    )}
                  </p>

                  {editingBio.trim() ? (
                    <p className="break-words text-xs leading-5 text-[var(--text-primary)]">
                      {editingBio.trim()}
                    </p>
                  ) : (
                    <p className="text-[11px] italic text-[var(--text-secondary)]">
                      أضف نبذة مهنية قصيرة بالأسفل ليظهر ملفك بشكل احترافي أمام فريق عون.
                    </p>
                  )}
                </div>
              </div>

              {previewTradeLabels.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {previewTradeLabels.map((label, idx) => (
                    <span
                      key={`${label}-${idx}`}
                      className="max-w-full break-words rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)]"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              )}

              {(keptWorkPaths.length > 0 || pendingWorkPhotos.length > 0) && (
                <div className="grid min-w-0 grid-cols-3 gap-2">
                  {keptWorkPaths.map((path, idx) => {
                    const src = signedWorkUrls[path];
                    if (!src) {
                      return (
                        <div
                          key={path}
                          className="flex aspect-square w-full items-center justify-center rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] text-[10px] text-[var(--text-secondary)]"
                        >
                          جاري التحميل...
                        </div>
                      );
                    }
                    return (
                      <button
                        key={path}
                        type="button"
                        onClick={() => setPreviewImg({ src, title: `عمل ${idx + 1}` })}
                        className="aspect-square w-full overflow-hidden rounded-xl border border-[var(--border-soft)]"
                      >
                        <img src={src} alt={`عمل ${idx + 1}`} className="h-full w-full object-cover" />
                      </button>
                    );
                  })}
                  {pendingWorkPhotos.map((src, idx) => (
                    <button
                      key={`pending-${idx}`}
                      type="button"
                      onClick={() => setPreviewImg({ src, title: `عمل جديد ${idx + 1}` })}
                      className="relative aspect-square w-full overflow-hidden rounded-xl border border-[var(--brand-primary)]/45"
                    >
                      <img src={src} alt={`عمل جديد ${idx + 1}`} className="h-full w-full object-cover" />
                      <span className="absolute bottom-1 right-1 rounded-md bg-[var(--brand-primary)] px-1.5 py-0.5 text-[9px] font-black text-white">
                        جديدة
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* سطر طمأنة الخصوصية */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs font-bold leading-5 text-[var(--text-primary)]">
            <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              ملفك المهني وبياناتك محفوظة ومرئية لفريق عون فقط، ولا تُعرض للعملاء.
            </span>
          </div>

          {/* 1) تعديل الصورة الشخصية */}
          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <h2 className="mb-3 text-sm font-black text-[var(--text-primary)]">
              الصورة الشخصية (اختياري)
            </h2>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleSelectAvatar(e)}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-3.5">
              {effectiveAvatarPreviewSrc ? (
                <img
                  src={effectiveAvatarPreviewSrc}
                  alt="الصورة الشخصية"
                  className="h-16 w-16 rounded-2xl border border-[var(--border-soft)] object-cover"
                />
              ) : (
                <DefaultAvatar gender={workerGender} size="lg" />
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={compressingTarget === 'avatar'}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                  >
                    {compressingTarget === 'avatar' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {effectiveAvatarPreviewSrc ? 'تغيير الصورة الشخصية' : 'رفع صورة شخصية'}
                    </span>
                  </button>
                  {effectiveAvatarPreviewSrc && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>إزالة والعودة للافتراضية</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                  الافتراضي صورة أنيقة بدون أي ملامح وجه — يمكنك الإبقاء عليها أو رفع صورتك بأمان (مشفّرة لفريق عون فقط).
                </p>
              </div>
            </div>
          </div>

          {/* 2) النبذة المهنية القصيرة */}
          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="worker-bio-input"
                className="text-sm font-black text-[var(--text-primary)]"
              >
                النبذة المهنية (خبرتك والأعمال التي تتقنها)
              </label>
              <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                {editingBio.length}/{MAX_BIO_LENGTH}
              </span>
            </div>
            <textarea
              id="worker-bio-input"
              rows={3}
              maxLength={MAX_BIO_LENGTH}
              value={editingBio}
              onChange={(e) => setEditingBio(e.target.value)}
              placeholder="اكتب نبذة مختصرة عن سنوات خبرتك، أدواتك، ونوع الأعمال التي تبدع فيها..."
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-3 text-xs leading-6 text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)] sm:text-sm"
            />
          </div>

          {/* 3) تعديل المهن باستخدام TradeAccordionPicker */}
          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <h2 className="mb-3 text-sm font-black text-[var(--text-primary)]">
              المهن والخبرات
            </h2>
            <TradeAccordionPicker
              mode="multi"
              categories={categories}
              trades={trades}
              selectedTradeIds={editingTrades}
              customText={editingCustomTrade}
              onToggleTrade={(tradeId) =>
                setEditingTrades((prev) =>
                  prev.includes(tradeId)
                    ? prev.filter((id) => id !== tradeId)
                    : [...prev, tradeId]
                )
              }
              onCustomTextChange={setEditingCustomTrade}
              customInputLabel="مهن إضافية يدوياً (اختياري — مفصولة بفاصلة)"
              customInputPlaceholder="مثال: تركيب ألواح طاقة، صيانة مولدات..."
            />
          </div>

          {/* 4) معرض صور الأعمال (حتى 6 صور اختيارية) */}
          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-[var(--text-primary)]">
                معرض صور الأعمال ({totalWorkPhotosCount}/{MAX_WORK_PHOTOS})
              </h2>
            </div>
            <p className="mb-3 text-[11px] font-medium leading-5 text-[var(--text-secondary)]">
              ارفع صوراً حقيقية وواضحة من أعمالك السابقة ليبقى ملفك واضحاً وموثّقاً أمام فريق عون عند ترشيح الطلبات.
            </p>
            <input
              ref={workInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleSelectWorkPhoto(e)}
              className="hidden"
            />
            <div className="grid min-w-0 grid-cols-3 gap-2">
              {keptWorkPaths.map((path, idx) => (
                <div
                  key={path}
                  className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)]"
                >
                  {signedWorkUrls[path] ? (
                    <img
                      src={signedWorkUrls[path]}
                      alt={`عمل سابق ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[10px] text-[var(--text-secondary)]">
                      جاري التحميل...
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setKeptWorkPaths((prev) => prev.filter((item) => item !== path))
                    }
                    aria-label="حذف الصورة"
                    className="absolute left-1.5 top-1.5 rounded-lg bg-black/75 p-1 text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              {pendingWorkPhotos.map((src, idx) => (
                <div
                  key={`new-${idx}`}
                  className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[var(--brand-primary)]/45 bg-[var(--surface-bg)]"
                >
                  <img
                    src={src}
                    alt={`صورة عمل جديدة ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-1 right-1 rounded-md bg-[var(--brand-primary)] px-1.5 py-0.5 text-[9px] font-black text-white">
                    بانتظار الحفظ
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingWorkPhotos((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="حذف الصورة الجديدة"
                    className="absolute left-1.5 top-1.5 rounded-lg bg-black/75 p-1 text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              {totalWorkPhotosCount < MAX_WORK_PHOTOS && (
                <button
                  type="button"
                  onClick={() => workInputRef.current?.click()}
                  disabled={compressingTarget === 'work'}
                  className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] text-[11px] font-bold text-[var(--text-secondary)] transition hover:border-[var(--brand-primary)]/60 hover:text-[var(--text-primary)]"
                >
                  {compressingTarget === 'work' ? (
                    <Loader2 className="h-4.5 w-4.5 animate-spin text-[var(--brand-primary)]" />
                  ) : (
                    <ImagePlus className="h-5 w-5 text-[var(--brand-primary)]" />
                  )}
                  <span>إضافة صورة</span>
                </button>
              )}
            </div>
          </div>

          {/* 5) قسم الوثائق والعنوان الدقيق (حالة التوثيق فقط) */}
          <div className="flex items-start gap-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--text-primary)]">
              <Lock className="h-4.5 w-4.5" />
            </span>
            <div className="space-y-1 text-xs">
              <h2 className="font-black text-[var(--text-primary)]">
                الوثائق والعنوان الدقيق
              </h2>
              <p className="inline-flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>تم رفع الوثائق — سرّية لدى إدارة عون</span>
              </p>
              <p className="text-[11px] leading-5 text-[var(--text-secondary)]">
                لا تُعرض صور هويتك أو عنوانك الدقيق أو رقم هاتفك لأي طرف خارجي. لتحديث الوثائق أو العنوان يرجى التواصل مع فريق عون عبر تبويب «حسابي».
              </p>
            </div>
          </div>

          {/* زر الحفظ الرئيسي */}
          <button
            type="button"
            onClick={() => void handleSaveProfile()}
            disabled={savingProfile || compressingTarget !== null}
            className="card-3d card-3d-primary flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-4 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            {savingProfile ? (
              <>
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
                <span>جاري حفظ الملف المهني...</span>
              </>
            ) : (
              <>
                <Save className="h-4.5 w-4.5" />
                <span>
                  {isProfileDirty ? 'حفظ الملف المهني (تعديلات غير محفوظة)' : 'حفظ الملف المهني'}
                </span>
              </>
            )}
          </button>
        </section>
      )}

      {/* ==================================================================
          التبويب 4: حسابي
          ================================================================== */}
      {activeTab === 'account' && (
        <section className="min-w-0 space-y-4">
          {/* مركز الإشعارات داخل التطبيق */}
          <div className="min-w-0 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                  <Bell className="h-4 w-4" />
                </span>
                <h1 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                  الإشعارات
                </h1>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[var(--brand-emergency)] px-2 py-0.5 text-[10px] font-black text-white">
                    {unreadCount} غير مقروء
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllNotificationsRead()}
                  className="text-[11px] font-extrabold text-[var(--brand-primary)] hover:underline dark:text-[var(--brand-accent)]"
                >
                  تعليم الكل كمقروء
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] p-6 text-center text-xs font-bold text-[var(--text-secondary)]">
                لا توجد إشعارات حالياً.
              </div>
            ) : (
              <div className="space-y-2.5">
                {notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={`rounded-2xl border p-3.5 ${
                      notif.is_read
                        ? 'border-[var(--border-soft)] bg-[var(--surface-bg)]'
                        : 'border-[var(--brand-accent)]/45 bg-[var(--brand-accent-soft)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words text-xs font-black text-[var(--text-primary)] sm:text-sm">
                          {notif.title}
                        </h3>
                        <p className="mt-1 break-words text-xs leading-5 text-[var(--text-secondary)]">
                          {notif.body}
                        </p>
                      </div>
                      {!notif.is_read && (
                        <button
                          type="button"
                          onClick={() => void handleMarkNotificationRead(notif.id)}
                          className="shrink-0 rounded-xl bg-[var(--surface-card)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
                        >
                          تمت القراءة
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* قسم تغيير كلمة المرور الخاصة بي — يظهر فقط لمقدّم الخدمة نفسه (وليس في وضع الإدارة) */}
          {!isAdminPreview && (
            <form
              onSubmit={handleChangeOwnPassword}
              className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5"
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                  <KeyRound className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-black text-[var(--text-primary)]">
                    تغيير كلمة المرور الخاصة بي
                  </h2>
                  <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                    أدخل كلمة المرور الحالية (أو المؤقتة المستلَمة من إدارة عون) ثم اختر كلمة سر جديدة خاصة بك.
                  </p>
                </div>
              </div>

              {pwFeedback && (
                <div
                  role={pwFeedback.type === 'err' ? 'alert' : 'status'}
                  className={`rounded-2xl border px-3.5 py-2.5 text-xs font-bold ${
                    pwFeedback.type === 'ok'
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] text-[var(--brand-emergency)]'
                  }`}
                >
                  {pwFeedback.text}
                </div>
              )}

              <div className="space-y-2.5">
                <input
                  type="password"
                  dir="ltr"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="كلمة المرور الحالية / المؤقتة"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-left text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
                  required
                />
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="password"
                    dir="ltr"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="كلمة المرور الجديدة (6 خانات+)"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-left text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
                    required
                  />
                  <input
                    type="password"
                    dir="ltr"
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="تأكيد كلمة المرور الجديدة"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-left text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={pwBusy}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                {pwBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                <span>حفظ كلمة المرور الجديدة</span>
              </button>
            </form>
          )}

          {/* إدارة حساب الدخول أو التبديل إلى واجهة العميل */}
          {isAdminPreview ? (
            <div className="space-y-3">
              <div className="rounded-3xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-black text-[var(--text-primary)]">
                      إدارة حساب الدخول وكلمة السر (بصلاحية الإدارة)
                    </h2>
                    <p className="mt-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                      {worker.has_auth_account ?? Boolean(worker.auth_user_id)
                        ? 'هذا الحساب يمتلك بيانات دخول مفعّلة — يمكنك إعادة تعيين كلمة سر مؤقتة جديدة.'
                        : 'هذا الملف لا يملك حساب دخول بعد (مسجّل عبر المندوب غالباً) — يمكنك إنشاؤه الآن.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminPassError('');
                      setAdminManualPass('');
                      setAdminPassModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>إنشاء / إعادة تعيين كلمة سر الدخول</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => exitAdminPreview('/admin?tab=profiles')}
                className="card-3d flex w-full items-center justify-between gap-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--brand-secondary)] p-4 text-right text-white transition hover:opacity-95"
              >
                <div>
                  <span className="block text-sm font-black">العودة للملفات</span>
                  <span className="mt-0.5 block text-[11px] font-medium text-slate-300">
                    إنهاء وضع الاستعراض والعودة إلى تبويب «الملفات» مع بقاء جلسة الإدارة مفعّلة.
                  </span>
                </div>
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                  <ArrowRight className="h-5 w-5" />
                </span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={switchToCustomerUI}
              className="card-3d flex w-full items-center justify-between gap-3 rounded-3xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] p-4 text-right transition hover:border-[var(--brand-primary)]"
            >
              <div>
                <span className="block text-sm font-black text-[var(--text-primary)]">
                  التبديل إلى واجهة العميل (أطلب خدمة)
                </span>
                <span className="mt-0.5 block text-[11px] font-medium text-[var(--text-secondary)]">
                  تبقى جلسة دخولك محفوظة، ويمكنك العودة مباشرة بالضغط على «حسابي المهني».
                </span>
              </div>
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary)] text-white">
                <ArrowRight className="h-5 w-5" />
              </span>
            </button>
          )}

          {/* الإعدادات والدعم وتسجيل الخروج */}
          <div className="overflow-hidden rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]">
            <div className="divide-y divide-[var(--border-soft)] text-xs font-bold">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
                <span className="min-w-0 text-[var(--text-primary)]">تبديل المظهر</span>
                <ThemeToggle />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
                <div className="min-w-0">
                  <span className="block text-[var(--text-primary)]">دعم فريق عون</span>
                  <span dir="ltr" className="block text-[11px] font-medium text-[var(--text-secondary)]">
                    {supportPhone}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={`tel:${supportPhone}`}
                    className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-muted)] px-2.5 py-2 text-[var(--text-primary)]"
                  >
                    <Phone className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                    <span>اتصال</span>
                  </a>
                  <a
                    href={supportWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-white transition hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>واتساب</span>
                  </a>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleShareApp()}
                className="flex w-full items-center justify-between px-4 py-3.5 text-[var(--text-primary)] transition hover:bg-[var(--surface-bg)]"
              >
                <span>شارك تطبيق عون</span>
                <Share2 className="h-4 w-4 text-[var(--brand-accent)]" />
              </button>

              {isAdminPreview ? (
                <button
                  type="button"
                  onClick={() => exitAdminPreview('/admin?tab=profiles')}
                  className="flex w-full items-center justify-between px-4 py-4 text-[var(--brand-primary)] transition hover:bg-[var(--brand-primary-soft)] dark:text-[var(--brand-accent)]"
                >
                  <span>العودة للملفات (إبقاء جلسة الإدارة)</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center justify-between px-4 py-4 text-rose-600 transition hover:bg-rose-500/8 dark:text-rose-400"
                >
                  <span>تسجيل الخروج</span>
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* نافذة إدارة كلمة سر الدخول من داخل وضع الإدارة */}
      {isAdminPreview && adminPassModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => !adminPassBusy && setAdminPassModalOpen(false)}
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[var(--text-primary)]">
                {worker.auth_user_id ? 'إعادة تعيين كلمة السر' : 'إنشاء حساب دخول جديد'}
              </h3>
              <button
                type="button"
                disabled={adminPassBusy}
                onClick={() => setAdminPassModalOpen(false)}
                className="rounded-lg p-1 text-[var(--text-secondary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p className="text-xs leading-5 text-[var(--text-secondary)]">
              الحساب: <strong className="text-[var(--text-primary)]">{worker.full_name}</strong> — لا تُعرض كلمة السر القديمة أبداً.
            </p>
            <button
              type="button"
              disabled={adminPassBusy}
              onClick={() => void handleAdminGenerateWorkerPassword()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-4 py-3 text-xs font-black text-white disabled:opacity-60"
            >
              {adminPassBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              <span>توليد كلمة سر عشوائية مؤقتة</span>
            </button>
            <form
              onSubmit={handleAdminSetManualWorkerPassword}
              className="space-y-2.5 border-t border-[var(--border-soft)] pt-3.5"
            >
              <label className="block text-xs font-bold text-[var(--text-secondary)]">
                أو اكتب كلمة سر جديدة يدوياً (6 خانات+):
              </label>
              <input
                type="text"
                dir="ltr"
                value={adminManualPass}
                onChange={(e) => setAdminManualPass(e.target.value)}
                placeholder="6 خانات أو أكثر"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-sm font-bold outline-none focus:border-[var(--brand-accent)]"
                required
              />
              {adminPassError && (
                <p className="text-xs font-bold text-[var(--brand-emergency)]">{adminPassError}</p>
              )}
              <button
                type="submit"
                disabled={adminPassBusy}
                className="w-full rounded-2xl bg-[var(--brand-secondary)] px-4 py-2.5 text-xs font-black text-white disabled:opacity-60"
              >
                حفظ كلمة السر
              </button>
            </form>
          </div>
        </div>
      )}

      {/* عرض كلمة السر المؤقتة لمرة واحدة في وضع الإدارة */}
      {adminTempCreds && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setAdminTempCreds(null)}
        >
          <div
            className="w-full max-w-sm space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[var(--text-primary)]">
                كلمة السر المؤقتة ({adminTempCreds.workerName})
              </h3>
              <button
                type="button"
                onClick={() => setAdminTempCreds(null)}
                className="rounded-lg p-1 text-[var(--text-secondary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div
              dir="ltr"
              className="rounded-2xl border border-[var(--brand-accent)]/50 bg-[var(--brand-accent-soft)] px-4 py-3 text-center font-mono text-base font-black text-[var(--text-primary)]"
            >
              {adminTempCreds.password}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(adminTempCreds.password);
                  setFeedbackMsg({ type: 'ok', text: 'تم نسخ كلمة السر المؤقتة.' });
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2.5 text-xs font-black"
              >
                <Copy className="h-4 w-4" />
                <span>نسخ</span>
              </button>
              {adminTempCreds.phone && (
                <a
                  href={buildWhatsAppUrl(
                    adminTempCreds.phone,
                    `مرحباً ${adminTempCreds.workerName}، إليك بيانات دخول حسابك المهني في منصة عون:\nرقم الهاتف: ${adminTempCreds.phone}\nكلمة السر المؤقتة: ${adminTempCreds.password}\nيمكنك تغييرها من تبويب «حسابي» بعد الدخول.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-3 py-2.5 text-xs font-black text-white"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>واتساب</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      <ImagePreviewModal
        src={previewImg?.src ?? null}
        title={previewImg?.title}
        onClose={() => setPreviewImg(null)}
      />
    </div>
  );
}
