import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ClipboardList,
  FolderCog,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AdminShellContext,
  type AdminMoreSection,
  type AdminShellBadges,
  type AdminTabKey,
} from '../context/admin-shell-context';
import type { AdminRealtimeConnectionMode } from '../hooks/useAdminRealtime';
import { dataAdapter } from '../services/dataService';
import type { AuthSession } from '../types';
import { getAdminRoleLabel, hasAdminAccess } from '../utils/adminPermissions';
import {
  getAdminSoundEnabled,
  playAdminNotificationTone,
  setAdminSoundEnabled,
} from '../utils/adminSound';
import { AdminBottomNav } from './AdminBottomNav';
import { DemoPreviewBanner } from './DemoPreviewBanner';
import { Logo } from './Logo';
import { NetworkStatusBanner } from './NetworkStatusBanner';
import { ThemeToggle } from './ThemeToggle';

const VALID_TABS = new Set<AdminTabKey>([
  'dashboard',
  'orders',
  'profiles',
  'agents',
  'more',
]);

function resolveAdminTab(search: string): AdminTabKey {
  try {
    const param = new URLSearchParams(search).get('tab');
    if (param && VALID_TABS.has(param as AdminTabKey)) {
      return param as AdminTabKey;
    }
  } catch {
    // fallback
  }
  return 'dashboard';
}

function resolveMoreSection(search: string): AdminMoreSection | null {
  try {
    const param = new URLSearchParams(search).get('section');
    if (
      param === 'catalog' ||
      param === 'notifications' ||
      param === 'safety' ||
      param === 'settings'
    ) {
      return param;
    }
  } catch {
    // fallback
  }
  return null;
}

const EMPTY_BADGES: AdminShellBadges = {
  ordersActionCount: 0,
  profilesReviewCount: 0,
  safetyAlertCount: 0,
  unreviewedViolationsCount: 0,
  pendingDeletionsCount: 0,
};

const SIDEBAR_MAIN_ITEMS: ReadonlyArray<{
  key: AdminTabKey;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { key: 'dashboard', label: 'المتابعة', icon: LayoutDashboard },
  { key: 'orders', label: 'الطلبات', icon: ClipboardList },
  { key: 'profiles', label: 'الملفات', icon: Users },
  { key: 'agents', label: 'المناديب', icon: UserCheck },
  { key: 'more', label: 'المزيد', icon: MoreHorizontal },
];

const SIDEBAR_MORE_LINKS: ReadonlyArray<{
  section: AdminMoreSection;
  label: string;
  icon: typeof FolderCog;
}> = [
  { section: 'catalog', label: 'الفئات والمهن والمناطق', icon: FolderCog },
  { section: 'notifications', label: 'إرسال الإشعارات', icon: Bell },
  { section: 'safety', label: 'السلامة وطلبات حذف الحساب', icon: ShieldCheck },
  { section: 'settings', label: 'الإعدادات والمحفظة', icon: Settings },
];

interface AdminShellProps {
  children: ReactNode;
}

/**
 * غلاف مستقل ومعزول بالكامل للوحة إدارة عون (/admin و /admin/login).
 * - يمنع تماماً ظهور شريط العميل أو الحرفيين أو المناديب أو التذييل العام.
 * - لا يحتوي أي رابط يعيد إلى واجهة العميل الرئيسية (/).
 * - الشعار يوجّه إلى /admin?tab=dashboard (للمسجّل) أو /admin/login (لغير المسجّل).
 * - يبدّل <link rel="manifest"> ديناميكياً إلى /manifest-admin.json عند فتح مسارات /admin* فقط.
 */
