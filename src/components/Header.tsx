import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Download, UserPlus, Wrench } from 'lucide-react';
import { dataService } from '../services/dataService';
import { isRunningInsideApp } from '../utils/platform';
import { ApkDownloadModal } from './ApkDownloadModal';

export function Header() {
  const [isApkModalOpen, setIsApkModalOpen] = useState(false);
  const [apkUrl, setApkUrl] = useState(() => dataService.getSettings().apkDownloadUrl);
  const [insideApp] = useState(() => isRunningInsideApp());
  const location = useLocation();

  useEffect(() => {
    const syncSettings = () => {
      setApkUrl(dataService.getSettings().apkDownloadUrl);
    };
    window.addEventListener('awn-settings-updated', syncSettings);
    return () => window.removeEventListener('awn-settings-updated', syncSettings);
  }, []);

  const isOrderPage = location.pathname === '/order';
  const isRegisterPage = location.pathname === '/register-worker';

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-[#0F172A] text-white shadow-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
          {/* Brand Logo */}
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 transition hover:opacity-90"
            aria-label="الصفحة الرئيسية - يمن عون"
          >
            <img
              src="/logo.png"
              alt="شعار يمن عون"
              className="h-10 w-10 shrink-0 rounded-xl border border-amber-400/35 bg-[#10182B] object-cover shadow-sm sm:h-11 sm:w-11"
            />
            <div className="leading-tight">
              <span className="block text-base font-black tracking-tight text-white sm:text-xl">
                يمن عون
              </span>
              <span className="block text-[10px] font-medium text-slate-300 sm:text-[11px]">
                خدمات موثوقة لباب بيتك
              </span>
            </div>
          </Link>

          {/* Header Actions */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {!insideApp && (
              <button
                type="button"
                onClick={() => setIsApkModalOpen(true)}
                className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#F59E0B] px-2.5 text-[11px] font-extrabold text-[#0F172A] shadow-xs transition hover:bg-amber-400 active:scale-[0.98] sm:h-10 sm:px-4 sm:text-sm"
              >
                <Download className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span className="hidden sm:inline">حمّل تطبيق الأندرويد</span>
                <span className="sm:hidden">حمّل التطبيق</span>
              </button>
            )}

            {insideApp && (
              <Link
                to="/order"
                className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-extrabold transition sm:h-10 sm:px-4 sm:text-sm ${
                  isOrderPage
                    ? 'bg-amber-400 text-[#0F172A]'
                    : 'bg-[#F59E0B] text-[#0F172A] hover:bg-amber-400'
                }`}
              >
                <Wrench className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span>اطلب خدمة</span>
              </Link>
            )}

            <Link
              to="/register-worker"
              className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-[11px] font-bold transition sm:h-10 sm:px-4 sm:text-sm ${
                isRegisterPage
                  ? 'border-amber-400 bg-slate-800 text-amber-300'
                  : 'border-slate-600 bg-slate-800/90 text-white hover:border-amber-400/60 hover:bg-slate-800'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5 shrink-0 text-[#F59E0B] sm:h-4 sm:w-4" />
              <span>سجّل كعامل</span>
            </Link>
          </div>
        </div>
      </header>

      {!insideApp && (
        <ApkDownloadModal
          isOpen={isApkModalOpen}
          onClose={() => setIsApkModalOpen(false)}
          apkUrl={apkUrl}
        />
      )}
    </>
  );
}
