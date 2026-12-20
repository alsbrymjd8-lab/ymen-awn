import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ShieldCheck, UserPlus } from 'lucide-react';
import { dataService } from '../services/dataService';
import { ApkDownloadModal } from './ApkDownloadModal';

export function Header() {
  const [isApkModalOpen, setIsApkModalOpen] = useState(false);
  const [apkUrl, setApkUrl] = useState(() => dataService.getSettings().apkDownloadUrl);

  useEffect(() => {
    const syncSettings = () => {
      setApkUrl(dataService.getSettings().apkDownloadUrl);
    };
    window.addEventListener('awn-settings-updated', syncSettings);
    return () => window.removeEventListener('awn-settings-updated', syncSettings);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0F172A] text-white shadow-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 transition hover:opacity-90"
            aria-label="الصفحة الرئيسية - يمن عون"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F59E0B] text-[#0F172A] shadow-sm">
              <ShieldCheck className="h-6 w-6 stroke-[2.4]" />
            </div>
            <div className="leading-tight">
              <span className="block text-xl font-black tracking-tight text-white">
                يمن عون
              </span>
              <span className="hidden text-[11px] font-medium text-slate-300 sm:block">
                خدمات موثوقة لباب بيتك
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsApkModalOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-[#F59E0B] px-3 py-2 text-xs font-extrabold text-[#0F172A] shadow-sm transition hover:bg-amber-400 active:scale-[0.98] sm:px-4 sm:text-sm"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span className="hidden xs:inline sm:inline">حمّل تطبيق الأندرويد</span>
              <span className="xs:hidden sm:hidden">التطبيق APK</span>
            </button>

            <Link
              to="/register-worker"
              className="flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800/90 px-3 py-2 text-xs font-bold text-white transition hover:border-amber-400/60 hover:bg-slate-800 sm:px-4 sm:text-sm"
            >
              <UserPlus className="h-4 w-4 shrink-0 text-[#F59E0B]" />
              <span>سجّل كعامل</span>
            </Link>
          </div>
        </div>
      </header>

      <ApkDownloadModal
        isOpen={isApkModalOpen}
        onClose={() => setIsApkModalOpen(false)}
        apkUrl={apkUrl}
      />
    </>
  );
}