export function AdminShell({ children }: AdminShellProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const [authChecked, setAuthChecked] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [badges, setBadges] = useState<AdminShellBadges>(EMPTY_BADGES);
  const [realtimeStatus, setRealtimeStatus] = useState<AdminRealtimeConnectionMode>('idle');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => getAdminSoundEnabled());

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      setAdminSoundEnabled(next);
      if (next) {
        playAdminNotificationTone();
      }
      return next;
    });
  }, []);

  // تبديل manifest إلى manifest-admin.json ديناميكياً لمسارات /admin* فقط
  useEffect(() => {
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const originalHref = manifestLink?.getAttribute('href') || '/manifest.json';
    const appleTitleMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]'
    );
    const originalAppleTitle = appleTitleMeta?.getAttribute('content') || 'عون';
    const originalDocTitle = document.title;

    if (manifestLink) manifestLink.setAttribute('href', '/manifest-admin.json');
    if (appleTitleMeta) appleTitleMeta.setAttribute('content', 'عون — الإدارة');
    document.title = 'عون — لوحة الإدارة';

    return () => {
      if (manifestLink) manifestLink.setAttribute('href', originalHref);
      if (appleTitleMeta) appleTitleMeta.setAttribute('content', originalAppleTitle);
      document.title = originalDocTitle;
    };
  }, []);

  const refreshSession = useCallback(async (): Promise<AuthSession | null> => {
    try {
      const current = await dataAdapter.getSession();
      if (current && hasAdminAccess(current.profile)) {
        setSession(current);
        return current;
      }
      setSession(null);
      setBadges(EMPTY_BADGES);
      return null;
    } catch {
      setSession(null);
      setBadges(EMPTY_BADGES);
      return null;
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    dataAdapter
      .getSession()
      .then((current) => {
        if (!active) return;
        if (current && hasAdminAccess(current.profile)) {
          setSession(current);
        } else {
          setSession(null);
          setBadges(EMPTY_BADGES);
        }
      })
      .catch(() => {
        if (active) {
          setSession(null);
          setBadges(EMPTY_BADGES);
        }
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });

    const unsub = dataAdapter.onAuthStateChange((next) => {
      if (!active) return;
      if (next && hasAdminAccess(next.profile)) {
        setSession(next);
      } else {
        setSession(null);
        setBadges(EMPTY_BADGES);
      }
      setAuthChecked(true);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const signOutAdmin = useCallback(async () => {
    await dataAdapter.signOut();
    setSession(null);
    setBadges(EMPTY_BADGES);
    setRealtimeStatus('idle');
    navigate('/admin/login', { replace: true });
  }, [navigate]);

  const hasAdminSession = Boolean(session && hasAdminAccess(session.profile));
  const isLoginRoute = location.pathname.startsWith('/admin/login');
  const showNavigation = hasAdminSession && !isLoginRoute;
  const activeTab = resolveAdminTab(location.search);
  const activeMoreSection = resolveMoreSection(location.search);
  const logoTarget = hasAdminSession ? '/admin?tab=dashboard' : '/admin/login';

  const totalPending =
    badges.ordersActionCount + badges.profilesReviewCount + badges.safetyAlertCount;

  useEffect(() => {
    if (hasAdminSession && !isLoginRoute && totalPending > 0) {
      document.title = `(${totalPending}) لوحة عون`;
    } else {
      document.title = 'عون — لوحة الإدارة';
    }
  }, [hasAdminSession, isLoginRoute, totalPending]);

  const handleSelectTab = (tab: AdminTabKey) => {
    navigate(`/admin?tab=${tab}`, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectMoreSection = (section: AdminMoreSection) => {
    navigate(`/admin?tab=more&section=${section}`, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AdminShellContext.Provider
      value={{
        authChecked,
        hasAdminSession,
        session,
        badges,
        setBadges,
        realtimeStatus,
        setRealtimeStatus,
        soundEnabled,
        toggleSound,
        refreshSession,
        signOutAdmin,
      }}
    >
      <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-[var(--surface-bg)] text-[var(--text-primary)]">
        {/* القائمة الجانبية اليمنى الثابتة (RTL) على الشاشات الكبيرة lg فأكثر */}
        {showNavigation && session && (
          <aside
            aria-label="قائمة لوحة الإدارة الجانبية"
            className="hidden lg:fixed lg:inset-y-0 lg:right-0 lg:z-40 lg:flex lg:w-64 lg:flex-col lg:border-l lg:border-[var(--border-soft)] lg:bg-[var(--surface-card)] lg:shadow-[var(--shadow-card)]"
          >
            {/* شعار وهوية الإدارة + مؤشر البث المباشر وزر الصوت */}
            <div className="space-y-2.5 border-b border-[var(--border-soft)] p-4">
              <Link
                to={logoTarget}
                className="flex items-center gap-2.5 transition hover:opacity-90"
                aria-label="لوحة إدارة عون"
              >
                <Logo size="md" />
                <div className="min-w-0 leading-tight">
                  <span className="block truncate text-sm font-black text-[var(--brand-primary)] dark:text-white">
                    عون — لوحة الإدارة
                  </span>
                  <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-[var(--brand-primary-soft)] px-2 py-0.5 text-[10px] font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                    <ShieldCheck className="h-3 w-3" />
                    <span>{getAdminRoleLabel(session.profile)}</span>
                  </span>
                </div>
              </Link>

              <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--surface-bg)] px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--text-secondary)]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      realtimeStatus === 'live'
                        ? 'animate-pulse bg-emerald-500'
                        : realtimeStatus === 'connecting'
                          ? 'animate-pulse bg-amber-500'
                          : 'bg-sky-500'
                    }`}
                  />
                  <span>{realtimeStatus === 'live' ? 'مباشر' : 'تحديث تلقائي'}</span>
                </span>
                <button
                  type="button"
                  onClick={toggleSound}
                  aria-label={soundEnabled ? 'كتم صوت التنبيهات' : 'تشغيل صوت التنبيهات'}
                  title={soundEnabled ? 'صوت التنبيهات مفعّل (اضغط للكتم)' : 'صوت التنبيهات مكتوم (اضغط للتشغيل)'}
                  className={`inline-flex items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-black transition ${
                    soundEnabled
                      ? 'bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span>{soundEnabled ? 'الصوت' : 'مكتوم'}</span>
                </button>
              </div>
            </div>

            {/* الأقسام الرئيسية الخمسة */}
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {SIDEBAR_MAIN_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key && !(item.key === 'more' && activeMoreSection);
                const badgeCount =
                  item.key === 'orders'
                    ? badges.ordersActionCount
                    : item.key === 'profiles'
                      ? badges.profilesReviewCount
                      : item.key === 'more'
                        ? badges.safetyAlertCount
                        : 0;

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelectTab(item.key)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-extrabold transition ${
                      active
                        ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                        : 'text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="h-4.5 w-4.5 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {badgeCount > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                          active
                            ? 'bg-white/25 text-white'
                            : item.key === 'orders'
                              ? 'bg-[var(--brand-primary)] text-white'
                              : 'bg-[var(--brand-secondary)] text-white dark:bg-amber-600'
                        }`}
                      >
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* روابط فرعية واضحة من «المزيد» على الشاشة الكبيرة */}
              <div className="pt-4">
                <p className="mb-1.5 px-3 text-[10px] font-black tracking-wide text-[var(--text-secondary)]">
                  أدوات وإعدادات «المزيد»
                </p>
                <div className="space-y-1">
                  {SIDEBAR_MORE_LINKS.map((sub) => {
                    const SubIcon = sub.icon;
                    const active = activeTab === 'more' && activeMoreSection === sub.section;
                    const subBadge = sub.section === 'safety' ? badges.safetyAlertCount : 0;
                    return (
                      <button
                        key={sub.section}
                        type="button"
                        onClick={() => handleSelectMoreSection(sub.section)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                          active
                            ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="inline-flex min-w-0 items-center gap-2">
                          <SubIcon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{sub.label}</span>
                        </span>
                        {subBadge > 0 && (
                          <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                            {subBadge > 99 ? '99+' : subBadge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </nav>

            {/* تذييل القائمة الجانبية: المظهر + الحساب + تسجيل الخروج (بدون أي رابط للرئيسية /) */}
            <div className="space-y-2.5 border-t border-[var(--border-soft)] p-3">
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--surface-bg)] px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-black text-[var(--text-primary)]">
                    {session.profile.full_name}
                  </p>
                  <p className="truncate text-[10px] font-bold text-[var(--text-secondary)]">
                    صلاحية الفريق: {getAdminRoleLabel(session.profile)}
                  </p>
                </div>
                <ThemeToggle compact />
              </div>

              <button
                type="button"
                onClick={() => void signOutAdmin()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs font-black text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </aside>
        )}

        {/* مساحة المحتوى الرئيسية (مع هامش أيمن ثابت للقائمة الجانبية على اللابتوب) */}
        <div className={`flex min-h-screen w-full min-w-0 max-w-full flex-1 flex-col overflow-x-clip ${showNavigation ? 'lg:pr-64' : ''}`}>
          <NetworkStatusBanner />
          <DemoPreviewBanner />

          {/* الشريط العلوي (يظهر دائماً على الجوال وعلى شاشة الدخول، ويُخفى جزئياً على اللابتوب عند وجود القائمة الجانبية) */}
          <header
            className={`sticky top-0 z-30 w-full max-w-full overflow-x-clip border-b border-[var(--border-soft)] bg-[var(--nav-bg)] pt-[env(safe-area-inset-top)] backdrop-blur-md ${
              showNavigation ? 'lg:hidden' : ''
            }`}
          >
            <div className="mx-auto flex w-full min-w-0 max-w-5xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
              <Link
                to={logoTarget}
                className="flex min-w-0 items-center gap-2 transition hover:opacity-90 sm:gap-2.5"
                aria-label="لوحة إدارة عون"
              >
                <Logo size="md" />
                <div className="min-w-0 leading-tight">
                  <span className="block text-sm font-black tracking-tight text-[var(--brand-primary)] dark:text-white sm:text-base">
                    عون — لوحة الإدارة
                  </span>
                  <span className="block truncate text-[10px] font-bold text-[var(--text-secondary)]">
                    وصول مخصّص لفريق عون
                  </span>
                </div>
              </Link>

              <div className="flex shrink-0 items-center gap-1.5">
                {showNavigation && (
                  <>
                    <span
                      title={realtimeStatus === 'live' ? 'اتصال مباشر لحظي' : 'تحديث تلقائي صامت'}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-soft)] bg-[var(--surface-muted)] px-2 py-1 text-[10px] font-extrabold text-[var(--text-secondary)]"
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          realtimeStatus === 'live'
                            ? 'animate-pulse bg-emerald-500'
                            : realtimeStatus === 'connecting'
                              ? 'animate-pulse bg-amber-500'
                              : 'bg-sky-500'
                        }`}
                      />
                      <span>{realtimeStatus === 'live' ? 'مباشر' : 'تلقائي'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={toggleSound}
                      aria-label={soundEnabled ? 'كتم صوت التنبيهات' : 'تشغيل صوت التنبيهات'}
                      title={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-soft)] transition ${
                        soundEnabled
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {soundEnabled ? (
                        <Volume2 className="h-4 w-4" />
                      ) : (
                        <VolumeX className="h-4 w-4" />
                      )}
                    </button>
                  </>
                )}
                <ThemeToggle compact />
              </div>
            </div>
          </header>

          <main className="w-full min-w-0 max-w-full flex-1 overflow-x-clip">{children}</main>

          {showNavigation && (
            <AdminBottomNav
              activeTab={activeTab}
              badges={badges}
              onSelectTab={handleSelectTab}
            />
          )}
        </div>
      </div>
    </AdminShellContext.Provider>
  );
}
