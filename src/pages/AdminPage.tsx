import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  ClipboardList,
  FolderCog,
  Loader2,
  LogOut,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { ImagePreviewModal } from '../components/ImagePreviewModal';
import { Logo } from '../components/Logo';
import { AgentsTab } from '../components/admin/AgentsTab';
import { CatalogTab } from '../components/admin/CatalogTab';
import { NotificationsTab } from '../components/admin/NotificationsTab';
import { OrdersTab } from '../components/admin/OrdersTab';
import { SettingsTab } from '../components/admin/SettingsTab';
import { WorkersTab } from '../components/admin/WorkersTab';
import { isDemoMode } from '../lib/supabase';
import { dataAdapter } from '../services/dataService';
import type {
  AppSettings,
  AuthSession,
  District,
  Governorate,
  OrderRecord,
  Profile,
  Trade,
  TradeCategory,
  WorkerRecord,
} from '../types';

type AdminTab = 'orders' | 'workers' | 'agents' | 'catalog' | 'notifications' | 'settings';

const FALLBACK_SETTINGS: AppSettings = {
  id: 1,
  whatsapp_number: '774347612',
  call_phone: '774347612',
  working_hours_text: 'يومياً من 5:00 صباحاً حتى 10:00 مساءً',
  emergency_hours_text: 'خدمة الطوارئ متاحة 24 ساعة (وصول خلال ساعة إلى ساعتين)',
  payment_wallet_name: '',
  payment_wallet_number: '',
  payment_wallet_holder: '',
  payment_instructions: '',
  emergency_note: '',
  apk_download_url: '',
  updated_at: '',
};

