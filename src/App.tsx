import { lazy, Suspense, useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AppUpdateModal } from './components/AppUpdateModal';
import { BottomNav } from './components/BottomNav';
import { DemoPreviewBanner } from './components/DemoPreviewBanner';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { NetworkStatusBanner } from './components/NetworkStatusBanner';
import { PauseOrdersBanner } from './components/PauseOrdersBanner';
import { RoleGate } from './components/RoleGate';
import { ThemeProvider } from './context/ThemeContext';
import { AppFeedbackProvider } from './components/ui/AppFeedback';
import { usePlatformSettings } from './hooks/usePlatformSettings';
import { HomePage } from './pages/HomePage';
import { MyOrdersPage } from './pages/MyOrdersPage';
import { OrderPage } from './pages/OrderPage';
import { ServicesPage } from './pages/ServicesPage';
import { dataAdapter } from './services/dataService';
import { getAdminPreviewSession } from './utils/adminPreviewSession';
import {
  getSelectedRole,
  isAdminRoute,
  isAgentRoute,
  isWorkerRoute,
  shouldRedirectWorkerFromHome,
  shouldShowRoleGate,
  syncPreviewAppMode,
  type SelectedRole,
} from './utils/rolePreference';

// تقسيم الحزم للأقسام المعزولة (Admin / Agent / Worker) حتى لا يحمّل العميل كودها عند فتح /
const AdminShell = lazy(() =>
  import('./components/AdminShell').then((m) => ({ default: m.AdminShell }))
);
const AdminLoginPage = lazy(() =>
  import('./pages/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);

const AgentShell = lazy(() =>
  import('./components/AgentShell').then((m) => ({ default: m.AgentShell }))
);
const AgentLoginPage = lazy(() =>
  import('./pages/AgentLoginPage').then((m) => ({ default: m.AgentLoginPage }))
);
const AgentPage = lazy(() =>
  import('./pages/AgentPage').then((m) => ({ default: m.AgentPage }))
);

const WorkerShell = lazy(() =>
  import('./components/WorkerShell').then((m) => ({ default: m.WorkerShell }))
);
const RegisterWorkerPage = lazy(() =>
  import('./pages/RegisterWorkerPage').then((m) => ({ default: m.RegisterWorkerPage }))
);
const WorkerLoginPage = lazy(() =>
  import('./pages/WorkerLoginPage').then((m) => ({ default: m.WorkerLoginPage }))
);
const WorkerDashboardPage = lazy(() =>
  import('./pages/WorkerDashboardPage').then((m) => ({ default: m.WorkerDashboardPage }))
);

const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);

function PortalLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--surface-bg)] px-4 text-center text-[var(--text-primary)]"
    >
      <div className="h-9 w-9 animate-spin rounded-full border-3 border-[var(--border-soft)] border-t-[var(--brand-primary)] dark:border-t-[var(--brand-accent)]" />
      <p className="text-xs font-extrabold text-[var(--text-secondary)]">
        جاري التحميل...
      </p>
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AndroidBackButtonHandler() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let disposed = false;
    let handle: { remove: () => Promise<void> } | null = null;

    void CapApp.addListener('backButton', ({ canGoBack }) => {
      const isRootRoute =
        pathname === '/' ||
        pathname === '/worker' ||
        pathname === '/worker/login' ||
        pathname === '/agent' ||
        pathname === '/agent/login' ||
        pathname === '/admin' ||
        pathname === '/admin/login';

      if (canGoBack && !isRootRoute && window.history.length > 1) {
        navigate(-1);
        return;
      }
      void CapApp.exitApp();
    }).then((listener) => {
      if (disposed) {
        void listener.remove();
        return;
      }
      handle = listener;
    });

    return () => {
      disposed = true;
      if (handle) {
        void handle.remove();
      }
    };
  }, [navigate, pathname]);

  return null;
}

function WorkerHomeRedirect() {
  const [target, setTarget] = useState<'/worker' | '/worker/login' | null>(null);

  useEffect(() => {
    let active = true;
    dataAdapter
      .getSession()
      .then((session) => {
        if (!active) return;
        const isWorker = Boolean(session && session.profile.role === 'worker');
        setTarget(isWorker ? '/worker' : '/worker/login');
      })
      .catch(() => {
        if (active) setTarget('/worker/login');
      });
    return () => {
      active = false;
    };
  }, []);

  if (!target) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--surface-bg)] px-4">
        <div className="h-12 w-12 animate-pulse rounded-2xl bg-[var(--brand-primary-soft)]" />
      </div>
    );
  }

  return <Navigate to={target} replace />;
}

