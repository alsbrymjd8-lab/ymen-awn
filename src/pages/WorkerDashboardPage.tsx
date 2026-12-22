import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  Briefcase,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Zap,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Share2,
  ShieldCheck,
  Star,
  Trash2,
  UserCircle2,
  Wallet,
} from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';
import { dataAdapter } from '../services/dataService';
import type {
  PayoutMethod,
  Trade,
  TradeCategory,
  WorkerDashboardData,
  WorkerNotification,
  WorkerStatusV2,
} from '../types';
import { compressImageToBase64 } from '../utils/image';
import { buildWhatsAppUrl } from '../utils/phone';
import { registerWorkerPushNotifications } from '../utils/pushNotifications';
import {
  clearSelectedRole,
  getRoleGateReturnPath,
  isAppLikeRoleMode,
} from '../utils/rolePreference';

type DashboardTab = 'orders' | 'payouts' | 'notifications' | 'profile';

const STATUS_META: Record<
  WorkerStatusV2,
  { label: string; className: string }
> = {
  pending_review: {
    label: 'قيد المراجعة',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  approved: {
    label: 'معتمد',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  rejected: {
    label: 'مرفوض',
    className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  suspended: {
    label: 'موقوف',
    className: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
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

export function WorkerDashboardPage() {
  const navigate = useNavigate();

  const [authChecked, setAuthChecked] = useState(false);
  const [hasWorkerSession, setHasWorkerSession] = useState(false);
  const [dashboard, setDashboard] = useState<WorkerDashboardData | null>(null);
  const [categories, setCategories] = useState<TradeCategory[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [signedWorkUrls, setSignedWorkUrls] = useState<Record<string, string>>({});
  const [supportPhone, setSupportPhone] = useState('774347612');

  const [activeTab, setActiveTab] = useState<DashboardTab>('orders');
  const [busyMessage, setBusyMessage] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // تعديل المهن والصور
  const [editingTrades, setEditingTrades] = useState<string[]>([]);
  const [editingCustomTrade, setEditingCustomTrade] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const loadWorkPhotoUrls = useCallback(async (paths: string[]) => {
    const map: Record<string, string> = {};
    await Promise.all(
      paths.map(async (path) => {
        const url = await dataAdapter.getSignedFileUrl('worker-docs', path, 600);
        if (url) map[path] = url;
      })
    );
    setSignedWorkUrls(map);
  }, []);

  const refreshDashboard = useCallback(async () => {
    const data = await dataAdapter.getWorkerDashboardData();
    if (data) {
      setDashboard(data);
      setEditingTrades(data.worker.trade_ids);
      setEditingCustomTrade(data.worker.trades_custom.join('، '));
      void loadWorkPhotoUrls(data.worker.work_photo_paths);
    }
  }, [loadWorkPhotoUrls]);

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

        if (!session || session.profile.role !== 'worker') {
          setHasWorkerSession(false);
          setAuthChecked(true);
          return;
        }

        setHasWorkerSession(true);
        const data = await dataAdapter.getWorkerDashboardData();
        if (!active) return;
        if (data) {
          setDashboard(data);
          setEditingTrades(data.worker.trade_ids);
          setEditingCustomTrade(data.worker.trades_custom.join('، '));
          void loadWorkPhotoUrls(data.worker.work_photo_paths);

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
  }, [loadWorkPhotoUrls]);

  // Live notifications subscription (Supabase Realtime / Demo listener)
  useEffect(() => {
    const workerId = dashboard?.worker.id;
    if (!workerId) return;
    const unsubscribe = dataAdapter.subscribeToWorkerNotifications(
      workerId,
      (incoming: WorkerNotification) => {
        setDashboard((prev) => {
          if (!prev) return prev;
          if (prev.notifications.some((n) => n.id === incoming.id)) return prev;
          return {
            ...prev,
            notifications: [incoming, ...prev.notifications],
          };
        });
      }
    );
    return unsubscribe;
  }, [dashboard?.worker.id]);

  const unreadCount = useMemo(
    () => dashboard?.notifications.filter((n) => !n.is_read).length ?? 0,
    [dashboard?.notifications]
  );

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

  const handleToggleAvailability = async () => {
    if (!dashboard) return;
    const next = !dashboard.worker.is_available_today;
    setFeedbackMsg(null);
    setBusyMessage('avail');
    try {
      await dataAdapter.updateWorkerOwnProfile({ is_available_today: next });
      setDashboard((prev) =>
        prev
          ? { ...prev, worker: { ...prev.worker, is_available_today: next } }
          : prev
      );
      setFeedbackMsg({
        type: 'ok',
        text: next ? 'تم تفعيل حالتك: متاح اليوم للشغل.' : 'تم تغيير حالتك إلى: مشغول اليوم.',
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
    setFeedbackMsg(null);
    setBusyMessage(orderId);
    try {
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
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              notifications: prev.notifications.map((n) =>
                n.id === id ? { ...n, is_read: true } : n
              ),
            }
          : prev
      );
    } catch {
      // ignore
    }
  };

  const handleSaveTrades = async () => {
    if (!dashboard) return;
    setSavingProfile(true);
    setFeedbackMsg(null);
    try {
      const customList = editingCustomTrade
        .split(/[،,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      await dataAdapter.updateWorkerOwnProfile({
        trade_ids: editingTrades,
        trades_custom: customList,
      });
      setFeedbackMsg({
        type: 'ok',
        text: 'تم تحديث مهنك بنجاح وإرسال إشعار مراجعة لإدارة عون.',
      });
      await refreshDashboard();
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر حفظ التعديلات.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUploadWorkPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !dashboard) return;
    if (dashboard.worker.work_photo_paths.length >= 3) {
      setFeedbackMsg({ type: 'err', text: 'الحد الأقصى 3 صور أعمال.' });
      return;
    }
    setUploadingPhoto(true);
    setFeedbackMsg(null);
    try {
      const compressed = await compressImageToBase64(file, 1024, 0.78);
      const uploadedPath = await dataAdapter.uploadWorkerWorkPhoto(compressed);
      const nextPaths = [...dashboard.worker.work_photo_paths, uploadedPath];
      await dataAdapter.updateWorkerOwnProfile({ work_photo_paths: nextPaths });
      setFeedbackMsg({
        type: 'ok',
        text: 'تمت إضافة صورة العمل وإرسال تحديث للمراجعة.',
      });
      await refreshDashboard();
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر رفع الصورة.',
      });
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleRemoveWorkPhoto = async (pathToRemove: string) => {
    if (!dashboard) return;
    try {
      const nextPaths = dashboard.worker.work_photo_paths.filter((p) => p !== pathToRemove);
      await dataAdapter.updateWorkerOwnProfile({ work_photo_paths: nextPaths });
      await refreshDashboard();
      setFeedbackMsg({ type: 'ok', text: 'تم حذف الصورة.' });
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر حذف الصورة.',
      });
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

  const handleSignOut = async () => {
    await dataAdapter.signOut();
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
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 shadow-[var(--shadow-card)]">
          <p className="text-sm font-black text-[var(--text-primary)]">
            لم يتم ربط ملف مهني بهذا الحساب بعد.
          </p>
          <p className="mt-1.5 text-xs leading-6 text-[var(--text-secondary)]">
            تواصل مع فريق عون عبر واتساب لتفعيل ملفك أو انضم كمقدّم خدمة جديد.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <a
              href={buildWhatsAppUrl(supportPhone, 'السلام عليكم، أرجو ربط حسابي بملف مقدّم الخدمة.')}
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
              تسجيل خروج
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { worker, orders, notifications } = dashboard;
  const statusInfo = STATUS_META[worker.status];

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-28 pt-4 sm:px-6 sm:pt-6 md:pb-12">
      {/* البطاقة العلوية النظيفة بلمسة 3D */}
      <section className="card-3d overflow-hidden rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]">
        <div className="flex flex-wrap items-center gap-3.5 p-4 sm:p-5">
          <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
            <UserCircle2 className="h-9 w-9" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-black text-[var(--text-primary)] sm:text-xl">
                {worker.full_name}
              </h1>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${statusInfo.className}`}
              >
                {statusInfo.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
              خبرة {worker.experience_years} سنوات
              {worker.profile_update_needs_review
                ? ' • تحديثك الأخير قيد مراجعة الإدارة'
                : ''}
            </p>
          </div>
        </div>

        {/* شريط الإحصاءات المزدوج + زر التوفر اليومي */}
        <div className="grid grid-cols-1 gap-2.5 bg-[var(--brand-secondary)] p-3.5 text-white sm:grid-cols-12 sm:items-center sm:p-4">
          <div className="grid grid-cols-2 divide-x divide-x-reverse divide-white/15 sm:col-span-7">
            <div className="px-3 text-center">
              <span className="block text-[11px] font-medium text-slate-300">
                الطلبات المكتملة
              </span>
              <strong className="mt-0.5 block text-xl font-black text-white">
                {worker.completed_orders_count}
              </strong>
            </div>
            <div className="px-3 text-center">
              <span className="block text-[11px] font-medium text-slate-300">
                التقييم العام
              </span>
              <strong className="mt-0.5 inline-flex items-center justify-center gap-1 text-xl font-black text-[var(--brand-accent)]">
                <Star className="h-4.5 w-4.5 fill-[var(--brand-accent)]" />
                <span>{Number(worker.avg_rating || 0).toFixed(1)}</span>
              </strong>
            </div>
          </div>

          <div className="sm:col-span-5">
            <button
              type="button"
              onClick={() => void handleToggleAvailability()}
              disabled={busyMessage === 'avail'}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-black transition active:scale-[0.98] ${
                worker.is_available_today
                  ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                  : 'bg-white/15 text-slate-100 hover:bg-white/25'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  worker.is_available_today ? 'bg-white' : 'bg-amber-300'
                }`}
              />
              <span>
                {worker.is_available_today ? 'متاح اليوم للشغل' : 'مشغول اليوم'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {feedbackMsg && (
        <div
          className={`rounded-2xl border px-4 py-2.5 text-xs font-bold ${
            feedbackMsg.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'border-[var(--brand-emergency)]/30 bg-[var(--brand-emergency-soft)] text-[var(--brand-emergency)]'
          }`}
        >
          {feedbackMsg.text}
        </div>
      )}

      {/* تبويبات اللوحة */}
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
        {(
          [
            { key: 'orders', label: 'الطلبات المسندة', icon: ClipboardList, badge: 0 },
            { key: 'payouts', label: 'مستحقاتي المالية', icon: Wallet, badge: 0 },
            { key: 'notifications', label: 'الإشعارات', icon: Bell, badge: unreadCount },
            { key: 'profile', label: 'مهني وصوري', icon: Briefcase, badge: 0 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-extrabold transition ${
                active
                  ? 'bg-[var(--brand-accent)] text-white shadow-xs'
                  : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.badge > 0 && (
                <span className="rounded-full bg-[var(--brand-emergency)] px-1.5 py-0.5 text-[10px] font-black text-white">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* تبويب 1: الطلبات المسندة إليّ */}
      {activeTab === 'orders' && (
        <section className="space-y-3">
          <p className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3.5 py-2.5 text-[11px] font-bold text-[var(--text-secondary)]">
            معرفة الموقع الدقيق والتنسيق يتم عن طريق فريق عون فقط.
          </p>

          {orders.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
              لا توجد طلبات مسندة إليك حالياً.
            </div>
          ) : (
            orders.map((order, idx) => (
              <article
                key={order.id}
                style={{ '--stagger-i': Math.min(idx, 8) } as CSSProperties}
                className="stagger-item card-3d space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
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
                    <h3 className="mt-1.5 text-sm font-black text-[var(--text-primary)]">
                      {order.service_name}
                    </h3>
                  </div>

                  <span className="rounded-full border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--text-primary)]">
                    {ORDER_STATUS_AR[order.status] ?? order.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 rounded-2xl bg-[var(--surface-bg)] p-3 text-xs sm:grid-cols-2">
                  <p className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--brand-accent)]" />
                    <span>{order.general_area}</span>
                  </p>
                  <p className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--brand-accent)]" />
                    <span>{order.scheduled_at_note || order.preferred_time}</span>
                  </p>
                </div>

                {/* أجر مقدّم الخدمة المتفق عليه فقط — بلا عمولة ولا سعر إجمالي */}
                <div className="flex items-center justify-between rounded-2xl border border-[var(--brand-accent)]/30 bg-[var(--brand-accent-soft)] px-3.5 py-2.5">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    أجرتك المتفق عليها
                  </span>
                  <strong className="text-sm font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                    {formatYer(order.worker_wage)}
                  </strong>
                </div>

                {order.status === 'confirmed' && (
                  <button
                    type="button"
                    onClick={() => void handleMarkOrderDone(order.id)}
                    disabled={busyMessage === order.id}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-black text-white transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {busyMessage === order.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>تم إنجاز الطلب — يرجى مراجعة وتحويل المبلغ</span>
                  </button>
                )}
              </article>
            ))
          )}
        </section>
      )}

      {/* تبويب 2: مستحقاتي المالية */}
      {activeTab === 'payouts' && (
        <section className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="card-3d rounded-3xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] p-4">
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                المبالغ المعلّقة عند عون
              </span>
              <strong className="mt-1 block text-lg font-black text-[var(--text-primary)]">
                {formatYer(payoutSummary.pendingTotal)}
              </strong>
            </div>
            <div className="card-3d rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                المبالغ المحوّلة
              </span>
              <strong className="mt-1 block text-lg font-black text-emerald-700 dark:text-emerald-400">
                {formatYer(payoutSummary.paidTotal)}
              </strong>
            </div>
          </div>

          {payoutSummary.eligible.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
              لا توجد مستحقات مسجلة بعد.
            </div>
          ) : (
            payoutSummary.eligible.map((item) => (
              <div
                key={item.id}
                className="space-y-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span dir="ltr" className="font-black text-[var(--text-primary)]">
                    {item.order_code} — {item.service_name}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                      item.worker_payout_status === 'paid'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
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
                  <p className="text-[var(--text-secondary)]">
                    طريقة الصرف: {PAYOUT_METHOD_LABELS[item.payout_method]}
                  </p>
                )}
                {item.payout_ref_number && (
                  <p className="text-[var(--text-secondary)]">
                    رقم الحوالة/العملية:{' '}
                    <span dir="ltr" className="font-bold text-[var(--text-primary)]">
                      {item.payout_ref_number}
                    </span>
                  </p>
                )}
                {item.transfer_fee_note && (
                  <p className="text-[var(--text-secondary)]">
                    ملاحظة الرسوم: {item.transfer_fee_note}
                  </p>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {/* تبويب 3: الإشعارات */}
      {activeTab === 'notifications' && (
        <section className="space-y-2.5">
          {notifications.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
              لا توجد إشعارات حالياً.
            </div>
          ) : (
            notifications.map((notif) => (
              <div
                key={notif.id}
                className={`rounded-2xl border p-4 shadow-[var(--shadow-card)] ${
                  notif.is_read
                    ? 'border-[var(--border-soft)] bg-[var(--surface-card)]'
                    : 'border-[var(--brand-accent)]/50 bg-[var(--brand-accent-soft)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black text-[var(--text-primary)] sm:text-sm">
                      {notif.title}
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                      {notif.body}
                    </p>
                  </div>
                  {!notif.is_read && (
                    <button
                      type="button"
                      onClick={() => void handleMarkNotificationRead(notif.id)}
                      className="shrink-0 rounded-xl bg-[var(--surface-card)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
                    >
                      تعليم كمقروء
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* تبويب 4: مهني وصور أعمالي */}
      {activeTab === 'profile' && (
        <section className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs font-bold text-[var(--text-primary)]">
            <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              بيانات الهوية والعنوان الدقيق موثّقة / غير قابلة للتعديل — لتحديثها يرجى التواصل مع فريق عون.
            </span>
          </div>

          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <h3 className="mb-3 text-sm font-black text-[var(--text-primary)]">
              تعديل المهن
            </h3>
            <div className="space-y-2.5">
              {categories.map((cat) => (
                <div key={cat.id}>
                  <p className="mb-1 text-[11px] font-bold text-[var(--text-secondary)]">
                    {cat.name}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {trades
                      .filter((t) => t.category_id === cat.id)
                      .map((trade) => {
                        const selected = editingTrades.includes(trade.id);
                        return (
                          <button
                            key={trade.id}
                            type="button"
                            onClick={() =>
                              setEditingTrades((prev) =>
                                prev.includes(trade.id)
                                  ? prev.filter((id) => id !== trade.id)
                                  : [...prev, trade.id]
                              )
                            }
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                              selected
                                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                                : 'border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-primary)]'
                            }`}
                          >
                            {selected && <Check className="h-3 w-3 text-white" />}
                            <span>{trade.name}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                مهن إضافية يدوياً (مفصولة بفاصلة)
              </label>
              <input
                type="text"
                value={editingCustomTrade}
                onChange={(e) => setEditingCustomTrade(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleSaveTrades()}
              disabled={savingProfile}
              className="mt-3.5 w-full rounded-2xl bg-[var(--brand-primary)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              {savingProfile ? 'جاري الحفظ...' : 'حفظ تعديلات المهن'}
            </button>
          </div>

          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-black text-[var(--text-primary)]">
                صور أعمالي ({worker.work_photo_paths.length}/3)
              </h3>
            </div>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleUploadWorkPhoto(e)}
              className="hidden"
            />
            <div className="grid grid-cols-3 gap-2.5">
              {worker.work_photo_paths.map((path) => (
                <div
                  key={path}
                  className="relative overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)]"
                >
                  {signedWorkUrls[path] ? (
                    <img
                      src={signedWorkUrls[path]}
                      alt="عمل سابق"
                      className="h-24 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-24 items-center justify-center text-[10px] text-[var(--text-secondary)]">
                      جاري التحميل...
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleRemoveWorkPhoto(path)}
                    aria-label="حذف الصورة"
                    className="absolute left-1.5 top-1.5 rounded-lg bg-black/70 p-1 text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {worker.work_photo_paths.length < 3 && (
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  className="flex h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] text-[11px] font-bold text-[var(--text-secondary)] hover:border-[var(--brand-accent)]"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-5 w-5 text-[var(--brand-accent)]" />
                  )}
                  <span>إضافة</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* قائمة الإجراءات السريعة أسفل الملف */}
      <section className="overflow-hidden rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]">
        <div className="divide-y divide-[var(--border-soft)] text-xs font-bold">
          <div className="flex items-center justify-between gap-2 px-4 py-3.5">
            <span className="text-[var(--text-primary)]">الدعم والمساعدة</span>
            <div className="flex items-center gap-2">
              <a
                href={`tel:${supportPhone}`}
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-muted)] px-2.5 py-1.5 text-[var(--text-primary)]"
              >
                <Phone className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                <span>اتصال</span>
              </a>
              <a
                href={buildWhatsAppUrl(supportPhone, `مرحباً فريق عون، أنا مقدّم الخدمة: ${worker.full_name}`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/12 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-400"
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

          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-[var(--text-primary)]">تغيير المظهر</span>
            <ThemeToggle />
          </div>

          {isAppLikeRoleMode() && (
            <button
              type="button"
              onClick={() => {
                clearSelectedRole();
                navigate(getRoleGateReturnPath(), { replace: true });
              }}
              className="flex w-full items-center justify-between px-4 py-3.5 text-[var(--text-primary)] transition hover:bg-[var(--surface-bg)]"
            >
              <span>تبديل الدور</span>
              <ArrowLeftRight className="h-4 w-4 text-[var(--brand-primary)]" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex w-full items-center justify-between px-4 py-3.5 text-rose-600 transition hover:bg-rose-500/5 dark:text-rose-400"
          >
            <span>تسجيل خروج</span>
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </section>
    </div>
  );
}
