import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import {
  WorkerShellContext,
  type AdminPreviewMeta,
} from '../context/worker-shell-context';
import { dataAdapter } from '../services/dataService';
import type { WorkerStatusV2 } from '../types';
import { hasAdminAccess } from '../utils/adminPermissions';
import {
  ADMIN_PREVIEW_EVENT,
  clearAdminPreviewSession,
  getAdminPreviewSession,
  updateAdminPreviewWorkerId,
  type AdminPreviewState,
} from '../utils/adminPreviewSession';
import {
  cleanupWorkerPushListeners,
  registerWorkerPushNotifications,
  type WorkerPushState,
} from '../utils/pushNotifications';
import { setSelectedRole } from '../utils/rolePreference';
import { clearWorkerOrderChatCache } from '../utils/orderChatCache';
import { DemoPreviewBanner } from './DemoPreviewBanner';
import { Logo } from './Logo';
import { NetworkStatusBanner } from './NetworkStatusBanner';
import { PauseOrdersBanner } from './PauseOrdersBanner';
import { ThemeToggle } from './ThemeToggle';
import { WorkerBottomNav, type WorkerTabKey } from './WorkerBottomNav';
import { usePlatformSettings } from '../hooks/usePlatformSettings';

const VALID_TABS = new Set<WorkerTabKey>(['orders', 'payouts', 'profile', 'notifications', 'account']);

const PREVIEW_STATUS_LABEL: Record<WorkerStatusV2, string> = {
  pending_review: 'قيد المراجعة',
  needs_docs: 'ناقص وثائق',
  approved: 'معتمد',
  rejected: 'مرفوض',
  suspended: 'موقوف',
  inactive: 'خامل',
};

function resolveWorkerTab(search: string): WorkerTabKey {
  try {
    const param = new URLSearchParams(search).get('tab');
    if (param === 'tasks') return 'orders';
    if (param && VALID_TABS.has(param as WorkerTabKey)) {
      return param as WorkerTabKey;
    }
  } catch {
    // fallback
  }
  return 'orders';
}

interface WorkerShellProps {
  children: ReactNode;
}

/**
 * غلاف مستقل ومعزول بالكامل لقسم مقدّمي الخدمة / الحرفيين.
 * يدعم أيضاً وضع «الإدارة: استعراض وتعديل» بأمان عند وجود جلسة أدمن فعّالة + sessionStorage فقط.
 * - يمنع تماماً ظهور شريط العميل العلوي أو السفلي أو تذييل العميل أو AdminBottomNav.
 */
