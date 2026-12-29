import {
  ClipboardList,
  LayoutDashboard,
  MoreHorizontal,
  UserCheck,
  Users,
} from 'lucide-react';
import type { AdminShellBadges, AdminTabKey } from '../context/admin-shell-context';

interface AdminBottomNavProps {
  activeTab: AdminTabKey;
  badges: AdminShellBadges;
  onSelectTab: (tab: AdminTabKey) => void;
}

/**
 * شريط التنقل السفلي الثابت للجوال داخل لوحة الإدارة (5 أزرار بالترتيب الحرفي RTL):
 * 1) المتابعة  2) الطلبات  3) الملفات  4) المناديب  5) المزيد
 * لا يحتوي أبداً على أي رابط لواجهة العميل الرئيسية (/) أو الحرفيين أو المناديب.
 */
const ADMIN_BOTTOM_TABS: ReadonlyArray<{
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

export function AdminBottomNav({
  activeTab,
  badges,
  onSelectTab,
}: AdminBottomNavProps) {
  return (
    <nav
      aria-label="تنقل لوحة الإدارة"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <div className="pointer-events-auto mx-auto grid max-w-lg grid-cols-5 items-center gap-0.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--nav-bg)] px-1 py-1.5 shadow-[var(--shadow-float)] backdrop-blur-md">
        {ADMIN_BOTTOM_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          const badgeCount =
            tab.key === 'orders'
              ? badges.ordersActionCount
              : tab.key === 'profiles'
                ? badges.profilesReviewCount
                : tab.key === 'more'
                  ? badges.safetyAlertCount
                  : 0;

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onSelectTab(tab.key)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-2 text-[10px] font-extrabold transition active:scale-95 ${
                active
                  ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]/60 hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="relative inline-flex">
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
                {badgeCount > 0 && (
                  <span
                    className={`absolute -left-2 -top-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-black leading-[16px] text-white shadow-xs ${
                      tab.key === 'orders'
                        ? 'bg-[var(--brand-primary)]'
                        : 'bg-[var(--brand-secondary)] dark:bg-amber-600'
                    }`}
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
