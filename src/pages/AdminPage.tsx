import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { ImagePreviewModal } from '../components/ImagePreviewModal';
import { AdminDashboardTab } from '../components/admin/AdminDashboardTab';
import { AdminMoreTab } from '../components/admin/AdminMoreTab';
import { AgentsTab } from '../components/admin/AgentsTab';
import { OrdersTab } from '../components/admin/OrdersTab';
import { WorkersTab, type ProfilesFilterKey } from '../components/admin/WorkersTab';
import {
  useAdminShell,
  type AdminMoreSection,
  type AdminShellBadges,
  type AdminTabKey,
} from '../context/admin-shell-context';
import { useAppFeedback } from '../context/app-feedback-context';
import { useAdminRealtime } from '../hooks/useAdminRealtime';
import { dataAdapter } from '../services/dataService';
import type {
  AccountDeletionRequestRecord,
  AppSettings,
  ChatViolationRecord,
  District,
  Governorate,
  OrderRecord,
  OrderStatusV2,
  Profile,
  Trade,
  TradeCategory,
  WorkerRecord,
} from '../types';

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

const VALID_ADMIN_TABS = new Set<AdminTabKey>([
  'dashboard',
  'orders',
  'profiles',
  'agents',
  'more',
]);

const VALID_ORDER_STATUSES = new Set<OrderStatusV2>([
  'new',
  'awaiting_worker_quote',
  'worker_quoted',
  'quoted',
  'payment_submitted',
  'confirmed',
  'on_the_way',
  'arrived',
  'pending_admin_review',
  'completed',
  'cancelled',
]);

const VALID_PROFILE_FILTERS = new Set<ProfilesFilterKey>([
  'all',
  'pending_review',
  'resubmitted',
  'needs_docs',
  'updates',
  'approved',
  'rejected',
  'suspended',
  'inactive',
  'reactivation_requested',
]);

function computeBadges(
  orders: OrderRecord[],
  workers: WorkerRecord[],
  violations: ChatViolationRecord[],
  deletionRequests: AccountDeletionRequestRecord[]
): AdminShellBadges {
  // عدد الطلبات التي تحتاج إجراءً (بدون تكرار الطلب الواحد)
  const ordersActionCount = orders.filter(
    (o) =>
      o.status === 'new' ||
      o.status === 'worker_quoted' ||
      o.status === 'payment_submitted' ||
      o.status === 'pending_admin_review' ||
      (o.is_emergency && o.status !== 'completed' && o.status !== 'cancelled')
  ).length;

  // عدد الملفات التي تحتاج مراجعة (بدون تكرار الملف الواحد)
  const profilesReviewCount = workers.filter(
    (w) =>
      w.status === 'pending_review' ||
      w.profile_update_needs_review ||
      Boolean(w.reactivation_requested_at)
  ).length;

  const unreviewedViolationsCount = violations.filter((v) => !v.is_reviewed).length;
  const pendingDeletionsCount = deletionRequests.filter(
    (r) => r.status === 'pending' || r.status === 'processing'
  ).length;

  return {
    ordersActionCount,
    profilesReviewCount,
    unreviewedViolationsCount,
    pendingDeletionsCount,
    safetyAlertCount: unreviewedViolationsCount + pendingDeletionsCount,
  };
}

