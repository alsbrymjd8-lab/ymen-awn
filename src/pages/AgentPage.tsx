import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  UserPlus,
  Users,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { WorkerRegistrationForm } from '../components/WorkerRegistrationForm';
import { isDemoMode } from '../lib/supabase';
import { dataAdapter } from '../services/dataService';
import type {
  AgentWorkerSummary,
  AuthSession,
  District,
  Governorate,
  Trade,
  WorkerStatusV2,
} from '../types';

type AgentTab = 'register' | 'list';

const STATUS_BADGE: Record<WorkerStatusV2, { label: string; className: string }> = {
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

export function AgentPage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Portal state
  const [activeTab, setActiveTab] = useState<AgentTab>('register');
  const [workers, setWorkers] = useState<AgentWorkerSummary[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [governorates, setGovernorates] = useState<Governorate[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [savedNotice, setSavedNotice] = useState('');

  const loadAgentData = useCallback(async () => {
    const [summary, tradeList, govs, dists] = await Promise.all([
      dataAdapter.getAgentWorkersSummary(),
      dataAdapter.getTrades(undefined, true),
      dataAdapter.getGovernorates(true),
      dataAdapter.getDistricts(undefined, true),
    ]);
    setWorkers(summary);
    setTrades(tradeList);
    setGovernorates(govs);
    setDistricts(dists);
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const current = await dataAdapter.getSession();
        if (!active) return;
        if (
          current &&
          current.profile.is_active &&
          (current.profile.role === 'agent' || current.profile.role === 'admin')
        ) {
          setSession(current);
          await loadAgentData();
        }
      } finally {
        if (active) setAuthChecked(true);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [loadAgentData]);

  const tradeNameMap = useMemo(
    () => new Map(trades.map((t) => [t.id, t.name])),
    [trades]
  );
  const govNameMap = useMemo(
    () => new Map(governorates.map((g) => [g.id, g.name])),
    [governorates]
  );
  const distNameMap = useMemo(
    () => new Map(districts.map((d) => [d.id, d.name])),
    [districts]
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const nextSession = await dataAdapter.signInWithIdentifier(
        identifier,
        password,
        'agent'
      );
      if (
        !nextSession.profile.is_active ||
        (nextSession.profile.role !== 'agent' && nextSession.profile.role !== 'admin')
      ) {
        await dataAdapter.signOut();
        setLoginError('هذا الحساب غير مصرح له بدخول بوابة المناديب.');
        return;
      }
      setSession(nextSession);
      await loadAgentData();
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : 'بيانات الدخول غير صحيحة أو الحساب معطّل.'
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const handleDemoAgentLogin = async () => {
    if (!isDemoMode || !dataAdapter.signInDemoRole) return;
    setLoginError('');
    const nextSession = await dataAdapter.signInDemoRole('agent');
    setSession(nextSession);
    await loadAgentData();
  };

  const handleSignOut = async () => {
    await dataAdapter.signOut();
    setSession(null);
    setWorkers([]);
  };

  if (!authChecked) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="h-56 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col justify-center px-4 pb-28 pt-10 sm:px-6 md:pb-12">
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 shadow-[var(--shadow-card)] sm:p-7">
          <div className="flex justify-center">
            <Logo size="lg" />
          </div>
          <h1 className="mt-4 text-center text-xl font-black text-[var(--text-primary)]">
            بوابة المناديب الميدانيين
          </h1>
          <p className="mt-1 text-center text-xs text-[var(--text-secondary)]">
            مخصصة لمناديب عون المعتمدين لتسجيل مقدّمي الخدمة فقط
          </p>

          {loginError && (
            <div className="mt-4 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--brand-emergency)]">
              {loginError}
            </div>
          )}

          {isDemoMode ? (
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] px-3.5 py-2.5 text-center text-[11px] font-bold leading-5 text-[var(--text-primary)]">
                وضع المعاينة التجريبي: استخدم الزر أدناه للدخول كمندوب تجريبي.
              </div>
              <button
                type="button"
                onClick={() => void handleDemoAgentLogin()}
                className="w-full rounded-2xl bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
              >
                دخول معاينة: مندوب تجريبي
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="mt-5 space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
                  البريد الإلكتروني أو رقم الهاتف
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="agent@example.com / 77..."
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
                  كلمة المرور
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                  <input
                    type="password"
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-3 pl-4 pr-10 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loggingIn}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                {loggingIn ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                ) : (
                  <span>دخول البوابة</span>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-28 pt-4 sm:px-6 sm:pt-6 md:pb-12">
      {/* شريط المندوب العلوي */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-[var(--brand-secondary)] p-4 text-white shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand-accent)] text-white">
            <Users className="h-5.5 w-5.5" />
          </span>
          <div>
            <h1 className="text-base font-black sm:text-lg">
              {session.profile.full_name}
            </h1>
            <p className="text-[11px] text-slate-300">
              بوابة المندوب الميداني • {workers.length} مقدّم خدمة مضاف
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20"
        >
          <LogOut className="h-4 w-4" />
          <span>خروج</span>
        </button>
      </div>

      {/* تبويبان فقط */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setActiveTab('register');
            setSavedNotice('');
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-3 text-xs font-black transition sm:text-sm ${
            activeTab === 'register'
              ? 'bg-[var(--brand-accent)] text-white shadow-xs'
              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <UserPlus className="h-4 w-4" />
          <span>تسجيل مقدّم خدمة جديد</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('list');
            void loadAgentData();
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-3 text-xs font-black transition sm:text-sm ${
            activeTab === 'list'
              ? 'bg-[var(--brand-accent)] text-white shadow-xs'
              : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          <span>مقدّمو الخدمة الذين أضفتهم ({workers.length})</span>
        </button>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-bold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {activeTab === 'register' ? (
        <WorkerRegistrationForm
          mode="agent"
          agentId={session.profile.id}
          agentName={session.profile.full_name}
          onSuccess={(result) => {
            setSavedNotice(
              `تم تسجيل مقدّم الخدمة «${result.fullName}» وإرساله لمراجعة إدارة عون بنجاح.`
            );
            void loadAgentData();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      ) : (
        <section className="space-y-3">
          <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-4 py-3 text-xs font-bold text-[var(--text-secondary)]">
            إجمالي مقدّمي الخدمة الذين أضفتهم:{' '}
            <strong className="text-[var(--text-primary)]">{workers.length}</strong>{' '}
            — تُخفى صور الهوية والعناوين الدقيقة تلقائياً بعد الحفظ لحماية الخصوصية.
          </div>

          {workers.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
              لم تضف أي مقدّم خدمة بعد.
            </div>
          ) : (
            workers.map((w) => {
              const badge = STATUS_BADGE[w.status];
              const tradeLabels = [
                ...w.trade_ids.map((id) => tradeNameMap.get(id)).filter(Boolean),
                ...w.trades_custom,
              ];
              const area = [
                govNameMap.get(w.governorate_id),
                w.district_id ? distNameMap.get(w.district_id) : w.custom_area_text,
              ]
                .filter(Boolean)
                .join(' — ');
              const dateText = new Date(w.created_at).toLocaleDateString('ar-YE', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              });

              return (
                <article
                  key={w.id}
                  className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-[var(--text-primary)]">
                        {w.full_name}
                      </h3>
                      <p className="mt-1 text-xs font-semibold text-[var(--text-secondary)]">
                        {tradeLabels.join('، ') || 'غير محدد'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-black ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-[var(--brand-accent)]" />
                      <span>{area || '—'}</span>
                    </span>
                    <span>{dateText}</span>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}
