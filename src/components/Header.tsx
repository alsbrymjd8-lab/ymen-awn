import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  Download,
  MessageCircle,
  Plus,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { dataAdapter } from '../services/dataService';
import { buildWhatsAppUrl } from '../utils/phone';
import {
  clearSelectedRole,
  getRoleGateReturnPath,
  isAppLikeRoleMode,
} from '../utils/rolePreference';
import { ApkDownloadModal } from './ApkDownloadModal';
import { Logo } from './Logo';
import { OrderModeSheet } from './OrderModeSheet';
import { ThemeToggle } from './ThemeToggle';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'صباح الخير';
  if (hour >= 12 && hour < 17) return 'طاب يومك';
  return 'مساء الخير';
}

export function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isApkModalOpen, setIsApkModalOpen] = useState(false);
  const [isOrderSheetOpen, setIsOrderSheetOpen] = useState(false);
  const [apkUrl, setApkUrl] = useState('');
  const [supportPhone, setSupportPhone] = useState('774347612');
  const [unreadCount, setUnreadCount] = useState(0);
  const [isNativeApp] = useState(() => Capacitor.isNativePlatform());
  const canSwitchRole = isAppLikeRoleMode(location.search);
  const greeting = getGreeting();

  useEffect(() => {
    let active = true;

    const loadHeaderData = async () => {
      try {
        const settings = await dataAdapter.getSettings();
        if (!active) return;
        setApkUrl(settings.apk_download_url);
        setSupportPhone(settings.whatsapp_number || '774347612');
      } catch {
        // Keep safe defaults
      }

      try {
        const session = await dataAdapter.getSession();
        if (!active || !session || session.profile.role !== 'worker') {
          setUnreadCount(0);
          return;
        }
        const dash = await dataAdapter.getWorkerDashboardData();
        if (!active || !dash) {
          setUnreadCount(0);
          return;
        }
        setUnreadCount(dash.notifications.filter((n) => !n.is_read).length);
      } catch {
        if (active) setUnreadCount(0);
      }
    };

    void loadHeaderData();

    const unsubAuth = dataAdapter.onAuthStateChange(() => {
      void loadHeaderData();
    });

    const handleSettingsUpdated = () => {
      void loadHeaderData();
    };
    window.addEventListener('awn-settings-updated', handleSettingsUpdated);

    return () => {
      active = false;
      unsubAuth();
      window.removeEventListener('awn-settings-updated', handleSettingsUpdated);
    };
  }, []);

  const supportUrl = buildWhatsAppUrl(
    supportPhone,
    'السلام عليكم فريق عون، لدي استفسار بخصوص خدمات المنصة.'
  );

  const desktopLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex h-9 items-center rounded-xl px-3 text-sm font-bold transition ${
      isActive
        ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 w-full max-w-full overflow-x-clip border-b border-[var(--border-soft)] bg-[var(--nav-bg)] pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl min-w-0 items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          {/* اليمين: الشعار + عون + تحية قصيرة */}
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2 transition hover:opacity-90 sm:gap-2.5"
            aria-label="الصفحة الرئيسية — عون"
          >
            <Logo size="md" />
            <div className="min-w-0 leading-tight">
              <span className="block text-base font-black tracking-tight text-[var(--brand-primary)] dark:text-white sm:text-lg">
                عون
              </span>
              <span className="block truncate text-[11px] font-medium text-[var(--text-secondary)]">
                {greeting}
              </span>
            </div>
          </Link>

          {/* الوسط (للشاشات الكبيرة فقط): نفس روابط الشريط السفلي بدون تكرار مزعج */}
          <nav
            aria-label="روابط سطح المكتب"
            className="hidden items-center gap-1 md:flex"
          >
            <NavLink to="/" end className={desktopLinkClass}>
              الرئيسية
            </NavLink>
            <NavLink to="/services" className={desktopLinkClass}>
              الخدمات
            </NavLink>
            <button
              type="button"
              onClick={() => setIsOrderSheetOpen(true)}
              className="mx-1 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-[var(--brand-primary-hover)] active:scale-95"
            >
              <Plus className="h-4 w-4 text-white" strokeWidth={2.6} />
              <span>اطلب</span>
            </button>
            <NavLink to="/my-orders" className={desktopLinkClass}>
              طلباتي
            </NavLink>
            <NavLink to="/worker" className={desktopLinkClass}>
              حسابي المهني
            </NavLink>
          </nav>

          {/* اليسار: تبديل الدور (APK فقط)، الإشعارات، واتساب الدعم، تبديل المظهر، تحميل APK */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {canSwitchRole && (
              <button
                type="button"
                onClick={() => {
                  clearSelectedRole();
                  navigate(getRoleGateReturnPath(), { replace: true });
                }}
                aria-label="تبديل الدور"
                title="تبديل الدور"
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-2 text-[10px] font-extrabold text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45 hover:text-[var(--brand-primary)] active:scale-95"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">تبديل الدور</span>
              </button>
            )}
            <Link
              to="/worker"
              aria-label="الإشعارات"
              title="الإشعارات"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] text-[var(--text-primary)] transition hover:border-[var(--brand-accent)]/50 hover:text-[var(--brand-accent)]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -left-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--brand-emergency)] px-1 text-[10px] font-black leading-[18px] text-white shadow-xs">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="واتساب الدعم"
              title={`واتساب الدعم (${supportPhone})`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-400"
            >
              <MessageCircle className="h-4 w-4" />
            </a>

            <ThemeToggle compact />

            {!isNativeApp && (
              <button
                type="button"
                onClick={() => setIsApkModalOpen(true)}
                className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--brand-accent)] px-2.5 text-[11px] font-black text-white shadow-xs transition hover:bg-[var(--brand-accent-hover)] active:scale-95 sm:px-3.5 sm:text-xs"
              >
                <Download className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span className="hidden sm:inline">تحميل APK</span>
                <span className="sm:hidden">APK</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {!isNativeApp && (
        <ApkDownloadModal
          isOpen={isApkModalOpen}
          onClose={() => setIsApkModalOpen(false)}
          apkUrl={apkUrl}
        />
      )}

      <OrderModeSheet
        isOpen={isOrderSheetOpen}
        onClose={() => setIsOrderSheetOpen(false)}
      />
    </>
  );
}