export function AdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    authChecked,
    hasAdminSession,
    session,
    badges,
    setBadges,
    setRealtimeStatus,
    soundEnabled,
    signOutAdmin,
  } = useAdminShell();
  const { showToast } = useAppFeedback();

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [violations, setViolations] = useState<ChatViolationRecord[]>([]);
  const [deletionRequests, setDeletionRequests] = useState<AccountDeletionRequestRecord[]>([]);
  const [safetyRefreshKey, setSafetyRefreshKey] = useState(0);
  const [governorates, setGovernorates] = useState<Governorate[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [categories, setCategories] = useState<TradeCategory[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [previewImg, setPreviewImg] = useState<{ src: string; title: string } | null>(
    null
  );
  const silentRefreshInFlightRef = useRef(false);

  const rawTab = searchParams.get('tab');
  const activeTab: AdminTabKey =
    rawTab && VALID_ADMIN_TABS.has(rawTab as AdminTabKey)
      ? (rawTab as AdminTabKey)
      : 'dashboard';

  const rawOrderStatus = searchParams.get('status');
  const orderStatusFilter: 'all' | OrderStatusV2 =
    rawOrderStatus && VALID_ORDER_STATUSES.has(rawOrderStatus as OrderStatusV2)
      ? (rawOrderStatus as OrderStatusV2)
      : 'all';
  const orderEmergencyOnly = searchParams.get('emergency') === '1';

  const rawProfileFilter = searchParams.get('filter');
  const profileFilter: ProfilesFilterKey =
    rawProfileFilter && VALID_PROFILE_FILTERS.has(rawProfileFilter as ProfilesFilterKey)
      ? (rawProfileFilter as ProfilesFilterKey)
      : 'all';

  const rawMoreSection = searchParams.get('section');
  const moreSection: AdminMoreSection | null =
    rawMoreSection === 'catalog' ||
    rawMoreSection === 'notifications' ||
    rawMoreSection === 'safety' ||
    rawMoreSection === 'settings'
      ? rawMoreSection
      : null;

  const refreshData = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = Boolean(opts?.silent);
    if (silent && silentRefreshInFlightRef.current) {
      return;
    }
    if (silent) {
      silentRefreshInFlightRef.current = true;
    } else {
      setLoadError('');
    }
    try {
      const [o, w, p, g, d, c, t, s, cv, dr] = await Promise.all([
        dataAdapter.listAllOrders(),
        dataAdapter.listAllWorkers(),
        dataAdapter.listProfiles(),
        dataAdapter.getGovernorates(true),
        dataAdapter.getDistricts(undefined, true),
        dataAdapter.getTradeCategories(true),
        dataAdapter.getTrades(undefined, true),
        dataAdapter.getSettings(),
        dataAdapter.adminListChatViolations().catch(() => [] as ChatViolationRecord[]),
        dataAdapter
          .adminListAccountDeletionRequests()
          .catch(() => [] as AccountDeletionRequestRecord[]),
      ]);
      setOrders(o);
      setWorkers(w);
      setProfiles(p);
      setGovernorates(g);
      setDistricts(d);
      setCategories(c);
      setTrades(t);
      setSettings(s);
      setViolations(cv);
      setDeletionRequests(dr);
    } catch (err) {
      if (!silent) {
        setLoadError(
          err instanceof Error ? err.message : 'تعذّر تحميل بيانات لوحة الإدارة.'
        );
      }
    } finally {
      if (silent) {
        silentRefreshInFlightRef.current = false;
      } else {
        setLoading(false);
      }
    }
  }, []);

  const refreshViolationsOnly = useCallback(async () => {
    try {
      const cv = await dataAdapter.adminListChatViolations();
      setViolations(cv);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    if (!hasAdminSession) return;
    let active = true;
    Promise.all([
      dataAdapter.listAllOrders(),
      dataAdapter.listAllWorkers(),
      dataAdapter.listProfiles(),
      dataAdapter.getGovernorates(true),
      dataAdapter.getDistricts(undefined, true),
      dataAdapter.getTradeCategories(true),
      dataAdapter.getTrades(undefined, true),
      dataAdapter.getSettings(),
      dataAdapter.adminListChatViolations().catch(() => [] as ChatViolationRecord[]),
      dataAdapter
        .adminListAccountDeletionRequests()
        .catch(() => [] as AccountDeletionRequestRecord[]),
    ])
      .then(([o, w, p, g, d, c, t, s, cv, dr]) => {
        if (!active) return;
        setOrders(o);
        setWorkers(w);
        setProfiles(p);
        setGovernorates(g);
        setDistricts(d);
        setCategories(c);
        setTrades(t);
        setSettings(s);
        setViolations(cv);
        setDeletionRequests(dr);
        setLoadError('');
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'تعذّر تحميل بيانات لوحة الإدارة.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasAdminSession]);

  const computedBadges = useMemo(
    () => computeBadges(orders, workers, violations, deletionRequests),
    [orders, workers, violations, deletionRequests]
  );

  useEffect(() => {
    if (!hasAdminSession) return;
    setBadges(computedBadges);
  }, [hasAdminSession, computedBadges, setBadges]);

  const handleSilentRefresh = useCallback(
    () => refreshData({ silent: true }),
    [refreshData]
  );

  const handleSafetyEvent = useCallback(() => {
    setSafetyRefreshKey((k) => k + 1);
  }, []);

  const { connectionMode, markOrderKnown } = useAdminRealtime({
    enabled: hasAdminSession,
    initialLoaded: !loading,
    orders,
    workers,
    violations,
    deletionRequests,
    soundEnabled,
    showToast,
    onSilentRefresh: handleSilentRefresh,
    onSafetyEvent: handleSafetyEvent,
  });

  useEffect(() => {
    setRealtimeStatus(connectionMode);
    return () => {
      setRealtimeStatus('idle');
    };
  }, [connectionMode, setRealtimeStatus]);

  const handlePatchOrder = useCallback((orderId: string, patch: Partial<OrderRecord>) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o))
    );
  }, []);

  const handlePatchWorker = useCallback((workerId: string, patch: Partial<WorkerRecord>) => {
    setWorkers((prev) =>
      prev.map((w) => (w.id === workerId ? { ...w, ...patch } : w))
    );
  }, []);

  if (!authChecked) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-56 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
      </div>
    );
  }

  if (!hasAdminSession || !session) {
    return <Navigate to="/admin/login" replace />;
  }

  const navigateOrders = (opts?: { status?: string; emergency?: boolean }) => {
    const next = new URLSearchParams();
    next.set('tab', 'orders');
    if (opts?.status && opts.status !== 'all') next.set('status', opts.status);
    if (opts?.emergency) next.set('emergency', '1');
    setSearchParams(next, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateProfiles = (filter?: string) => {
    const next = new URLSearchParams();
    next.set('tab', 'profiles');
    if (filter && filter !== 'all') next.set('filter', filter);
    setSearchParams(next, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateAgents = () => {
    setSearchParams({ tab: 'agents' }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateMoreSection = (section: AdminMoreSection | null) => {
    if (section) setSearchParams({ tab: 'more', section }, { replace: true });
    else setSearchParams({ tab: 'more' }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOrderStatusFilterChange = (nextStatus: 'all' | OrderStatusV2) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'orders');
    if (nextStatus === 'all') next.delete('status');
    else next.set('status', nextStatus);
    setSearchParams(next, { replace: true });
  };

  const handleOrderEmergencyChange = (nextEmergency: boolean) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'orders');
    if (nextEmergency) next.set('emergency', '1');
    else next.delete('emergency');
    setSearchParams(next, { replace: true });
  };

  const handleProfileFilterChange = (nextFilter: ProfilesFilterKey) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'profiles');
    if (nextFilter === 'all') next.delete('filter');
    else next.set('filter', nextFilter);
    setSearchParams(next, { replace: true });
  };

  const agentsCount = profiles.filter((p) => p.role === 'agent').length;

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-4 overflow-x-clip px-3.5 pb-[max(7.5rem,calc(6.5rem+env(safe-area-inset-bottom)))] pt-4 sm:px-6 sm:pt-6 lg:pb-12">
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-4 py-3 text-xs font-bold text-[var(--brand-emergency)]"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void refreshData()}
            className="rounded-xl bg-[var(--brand-emergency)] px-3 py-1.5 text-[11px] font-black text-white"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {loading && orders.length === 0 && workers.length === 0 ? (
        <div className="space-y-3">
          <div className="h-32 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
          <div className="h-56 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
        </div>
      ) : (
        <>
          {activeTab === 'dashboard' && (
            <AdminDashboardTab
              orders={orders}
              workers={workers}
              agentsCount={agentsCount}
              adminName={session.profile.full_name}
              onRefresh={refreshData}
              onNavigateOrders={navigateOrders}
              onNavigateProfiles={navigateProfiles}
              onNavigateAgents={navigateAgents}
              onNavigateWalletSettings={() => navigateMoreSection('settings')}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersTab
              orders={orders}
              workers={workers}
              trades={trades}
              governorates={governorates}
              districts={districts}
              settings={settings}
              statusFilter={orderStatusFilter}
              emergencyOnly={orderEmergencyOnly}
              onStatusFilterChange={handleOrderStatusFilterChange}
              onEmergencyOnlyChange={handleOrderEmergencyChange}
              onRefresh={refreshData}
              onPatchOrder={handlePatchOrder}
              onPatchWorker={handlePatchWorker}
              onOrderCreated={(orderId) => markOrderKnown(orderId, 'new')}
              violations={violations}
              onRefreshViolations={refreshViolationsOnly}
              onPreviewImage={(src, title) => setPreviewImg({ src, title })}
            />
          )}

          {activeTab === 'profiles' && (
            <WorkersTab
              workers={workers}
              trades={trades}
              governorates={governorates}
              districts={districts}
              activeFilter={profileFilter}
              onActiveFilterChange={handleProfileFilterChange}
              onRefresh={refreshData}
              onPatchWorker={handlePatchWorker}
              onPreviewImage={(src, title) => setPreviewImg({ src, title })}
            />
          )}

          {activeTab === 'agents' && (
            <AgentsTab
              profiles={profiles}
              workers={workers}
              onRefresh={handleSilentRefresh}
            />
          )}

          {activeTab === 'more' && (
            <AdminMoreTab
              section={moreSection}
              onSelectSection={navigateMoreSection}
              session={session}
              onSignOut={signOutAdmin}
              governorates={governorates}
              districts={districts}
              categories={categories}
              trades={trades}
              workers={workers}
              orders={orders}
              settings={settings}
              badges={badges}
              safetyRefreshKey={safetyRefreshKey}
              onSafetyChanged={() => void handleSilentRefresh()}
              onRefresh={handleSilentRefresh}
            />
          )}
        </>
      )}

      <ImagePreviewModal
        src={previewImg?.src ?? null}
        title={previewImg?.title}
        onClose={() => setPreviewImg(null)}
      />
    </div>
  );
}
