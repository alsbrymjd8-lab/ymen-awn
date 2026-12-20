import { useCallback, useState } from 'react';
import {
  ClipboardList,
  Lock,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ImagePreviewModal } from '../components/ImagePreviewModal';
import { OrdersTab } from '../components/admin/OrdersTab';
import { SettingsTab } from '../components/admin/SettingsTab';
import { WorkersTab } from '../components/admin/WorkersTab';
import { dataService } from '../services/dataService';

type AdminTab = 'orders' | 'workers' | 'settings';

export function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(() =>
    dataService.isAdminAuthenticated()
  );
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState(() => dataService.getOrders());
  const [workers, setWorkers] = useState(() => dataService.getWorkers());
  const [settings, setSettings] = useState(() => dataService.getSettings());
  const [previewImg, setPreviewImg] = useState<{ src: string; title: string } | null>(
    null
  );

  const refreshData = useCallback(() => {
    setOrders(dataService.getOrders());
    setWorkers(dataService.getWorkers());
    setSettings(dataService.getSettings());
  }, []);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (dataService.loginAdmin(passwordInput)) {
      setIsAuthenticated(true);
      setPasswordInput('');
      refreshData();
    } else {
      setLoginError('كلمة المرور غير صحيحة، يرجى المحاولة مرة أخرى.');
    }
  };

  const handleLogout = () => {
    dataService.logoutAdmin();
    setIsAuthenticated(false);
  };

  if (!isAuthenticated) {
    return (
      <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-14 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F172A] text-[#F59E0B]">
            <Lock className="h-7 w-7" />
          </div>

          <h1 className="mt-4 text-center text-xl font-black text-[#0F172A]">
            دخول لوحة تحكم الإدارة
          </h1>
          <p className="mt-1 text-center text-xs text-slate-500">
            شاشة دخول تجريبية لإدارة الطلبات والعمال والإعدادات
          </p>

          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-center text-xs font-semibold text-amber-900">
            تلميح للتجربة: كلمة المرور الافتراضية هي{' '}
            <code dir="ltr" className="rounded bg-white px-1.5 py-0.5 font-extrabold">
              admin123
            </code>
          </div>

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            {loginError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-700">
                {loginError}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-bold text-[#0F172A]"
              >
                كلمة مرور المدير
              </label>
              <input
                id="admin-password"
                type="password"
                dir="ltr"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-left text-sm outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-amber-400/40"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#0F172A] px-5 py-3.5 text-sm font-extrabold text-[#F59E0B] transition hover:bg-slate-800"
            >
              دخول للوحة التحكم
            </button>
          </form>
        </div>
      </div>
    );
  }

  const newOrdersCount = orders.filter((o) => o.status === 'new').length;
  const pendingWorkersCount = workers.filter((w) => w.status === 'pending').length;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Top Admin Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#0F172A] p-4 text-white sm:p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F59E0B] text-[#0F172A]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-black sm:text-xl">لوحة تحكم إدارة يمن عون</h1>
            <p className="text-xs text-slate-300">
              {orders.length} طلبات • {workers.length} عمال مسجلين
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
        >
          <LogOut className="h-4 w-4" />
          <span>تسجيل خروج</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="mb-6 grid grid-cols-3 gap-2 border-b border-slate-200 pb-3 sm:flex sm:flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-[11px] font-extrabold transition sm:px-4 sm:text-sm ${
            activeTab === 'orders'
              ? 'bg-[#F59E0B] text-[#0F172A] shadow-xs'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ClipboardList className="h-4 w-4 shrink-0" />
          <span className="truncate">الطلبات</span>
          {newOrdersCount > 0 && (
            <span className="rounded-full bg-[#0F172A] px-1.5 py-0.5 text-[10px] font-bold text-[#F59E0B]">
              {newOrdersCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('workers')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-[11px] font-extrabold transition sm:px-4 sm:text-sm ${
            activeTab === 'workers'
              ? 'bg-[#F59E0B] text-[#0F172A] shadow-xs'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Users className="h-4 w-4 shrink-0" />
          <span className="truncate">العمال</span>
          {pendingWorkersCount > 0 && (
            <span className="rounded-full bg-[#0F172A] px-1.5 py-0.5 text-[10px] font-bold text-[#F59E0B]">
              {pendingWorkersCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-[11px] font-extrabold transition sm:px-4 sm:text-sm ${
            activeTab === 'settings'
              ? 'bg-[#F59E0B] text-[#0F172A] shadow-xs'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span className="truncate">الإعدادات</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'orders' && (
        <OrdersTab
          orders={orders}
          workers={workers}
          adminWhatsapp={settings.adminWhatsapp}
          onRefresh={refreshData}
          onPreviewImage={(src, title) => setPreviewImg({ src, title })}
        />
      )}

      {activeTab === 'workers' && (
        <WorkersTab
          workers={workers}
          onRefresh={refreshData}
          onPreviewImage={(src, title) => setPreviewImg({ src, title })}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsTab settings={settings} onRefresh={refreshData} />
      )}

      <ImagePreviewModal
        src={previewImg?.src ?? null}
        title={previewImg?.title}
        onClose={() => setPreviewImg(null)}
      />
    </div>
  );
}
