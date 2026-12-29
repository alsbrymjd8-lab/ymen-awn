import {
  ArrowRight,
  Bell,
  FolderCog,
  LogOut,
  Monitor,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { DefaultAvatar } from '../DefaultAvatar';
import type { AdminMoreSection, AdminShellBadges } from '../../context/admin-shell-context';
import type { ThemeMode } from '../../context/theme-context';
import { useTheme } from '../../hooks/useTheme';
import type {
  AppSettings,
  AuthSession,
  District,
  Governorate,
  OrderRecord,
  Trade,
  TradeCategory,
  WorkerRecord,
} from '../../types';
import { getAdminRoleLabel } from '../../utils/adminPermissions';
import { CatalogTab } from './CatalogTab';
import { NotificationsTab } from './NotificationsTab';
import { SafetyTab } from './SafetyTab';
import { SettingsTab } from './SettingsTab';

interface AdminMoreTabProps {
  section: AdminMoreSection | null;
  onSelectSection: (section: AdminMoreSection | null) => void;
  session: AuthSession;
  onSignOut: () => Promise<void>;
  governorates: Governorate[];
  districts: District[];
  categories: TradeCategory[];
  trades: Trade[];
  workers: WorkerRecord[];
  orders: OrderRecord[];
  settings: AppSettings;
  badges?: AdminShellBadges;
  safetyRefreshKey?: number;
  onSafetyChanged?: () => void;
  onRefresh: () => Promise<void>;
}

const SECTION_META: Record<
  AdminMoreSection,
  { title: string; subtitle: string; icon: typeof FolderCog }
> = {
  catalog: {
    title: 'إدارة الفئات والمهن والمناطق',
    subtitle: 'المحافظات، المديريات، الفئات العشر، المهن، خيار العمل عن بُعد، وكشف التكرار',
    icon: FolderCog,
  },
  notifications: {
    title: 'إرسال الإشعارات لمقدّمي الخدمة',
    subtitle: 'إشعار فوري لمقدّم خدمة محدد أو مجموعة حسب المهنة والمديرية',
    icon: Bell,
  },
  safety: {
    title: 'السلامة وطلبات حذف الحساب',
    subtitle: 'الأرقام المحظورة (القائمة السوداء)، مخالفات الدردشة، وطلبات حذف الحساب',
    icon: ShieldCheck,
  },
  settings: {
    title: 'إعدادات المنصة والعمولات والمحفظة وكلمة المرور',
    subtitle: 'العمولات والولاء والخمول والطوارئ، الواتساب الموحّد (774347612)، والمحفظة الرسمية',
    icon: Settings,
  },
};

/**
 * تبويب «المزيد» داخل لوحة الإدارة (/admin?tab=more).
 * يضم الأدوات المساندة والمظهر ومعلومات الحساب وتسجيل الخروج — بدون أي رابط للرئيسية (/).
 */
export function AdminMoreTab({
  section,
  onSelectSection,
  session,
  onSignOut,
  governorates,
  districts,
  categories,
  trades,
  workers,
  orders,
  settings,
  badges,
  safetyRefreshKey = 0,
  onSafetyChanged,
  onRefresh,
}: AdminMoreTabProps) {
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const profile = session.profile;

  if (section) {
    const meta = SECTION_META[section];
    const MetaIcon = meta.icon;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <MetaIcon className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                {meta.title}
              </h1>
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectSection(null)}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-black text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/45"
          >
            <ArrowRight className="h-4 w-4" />
            <span>العودة لقائمة المزيد</span>
          </button>
        </div>

        {section === 'catalog' && (
          <CatalogTab
            governorates={governorates}
            districts={districts}
            categories={categories}
            trades={trades}
            onRefresh={onRefresh}
          />
        )}

        {section === 'notifications' && (
          <NotificationsTab
            workers={workers}
            orders={orders}
            trades={trades}
            districts={districts}
          />
        )}

        {section === 'safety' && (
          <SafetyTab
            refreshTrigger={safetyRefreshKey}
            onSafetyChanged={onSafetyChanged}
          />
        )}

        {section === 'settings' && (
          <SettingsTab
            key={settings.updated_at}
            settings={settings}
            onRefresh={onRefresh}
          />
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <h1 className="text-base font-black text-[var(--text-primary)] sm:text-lg">
          المزيد والأدوات والإعدادات
        </h1>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          كل أدوات التهيئة اليومية وإعدادات الحساب في مكان واحد منظّم
        </p>
      </div>

      {/* بطاقات الأدوات المساندة */}
      <div className="grid grid-cols-1 gap-3">
        {(
          [
            {
              key: 'catalog',
              badge: `${categories.length} فئات • ${trades.length} مهنة • ${districts.length} مديرية`,
            },
            {
              key: 'notifications',
              badge: `${workers.filter((w) => w.status === 'approved').length} مقدّم خدمة معتمد`,
            },
            {
              key: 'safety',
              badge:
                badges && badges.safetyAlertCount > 0
                  ? `${badges.unreviewedViolationsCount} مخالفة غير مراجَعة • ${badges.pendingDeletionsCount} طلب حذف معلّق`
                  : 'القائمة السوداء • مخالفات الدردشة • طلبات الحذف',
            },
            {
              key: 'settings',
              badge: `واتساب: ${settings.whatsapp_number}`,
            },
          ] as ReadonlyArray<{ key: AdminMoreSection; badge: string }>
        ).map((item) => {
          const meta = SECTION_META[item.key];
          const Icon = meta.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectSection(item.key)}
              className="card-3d flex w-full items-center justify-between gap-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-right transition hover:border-[var(--brand-primary)]/45 sm:p-5"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                  <Icon className="h-5.5 w-5.5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                    {meta.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {meta.subtitle}
                  </p>
                  <span className="mt-1.5 inline-flex rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                    {item.badge}
                  </span>
                </div>
              </div>
              <span className="shrink-0 rounded-xl bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-black text-[var(--text-primary)]">
                فتح
              </span>
            </button>
          );
        })}
      </div>

      {/* المظهر (تلقائي / فاتح / داكن) */}
      <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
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

      {/* معلومات الحساب الحالي وتسجيل الخروج (بدون أي رابط للرئيسية /) */}
      <div className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex items-center gap-3">
          <DefaultAvatar
            gender={profile.gender === 'female' ? 'female' : 'male'}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-black text-[var(--text-primary)]">
              {profile.full_name}
            </h2>
            <p dir="ltr" className="truncate text-right text-xs font-bold text-[var(--text-secondary)]">
              {session.email || profile.phone || profile.username}
            </p>
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[var(--brand-primary-soft)] px-2.5 py-0.5 text-[10px] font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <ShieldCheck className="h-3 w-3" />
              <span>صلاحية الفريق الحالية: {getAdminRoleLabel(profile)}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-black text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
        >
          <LogOut className="h-4.5 w-4.5" />
          <span>تسجيل الخروج</span>
        </button>
      </div>
    </div>
  );
}