export function WorkerShell({ children }: WorkerShellProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const [hasWorkerSession, setHasWorkerSession] = useState(false);
  const [hasAdminSession, setHasAdminSession] = useState(false);
  const [rawPreview, setRawPreview] = useState<AdminPreviewState | null>(() =>
    getAdminPreviewSession()
  );
  const [previewMeta, setPreviewMeta] = useState<AdminPreviewMeta | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isEmployee, setIsEmployee] = useState(false);
  const isNativePushSupported = Capacitor.isNativePlatform();
  const [pushState, setPushState] = useState<WorkerPushState>(() => ({
    status: isNativePushSupported ? 'idle' : 'unsupported',
    errorMessage: null,
    tokenPreview: null,
  }));
  const [pushBusy, setPushBusy] = useState(false);
  const pushInFlightRef = useRef<Promise<WorkerPushState> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void cleanupWorkerPushListeners();
    };
  }, []);

  // الاستماع لتغيّر حالة معاينة الإدارة في sessionStorage
  useEffect(() => {
    const syncPreview = () => setRawPreview(getAdminPreviewSession());
    window.addEventListener(ADMIN_PREVIEW_EVENT, syncPreview);
    return () => window.removeEventListener(ADMIN_PREVIEW_EVENT, syncPreview);
  }, []);

  useEffect(() => {
    let active = true;

    const syncSession = async () => {
      try {
        const session = await dataAdapter.getSession();
        if (!active) return;

        const isAdmin = Boolean(session && hasAdminAccess(session.profile));
        const isWorker = Boolean(session && session.profile.role === 'worker');

        setHasAdminSession(isAdmin);
        setHasWorkerSession(isWorker);

        if (!isAdmin && getAdminPreviewSession()) {
          // حماية حاسمة: مسح أي بقايا معاينة إن لم يكن المتصل أدمن فعلياً
          clearAdminPreviewSession();
          setRawPreview(null);
        }

        if (!isWorker) {
          if (!isAdmin) setUnreadCount(0);
          return;
        }
        const dash = await dataAdapter.getWorkerDashboardData();
        if (!active) return;
        setUnreadCount(dash ? dash.notifications.filter((n) => !n.is_read).length : 0);
        setIsEmployee(dash?.worker.worker_category === 'employee');
      } catch {
        if (active) {
          setHasWorkerSession(false);
          setHasAdminSession(false);
          setUnreadCount(0);
        }
      }
    };

    void syncSession();

    const unsub = dataAdapter.onAuthStateChange((session) => {
      if (!active) return;
      const isAdmin = Boolean(session && hasAdminAccess(session.profile));
      const isWorker = Boolean(session && session.profile.role === 'worker');
      setHasAdminSession(isAdmin);
      setHasWorkerSession(isWorker);
      if (!isAdmin && getAdminPreviewSession()) {
        clearAdminPreviewSession();
        setRawPreview(null);
      }
      if (!isWorker) {
        clearWorkerOrderChatCache();
      }
      if (!isWorker && !isAdmin) {
        setUnreadCount(0);
      } else if (isWorker) {
        void dataAdapter
          .getWorkerDashboardData()
          .then((dash) => {
            if (active && dash) {
              setUnreadCount(dash.notifications.filter((n) => !n.is_read).length);
              setIsEmployee(dash.worker.worker_category === 'employee');
            }
          })
          .catch(() => {
            // keep current count
          });
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const isAdminPreview = hasAdminSession && rawPreview !== null;
  const effectiveIsEmployee = isAdminPreview ? Boolean(previewMeta?.isEmployee) : isEmployee;
  const previewState = isAdminPreview ? rawPreview : null;

  const refreshPushNotifications = useCallback(async (): Promise<WorkerPushState> => {
    if (!isNativePushSupported) {
      const unsupported: WorkerPushState = {
        status: 'unsupported',
        errorMessage: null,
        tokenPreview: null,
      };
      if (mountedRef.current) setPushState(unsupported);
      return unsupported;
    }

    if (!hasWorkerSession || isAdminPreview) {
      const idleState: WorkerPushState = {
        status: 'idle',
        errorMessage: null,
        tokenPreview: null,
      };
      if (mountedRef.current) setPushState(idleState);
      return idleState;
    }

    if (pushInFlightRef.current) {
      return pushInFlightRef.current;
    }

    if (mountedRef.current) {
      setPushBusy(true);
      setPushState((prev) => ({
        status: 'checking',
        errorMessage: null,
        tokenPreview: prev.tokenPreview,
      }));
    }

    const job = registerWorkerPushNotifications({
      onToken: async (token) => {
        await dataAdapter.saveWorkerFcmToken(token);
      },
      onBackgroundSync: (nextState) => {
        if (mountedRef.current) {
          setPushState(nextState);
        }
      },
      onPushReceived: () => {
        if (mountedRef.current) {
          window.dispatchEvent(new CustomEvent('awn-worker-push-received'));
        }
      },
    }).finally(() => {
      pushInFlightRef.current = null;
      if (mountedRef.current) {
        setPushBusy(false);
      }
    });

    pushInFlightRef.current = job;
    const result = await job;
    if (mountedRef.current) {
      setPushState(result);
    }
    return result;
  }, [hasWorkerSession, isAdminPreview, isNativePushSupported]);

  useEffect(() => {
    if (!isNativePushSupported) return;
    if (!hasWorkerSession || isAdminPreview) {
      void cleanupWorkerPushListeners();
      return;
    }
    void refreshPushNotifications();
  }, [hasWorkerSession, isAdminPreview, isNativePushSupported, refreshPushNotifications]);

  const effectivePushState: WorkerPushState = !isNativePushSupported
    ? { status: 'unsupported', errorMessage: null, tokenPreview: null }
    : !hasWorkerSession || isAdminPreview
      ? { status: 'idle', errorMessage: null, tokenPreview: null }
      : pushState;

  const exitAdminPreview = useCallback(
    (targetPath = '/admin?tab=profiles') => {
      clearAdminPreviewSession();
      setPreviewMeta(null);
      setUnreadCount(0);
      navigate(targetPath, { replace: true });
    },
    [navigate]
  );

  const goToPreviewStep = useCallback(
    (delta: -1 | 1) => {
      if (!previewState) return;
      const idx = previewState.previewQueueIds.indexOf(previewState.previewWorkerId);
      if (idx === -1) return;
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= previewState.previewQueueIds.length) return;
      const nextWorkerId = previewState.previewQueueIds[nextIdx];
      const updated = updateAdminPreviewWorkerId(nextWorkerId);
      if (updated) {
        setRawPreview(updated);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [previewState]
  );

  const switchToCustomerUI = useCallback(() => {
    if (isAdminPreview) {
      exitAdminPreview('/admin?tab=profiles');
      return;
    }
    setSelectedRole('customer');
    navigate('/', { replace: true });
  }, [isAdminPreview, exitAdminPreview, navigate]);

  const logoTarget = isAdminPreview
    ? '/admin?tab=profiles'
    : hasWorkerSession
      ? '/worker'
      : '/worker/login';

  const isDashboardRoute =
    location.pathname === '/worker' ||
    (location.pathname.startsWith('/worker/') && !location.pathname.startsWith('/worker/login'));
  const showBottomNav = isDashboardRoute && (hasWorkerSession || isAdminPreview);
  const activeTab = resolveWorkerTab(location.search);

  const handleSelectTab = (tab: WorkerTabKey) => {
    const nextSearch = tab === 'orders' ? '' : `?tab=${tab}`;
    navigate(`/worker${nextSearch}`, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const queueIndex =
    previewState && previewState.previewQueueIds.length > 0
      ? previewState.previewQueueIds.indexOf(previewState.previewWorkerId)
      : -1;
  const hasPrev = queueIndex > 0;
  const hasNext =
    previewState !== null &&
    queueIndex >= 0 &&
    queueIndex < previewState.previewQueueIds.length - 1;
  const platformSettings = usePlatformSettings(!isAdminPreview);

  return (
    <WorkerShellContext.Provider
      value={{
        hasWorkerSession,
        isAdminPreview,
        previewState,
        previewMeta,
        setPreviewMeta,
        goToPreviewStep,
        exitAdminPreview,
        unreadCount,
        setUnreadCount,
        switchToCustomerUI,
        isNativePushSupported,
        pushState: effectivePushState,
        pushBusy,
        refreshPushNotifications,
      }}
    >
      <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-[var(--surface-bg)] text-[var(--text-primary)]">
        <NetworkStatusBanner />
        <DemoPreviewBanner />
        {!isAdminPreview && <PauseOrdersBanner settings={platformSettings} />}

        {/* شريط الإدارة العلوي الثابت أثناء وضع الاستعراض والتعديل عن بُعد */}
        {isAdminPreview && previewState && (
          <div className="sticky top-0 z-50 w-full max-w-full overflow-x-clip border-b border-white/10 bg-[var(--brand-secondary)] pt-[env(safe-area-inset-top)] text-white shadow-md">
            <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-5">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--brand-primary)] px-2.5 py-0.5 text-[10px] font-black text-white">
                  <ShieldCheck className="h-3 w-3" />
                  <span>وضع الإدارة: استعراض وتعديل</span>
                </span>

                <span className="truncate text-xs font-black text-white sm:text-sm">
                  {previewMeta?.fullName ?? 'جاري التحميل...'}
                </span>

                {previewMeta && (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white">
                    {PREVIEW_STATUS_LABEL[previewMeta.status]}
                  </span>
                )}

                {previewMeta && !previewMeta.hasAuthAccount && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/25 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                    <KeyRound className="h-3 w-3" />
                    <span>لا يملك حساب دخول بعد</span>
                  </span>
                )}

                {queueIndex >= 0 && (
                  <span
                    dir="ltr"
                    className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-black text-slate-200"
                  >
                    {queueIndex + 1} / {previewState.previewQueueIds.length}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={() => goToPreviewStep(-1)}
                  className="inline-flex h-8 items-center gap-0.5 rounded-xl bg-white/12 px-2.5 text-[11px] font-extrabold text-white transition hover:bg-white/22 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                  <span>السابق</span>
                </button>
                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={() => goToPreviewStep(1)}
                  className="inline-flex h-8 items-center gap-0.5 rounded-xl bg-white/12 px-2.5 text-[11px] font-extrabold text-white transition hover:bg-white/22 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span>التالي</span>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => exitAdminPreview('/admin?tab=profiles')}
                  className="inline-flex h-8 items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-2.5 text-[11px] font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>العودة للملفات</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* شريط علوي مستقل لقسم الحرفيين ومقدّمي الخدمة */}
        <header
          className={`sticky z-40 w-full max-w-full overflow-x-clip border-b border-[var(--border-soft)] bg-[var(--nav-bg)] backdrop-blur-md ${
            isAdminPreview ? 'top-[52px] sm:top-[48px]' : 'top-0 pt-[env(safe-area-inset-top)]'
          }`}
        >
          <div className="mx-auto flex w-full min-w-0 max-w-3xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
            <Link
              to={logoTarget}
              onClick={(e) => {
                if (isAdminPreview) {
                  e.preventDefault();
                  exitAdminPreview('/admin?tab=profiles');
                }
              }}
              className="flex min-w-0 items-center gap-2 transition hover:opacity-90 sm:gap-2.5"
              aria-label="بوابة مقدّمي الخدمة — عون"
            >
              <Logo size="md" />
              <div className="min-w-0 leading-tight">
                <span className="block text-sm font-black tracking-tight text-[var(--brand-primary)] dark:text-white sm:text-base">
                  عون — حسابي المهني
                </span>
                <span className="block truncate text-[10px] font-bold text-[var(--text-secondary)]">
                  {isAdminPreview
                    ? 'معاينة وتعديل عن بُعد (بصلاحية الإدارة)'
                    : 'قسم مقدّمي الخدمة (سرّي ومستقل)'}
                </span>
              </div>
            </Link>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <ThemeToggle compact />
              {!isAdminPreview && (
                <button
                  type="button"
                  onClick={switchToCustomerUI}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-2.5 text-[11px] font-extrabold text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45 hover:text-[var(--brand-primary)] active:scale-95 sm:px-3 sm:text-xs"
                >
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">العودة إلى واجهة العميل</span>
                  <span className="sm:hidden">واجهة العميل</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="w-full min-w-0 max-w-full flex-1 overflow-x-clip">{children}</main>

        {showBottomNav && (
          <WorkerBottomNav
            activeTab={effectiveIsEmployee && (activeTab === 'orders' || activeTab === 'payouts') ? 'profile' : activeTab}
            unreadCount={unreadCount}
            isEmployee={effectiveIsEmployee}
            onSelectTab={handleSelectTab}
          />
        )}
      </div>
    </WorkerShellContext.Provider>
  );
}
