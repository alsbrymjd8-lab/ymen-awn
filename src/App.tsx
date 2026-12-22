import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BottomNav } from './components/BottomNav';
import { DemoPreviewBanner } from './components/DemoPreviewBanner';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { OfflineBanner } from './components/OfflineBanner';
import { RoleGate } from './components/RoleGate';
import { ThemeProvider } from './context/ThemeContext';
import { AdminPage } from './pages/AdminPage';
import { AgentPage } from './pages/AgentPage';
import { HomePage } from './pages/HomePage';
import { MyOrdersPage } from './pages/MyOrdersPage';
import { OrderPage } from './pages/OrderPage';
import { RegisterWorkerPage } from './pages/RegisterWorkerPage';
import { ServicesPage } from './pages/ServicesPage';
import { WorkerDashboardPage } from './pages/WorkerDashboardPage';
import { WorkerLoginPage } from './pages/WorkerLoginPage';
import {
  getSelectedRole,
  shouldShowRoleGate,
  syncPreviewAppMode,
  type SelectedRole,
} from './utils/rolePreference';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppShell() {
  const location = useLocation();
  const [selectedRole, setSelectedRoleState] = useState<SelectedRole | null>(() =>
    getSelectedRole()
  );

  useEffect(() => {
    const syncRole = () => setSelectedRoleState(getSelectedRole());
    window.addEventListener('awn-role-changed', syncRole);
    return () => window.removeEventListener('awn-role-changed', syncRole);
  }, []);

  useEffect(() => {
    syncPreviewAppMode(location.search);
  }, [location.search]);

  const showRoleGate = shouldShowRoleGate(
    location.pathname,
    location.search,
    selectedRole
  );

  if (showRoleGate) {
    return (
      <div className="flex min-h-screen flex-col bg-[var(--surface-bg)] text-[var(--text-primary)]">
        <OfflineBanner />
        <DemoPreviewBanner />
        <main className="flex flex-1 flex-col">
          <RoleGate onSelectRole={() => setSelectedRoleState(getSelectedRole())} />
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface-bg)] text-[var(--text-primary)]">
      <OfflineBanner />
      <DemoPreviewBanner />
      <Header />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/order" element={<OrderPage />} />
          <Route path="/my-orders" element={<MyOrdersPage />} />
          <Route path="/worker" element={<WorkerDashboardPage />} />
          <Route path="/worker/login" element={<WorkerLoginPage />} />
          <Route path="/register-worker" element={<RegisterWorkerPage />} />
          <Route path="/agent" element={<AgentPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
      <BottomNav />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <ScrollToTop />
        <AppShell />
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
