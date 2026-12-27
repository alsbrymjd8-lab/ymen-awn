import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AgentShellContext } from '../context/agent-shell-context';
import { dataAdapter } from '../services/dataService';
import type { AuthSession } from '../types';
import { AgentBottomNav, type AgentTabKey } from './AgentBottomNav';
import { DemoPreviewBanner } from './DemoPreviewBanner';
import { Logo } from './Logo';
import { NetworkStatusBanner } from './NetworkStatusBanner';
import { ThemeToggle } from './ThemeToggle';

const VALID_TABS = new Set<AgentTabKey>(['stats', 'register', 'list', 'account']);

function resolveAgentTab(search: string): AgentTabKey {
  try {
    const param = new URLSearchParams(search).get('tab');
    if (param && VALID_TABS.has(param as AgentTabKey)) {
      return param as AgentTabKey;
    }
  } catch {
    // fallback
  }
  return 'stats';
}

function isAllowedAgentSession(session: AuthSession | null): boolean {
  return Boolean(
    session &&
      session.profile.is_active &&
      (session.profile.role === 'agent' || session.profile.role === 'admin')
  );
}

interface AgentShellProps {
  children: ReactNode;
}

/**
 * غلاف مستقل ومعزول بالكامل لبوابة المناديب الميدانيين (/agent و /agent/login).
 * - يمنع تماماً ظهور شريط العميل العلوي أو السفلي أو تذييل العميل أو شريط الحرفيين.
 * - النقر على الشعار يوجّه إلى /agent (للمسجّل) أو /agent/login (لغير المسجّل) ولا يوجّه أبداً إلى (/).
 * - يبدّل <link rel="manifest"> ديناميكياً إلى /manifest-agent.json عند فتح مسارات /agent* فقط.
 */
export function AgentShell({ children }: AgentShellProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const [authChecked, setAuthChecked] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [actionRequiredCount, setActionRequiredCount] = useState(0);

  // تبديل manifest إلى manifest-agent.json ديناميكياً لمسارات /agent* فقط
  useEffect(() => {
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const originalHref = manifestLink?.getAttribute('href') || '/manifest.json';
    const appleTitleMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]'
    );
    const originalAppleTitle = appleTitleMeta?.getAttribute('content') || 'عون';
    const originalDocTitle = document.title;

    if (manifestLink) manifestLink.setAttribute('href', '/manifest-agent.json');
    if (appleTitleMeta) appleTitleMeta.setAttribute('content', 'عون — المندوب');
    document.title = 'عون — بوابة المندوب';

    return () => {
      if (manifestLink) manifestLink.setAttribute('href', originalHref);
      if (appleTitleMeta) appleTitleMeta.setAttribute('content', originalAppleTitle);
      document.title = originalDocTitle;
    };
  }, []);

  const syncActionCount = useCallback(async (activeSession: AuthSession | null) => {
    if (!isAllowedAgentSession(activeSession)) {
      setActionRequiredCount(0);
      return;
    }
    try {
      const payload = await dataAdapter.getAgentRegisteredWorkers();
      setActionRequiredCount(
        (payload.stats.needs_docs ?? 0) + (payload.stats.rejected ?? 0)
      );
    } catch {
      setActionRequiredCount(0);
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<AuthSession | null> => {
    try {
      const current = await dataAdapter.getSession();
      if (isAllowedAgentSession(current)) {
        setSession(current);
        await syncActionCount(current);
        return current;
      }
      setSession(null);
      setActionRequiredCount(0);
      return null;
    } catch {
      setSession(null);
      setActionRequiredCount(0);
      return null;
    } finally {
      setAuthChecked(true);
    }
  }, [syncActionCount]);

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const current = await dataAdapter.getSession();
        if (!active) return;
        if (isAllowedAgentSession(current)) {
          setSession(current);
          void syncActionCount(current);
        } else {
          setSession(null);
          setActionRequiredCount(0);
        }
      } catch {
        if (active) {
          setSession(null);
          setActionRequiredCount(0);
        }
      } finally {
        if (active) setAuthChecked(true);
      }
    };

    void init();

    const unsub = dataAdapter.onAuthStateChange((next) => {
      if (!active) return;
      if (isAllowedAgentSession(next)) {
        setSession(next);
        void syncActionCount(next);
      } else {
        setSession(null);
        setActionRequiredCount(0);
      }
      setAuthChecked(true);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [syncActionCount]);

  const signOutAgent = useCallback(async () => {
    await dataAdapter.signOut();
    setSession(null);
    setActionRequiredCount(0);
    navigate('/agent/login', { replace: true });
  }, [navigate]);

  const hasAgentSession = isAllowedAgentSession(session);
  const logoTarget = hasAgentSession ? '/agent' : '/agent/login';
  const isLoginRoute = location.pathname.startsWith('/agent/login');
  const showBottomNav = !isLoginRoute && hasAgentSession;
  const activeTab = resolveAgentTab(location.search);

  const handleSelectTab = (tab: AgentTabKey) => {
    navigate(`/agent?tab=${tab}`, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AgentShellContext.Provider
      value={{
        authChecked,
        hasAgentSession,
        session,
        actionRequiredCount,
        setActionRequiredCount,
        refreshSession,
        signOutAgent,
      }}
    >
      <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-[var(--surface-bg)] text-[var(--text-primary)]">
        <NetworkStatusBanner />
        <DemoPreviewBanner />

        {/* شريط علوي مستقل ومعزول لبوابة المناديب */}
        <header className="sticky top-0 z-40 w-full max-w-full overflow-x-clip border-b border-[var(--border-soft)] bg-[var(--nav-bg)] pt-[env(safe-area-inset-top)] backdrop-blur-md">
          <div className="mx-auto flex w-full min-w-0 max-w-3xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
            <Link
              to={logoTarget}
              className="flex min-w-0 items-center gap-2 transition hover:opacity-90 sm:gap-2.5"
              aria-label="بوابة المناديب الميدانيين — عون"
            >
              <Logo size="md" />
              <div className="min-w-0 leading-tight">
                <span className="block text-sm font-black tracking-tight text-[var(--brand-primary)] dark:text-white sm:text-base">
                  عون — بوابة المندوب
                </span>
                <span className="block truncate text-[10px] font-bold text-[var(--text-secondary)]">
                  بوابة المناديب الميدانيين (مستقلة)
                </span>
              </div>
            </Link>

            <div className="flex shrink-0 items-center gap-1.5">
              <ThemeToggle compact />
            </div>
          </div>
        </header>

        <main className="w-full min-w-0 max-w-full flex-1 overflow-x-clip">{children}</main>

        {showBottomNav && (
          <AgentBottomNav
            activeTab={activeTab}
            actionRequiredCount={actionRequiredCount}
            onSelectTab={handleSelectTab}
          />
        )}
      </div>
    </AgentShellContext.Provider>
  );
}