export function AdminPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [identifierInput, setIdentifierInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [governorates, setGovernorates] = useState<Governorate[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [categories, setCategories] = useState<TradeCategory[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [previewImg, setPreviewImg] = useState<{ src: string; title: string } | null>(
    null
  );

  const refreshData = useCallback(async () => {
    const [o, w, p, g, d, c, t, s] = await Promise.all([
      dataAdapter.listAllOrders(),
      dataAdapter.listAllWorkers(),
      dataAdapter.listProfiles(),
      dataAdapter.getGovernorates(true),
      dataAdapter.getDistricts(undefined, true),
      dataAdapter.getTradeCategories(),
      dataAdapter.getTrades(undefined, true),
      dataAdapter.getSettings(),
    ]);
    setOrders(o);
    setWorkers(w);
    setProfiles(p);
    setGovernorates(g);
    setDistricts(d);
    setCategories(c);
    setTrades(t);
    setSettings(s);
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const current = await dataAdapter.getSession();
        if (!active) return;
        if (current && current.profile.role === 'admin' && current.profile.is_active) {
          setSession(current);
          await refreshData();
        }
      } finally {
        if (active) setAuthChecked(true);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [refreshData]);

  const handleSupabaseLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsSubmitting(true);
    try {
      const nextSession = await dataAdapter.signInWithIdentifier(
        identifierInput,
        passwordInput,
        'admin'
      );
      if (nextSession.profile.role !== 'admin' || !nextSession.profile.is_active) {
        await dataAdapter.signOut();
        setLoginError('هذا الحساب لا يملك صلاحية الدخول إلى لوحة الإدارة.');
        return;
      }
      setSession(nextSession);
      setPasswordInput('');
      await refreshData();
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'تعذّر تسجيل الدخول، تحقق من البيانات وحاول مرة أخرى.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoAdminLogin = async () => {
    if (!isDemoMode || !dataAdapter.signInDemoRole) return;
    setLoginError('');
    const nextSession = await dataAdapter.signInDemoRole('admin');
    setSession(nextSession);
    await refreshData();
  };

  const handleLogout = async () => {
    await dataAdapter.signOut();
    setSession(null);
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
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 shadow-[var(--shadow-card)] sm:p-8">
          <div className="flex justify-center">
            <Logo size="lg" />
          </div>

          <h1 className="mt-4 text-center text-xl font-black text-[var(--text-primary)]">
            لوحة تحكم إدارة عون
          </h1>
          <p className="mt-1 text-center text-xs text-[var(--text-secondary)]">
            {isDemoMode
              ? 'وضع المعاينة التجريبي مفعّل حالياً (لم يتم ربط Supabase بعد)'
              : 'سجّل الدخول بحساب المدير المعتمد عبر Supabase Auth'}
          </p>

          {loginError && (
            <div className="mt-4 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--brand-emergency)]">
              {loginError}
            </div>
          )}

          {isDemoMode ? (
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] px-3.5 py-2.5 text-center text-[11px] font-bold leading-5 text-[var(--text-primary)]">
                هذا الزر متاح فقط في وضع المعاينة قبل ربط Supabase ولا يعمل في الإنتاج.
              </div>
              <button
                type="button"
                onClick={() => void handleDemoAdminLogin()}
                className="w-full rounded-2xl bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
              >
                دخول معاينة: مدير تجريبي
              </button>
            </div>
          ) : (
            <form onSubmit={handleSupabaseLogin} className="mt-5 space-y-3.5">
              <div>
                <label
                  htmlFor="admin-identifier"
                  className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
                >
                  البريد الإلكتروني للمدير
                </label>
                <input
                  id="admin-identifier"
                  type="email"
                  dir="ltr"
                  value={identifierInput}
                  onChange={(e) => setIdentifierInput(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold outline-none focus:border-[var(--brand-accent)]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
                >
                  كلمة المرور
                </label>
                <input
                  id="admin-password"
                  type="password"
                  dir="ltr"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold outline-none focus:border-[var(--brand-accent)]"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                {isSubmitting ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <span>دخول للوحة التحكم</span>}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const newOrdersCount = orders.filter((o) => o.status === 'new').length;
  const pendingWorkersBadge = workers.filter(
    (w) => w.status === 'pending_review' || w.profile_update_needs_review
  ).length;

  const tabs: Array<{ key: AdminTab; label: string; icon: typeof ClipboardList; badge?: number }> = [
    { key: 'orders', label: 'الطلبات', icon: ClipboardList, badge: newOrdersCount },
    { key: 'workers', label: 'مقدّمو الخدمة', icon: Users, badge: pendingWorkersBadge },
    { key: 'agents', label: 'المناديب', icon: UserCheck },
    { key: 'catalog', label: 'المهن والمناطق', icon: FolderCog },
    { key: 'notifications', label: 'الإشعارات', icon: Bell },
    { key: 'settings', label: 'الإعدادات', icon: Settings },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 pb-28 pt-4 sm:px-6 sm:pt-6 md:pb-12">
      {/* الشريط العلوي للإدارة */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-[var(--brand-secondary)] p-4 text-white shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand-accent)] text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-black sm:text-xl">لوحة إدارة عون 2.0</h1>
            <p className="text-xs text-slate-300">
              {orders.length} طلبات • {workers.length} مقدّم خدمة •{' '}
              {profiles.filter((p) => p.role === 'agent').length} مناديب
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
        >
          <LogOut className="h-4 w-4" />
          <span>تسجيل خروج</span>
        </button>
      </div>

      {/* تبويبات الإدارة */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-extrabold transition sm:text-sm ${
                active
                  ? 'bg-[var(--brand-accent)] text-white shadow-xs'
                  : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.badge && tab.badge > 0 ? (
                <span className="rounded-full bg-[var(--brand-primary)] px-1.5 py-0.5 text-[10px] font-black text-white">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* محتوى التبويب */}
      {activeTab === 'orders' && (
        <OrdersTab
          orders={orders}
          workers={workers}
          trades={trades}
          governorates={governorates}
          districts={districts}
          onRefresh={refreshData}
          onPreviewImage={(src, title) => setPreviewImg({ src, title })}
        />
      )}

      {activeTab === 'workers' && (
        <WorkersTab
          workers={workers}
          trades={trades}
          governorates={governorates}
          districts={districts}
          onRefresh={refreshData}
          onPreviewImage={(src, title) => setPreviewImg({ src, title })}
        />
      )}

      {activeTab === 'agents' && (
        <AgentsTab
          profiles={profiles}
          workers={workers}
          onRefresh={refreshData}
        />
      )}

      {activeTab === 'catalog' && (
        <CatalogTab
          governorates={governorates}
          districts={districts}
          categories={categories}
          trades={trades}
          onRefresh={refreshData}
        />
      )}

      {activeTab === 'notifications' && (
        <NotificationsTab
          workers={workers}
          orders={orders}
          trades={trades}
          districts={districts}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsTab
          key={settings.updated_at}
          settings={settings}
          onRefresh={refreshData}
        />
      )}

      <ImagePreviewModal
        src={previewImg?.src ?? null}
        title={previewImg?.title}
        onClose={() => setPreviewImg(null)}
      />
    </div>
  );
}