function AppShell() {
  const location = useLocation();
  const [selectedRole, setSelectedRoleState] = useState<SelectedRole | null>(() =>
    getSelectedRole()
  );
  const isAdminPath = isAdminRoute(location.pathname);
  const isAgentPath = isAgentRoute(location.pathname);
  const platformSettings = usePlatformSettings(!isAdminPath && !isAgentPath);

  useEffect(() => {
    const syncRole = () => setSelectedRoleState(getSelectedRole());
    window.addEventListener('awn-role-changed', syncRole);
    return () => window.removeEventListener('awn-role-changed', syncRole);
  }, []);

  useEffect(() => {
    syncPreviewAppMode(location.search);
  }, [location.search]);

  // 1) جميع مسارات لوحة الإدارة معزولة تماماً وتبقى عاملة دائماً حتى أثناء الصيانة أو التحديث الإجباري
  if (isAdminPath) {
    return (
      <Suspense fallback={<PortalLoadingFallback />}>
        <AdminShell>
          <Routes>
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/*" element={<Navigate to="/admin?tab=dashboard" replace />} />
          </Routes>
        </AdminShell>
      </Suspense>
    );
  }

  // 1.5) جميع مسارات المناديب الميدانيين معزولة بالكامل داخل AgentShell
  if (isAgentPath) {
    return (
      <Suspense fallback={<PortalLoadingFallback />}>
        <AgentShell>
          <Routes>
            <Route path="/agent/login" element={<AgentLoginPage />} />
            <Route path="/agent" element={<AgentPage />} />
            <Route path="/agent/*" element={<Navigate to="/agent" replace />} />
          </Routes>
        </AgentShell>
      </Suspense>
    );
  }

  // 1.75) جميع مسارات مقدّم الخدمة معزولة بالكامل داخل WorkerShell
  if (isWorkerRoute(location.pathname)) {
    const isAdminPreviewWorker = getAdminPreviewSession() !== null;
    if (!isAdminPreviewWorker && platformSettings?.maintenance_mode === 'full') {
      return <MaintenanceScreen settings={platformSettings} />;
    }

    return (
      <Suspense fallback={<PortalLoadingFallback />}>
        <WorkerShell>
          <Routes>
            <Route path="/register-worker" element={<RegisterWorkerPage />} />
            <Route path="/register-worker/*" element={<Navigate to="/register-worker" replace />} />
            <Route path="/worker/login" element={<WorkerLoginPage />} />
            <Route path="/worker" element={<WorkerDashboardPage />} />
            <Route path="/worker/*" element={<Navigate to="/worker" replace />} />
          </Routes>
        </WorkerShell>
        <AppUpdateModal settings={isAdminPreviewWorker ? null : platformSettings} />
      </Suspense>
    );
  }

  // وضع الصيانة الشاملة على مسارات العميل وبداية التطبيق (لا يشمل /admin)
  if (platformSettings?.maintenance_mode === 'full') {
    return <MaintenanceScreen settings={platformSettings} />;
  }

  // 2) شاشة اختيار الدور (APK فقط أو عند وجود ?preview_app=1)
  const showRoleGate = shouldShowRoleGate(
    location.pathname,
    location.search,
    selectedRole
  );

  if (showRoleGate) {
    return (
      <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-[var(--surface-bg)] text-[var(--text-primary)]">
        <NetworkStatusBanner />
        <DemoPreviewBanner />
        <main className="flex w-full min-w-0 max-w-full flex-1 flex-col overflow-x-clip">
          <RoleGate onSelectRole={() => setSelectedRoleState(getSelectedRole())} />
        </main>
        <AppUpdateModal settings={platformSettings} />
      </div>
    );
  }

  // 3) عند إعادة فتح APK (أو جلسة ?preview_app=1) بدور محفوظ = 'worker':
  //    توجيه فوري إلى /worker أو /worker/login دون عرض واجهة العميل أبداً.
  if (shouldRedirectWorkerFromHome(location.pathname, location.search, selectedRole)) {
    return (
      <>
        <WorkerHomeRedirect />
        <AppUpdateModal settings={platformSettings} />
      </>
    );
  }

  // 4) واجهة العميل الرئيسية فقط (قسم الحرفيين والمناديب والإدارة جميعها معزولة في أغلفة مستقلة)
  return (
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-[var(--surface-bg)] text-[var(--text-primary)]">
      <NetworkStatusBanner />
      <DemoPreviewBanner />
      <PauseOrdersBanner settings={platformSettings} />
      <Header />
      <main className="w-full min-w-0 max-w-full flex-1 overflow-x-clip">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/order" element={<OrderPage />} />
          <Route path="/my-orders" element={<MyOrdersPage />} />
          <Route
            path="/privacy"
            element={
              <Suspense fallback={<PortalLoadingFallback />}>
                <PrivacyPage />
              </Suspense>
            }
          />
          <Route
            path="/terms"
            element={
              <Suspense fallback={<PortalLoadingFallback />}>
                <TermsPage />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
      <BottomNav />
      <AppUpdateModal settings={platformSettings} />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AppFeedbackProvider>
        <BrowserRouter>
          <ScrollToTop />
          <AndroidBackButtonHandler />
          <AppShell />
        </BrowserRouter>
      </AppFeedbackProvider>
    </ThemeProvider>
  );
}

export default App;
