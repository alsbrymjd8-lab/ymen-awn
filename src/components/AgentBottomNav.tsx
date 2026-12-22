import { BarChart3, ClipboardList, UserCog, UserPlus } from 'lucide-react';

export type AgentTabKey = 'stats' | 'register' | 'list' | 'account';

interface AgentBottomNavProps {
  activeTab: AgentTabKey;
  actionRequiredCount: number;
  onSelectTab: (tab: AgentTabKey) => void;
}

const AGENT_TABS: ReadonlyArray<{
  key: AgentTabKey;
  label: string;
  icon: typeof BarChart3;
}> = [
  { key: 'stats', label: 'إحصائياتي', icon: BarChart3 },
  { key: 'register', label: 'تسجيل جديد', icon: UserPlus },
  { key: 'list', label: 'سجلّي', icon: ClipboardList },
  { key: 'account', label: 'حسابي', icon: UserCog },
];

/**
 * الشريط السفلي المستقل لقسم المناديب الميدانيين فقط (4 تبويبات بترتيب RTL).
 * بدون أي أرقام مالية، ولا يحتوي أبداً على روابط رئيسية العميل أو الحرفيين أو /admin.
 */
export function AgentBottomNav({
  activeTab,
  actionRequiredCount,
  onSelectTab,
}: AgentBottomNavProps) {
  return (
    <nav
      aria-label="تنقل بوابة المندوب"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))]"
    >
      <div className="pointer-events-auto mx-auto grid max-w-md grid-cols-4 items-center gap-1 rounded-3xl border border-[var(--border-soft)] bg-[var(--nav-bg)] px-1.5 py-1.5 shadow-[var(--shadow-float)] backdrop-blur-md">
        {AGENT_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          const showBadge = tab.key === 'list' && actionRequiredCount > 0;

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
                    {actionRequiredCount > 9 ? '9+' : actionRequiredCount}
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
