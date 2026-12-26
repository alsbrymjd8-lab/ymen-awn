import { Bell, ClipboardList, UserCog, UserSquare2, Wallet } from 'lucide-react';

export type WorkerTabKey = 'orders' | 'payouts' | 'profile' | 'notifications' | 'account';

interface WorkerBottomNavProps {
  activeTab: WorkerTabKey;
  unreadCount: number;
  isEmployee?: boolean;
  onSelectTab: (tab: WorkerTabKey) => void;
}

const CRAFTSMAN_TABS: ReadonlyArray<{
  key: WorkerTabKey;
  label: string;
  icon: typeof ClipboardList;
}> = [
  { key: 'orders', label: 'مهامي', icon: ClipboardList },
  { key: 'payouts', label: 'مستحقاتي', icon: Wallet },
  { key: 'profile', label: 'ملفي المهني', icon: UserSquare2 },
  { key: 'account', label: 'حسابي', icon: UserCog },
];

const EMPLOYEE_TABS: ReadonlyArray<{
  key: WorkerTabKey;
  label: string;
  icon: typeof ClipboardList;
}> = [
  { key: 'profile', label: 'ملفي وسيرتي', icon: UserSquare2 },
  { key: 'notifications', label: 'الإشعارات', icon: Bell },
  { key: 'account', label: 'حسابي', icon: UserCog },
];

/**
 * الشريط السفلي المستقل لقسم مقدّمي الخدمة:
 * - الحرفي اليومي: 4 تبويبات (مهامي | مستحقاتي | ملفي المهني | حسابي)
 * - الموظف الرسمي (B2B): 3 تبويبات فقط (ملفي وسيرتي | الإشعارات | حسابي)
 */
export function WorkerBottomNav({
  activeTab,
  unreadCount,
  isEmployee = false,
  onSelectTab,
}: WorkerBottomNavProps) {
  const tabs = isEmployee ? EMPLOYEE_TABS : CRAFTSMAN_TABS;

  return (
    <nav
      aria-label="تنقل قسم مقدّمي الخدمة"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))]"
    >
      <div
        className={`pointer-events-auto mx-auto grid max-w-md items-center gap-1 rounded-3xl border border-[var(--border-soft)] bg-[var(--nav-bg)] px-1.5 py-1.5 shadow-[var(--shadow-float)] backdrop-blur-md ${
          isEmployee ? 'grid-cols-3' : 'grid-cols-4'
        }`}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          const showBadge =
            (isEmployee ? tab.key === 'notifications' : tab.key === 'account') &&
            unreadCount > 0;

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onSelectTab(tab.key)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-2 text-[10px] font-extrabold transition active:scale-95 ${
                active
                  ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]/60 hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="relative inline-flex">
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
                {showBadge && (
                  <span className="absolute -left-2 -top-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[var(--brand-emergency)] px-1 text-[9px] font-black leading-[16px] text-white shadow-xs">
                    {unreadCount > 9 ? '9+' : unreadCount}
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
