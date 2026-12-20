import { useState } from 'react';
import { CheckCircle2, Link2, Phone, RotateCcw, Save } from 'lucide-react';
import { dataService } from '../../services/dataService';
import type { PlatformSettings } from '../../types';
import { isValidYemeniPhone } from '../../utils/phone';

interface SettingsTabProps {
  settings: PlatformSettings;
  onRefresh: () => void;
}

export function SettingsTab({ settings, onRefresh }: SettingsTabProps) {
  const [adminWhatsapp, setAdminWhatsapp] = useState(settings.adminWhatsapp);
  const [apkDownloadUrl, setApkDownloadUrl] = useState(settings.apkDownloadUrl);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavedMsg('');

    if (!isValidYemeniPhone(adminWhatsapp)) {
      setErrorMsg('يرجى إدخال رقم واتساب يمني صحيح للإدارة (9 أرقام يبدأ بـ 77/78/73/71/70)');
      return;
    }
    if (!apkDownloadUrl.trim()) {
      setErrorMsg('يرجى إدخال رابط تحميل تطبيق الأندرويد');
      return;
    }

    const updated = dataService.updateSettings({
      adminWhatsapp,
      apkDownloadUrl,
    });
    setAdminWhatsapp(updated.adminWhatsapp);
    setApkDownloadUrl(updated.apkDownloadUrl);
    setSavedMsg('تم حفظ الإعدادات وتحديث رابط التحميل بنجاح.');
    onRefresh();
  };

  const handleResetDemo = () => {
    const confirmed = window.confirm(
      'هل أنت متأكد من إعادة ضبط البيانات التجريبية؟ سيتم استرجاع 5 عمال و3 طلبات افتراضية.'
    );
    if (!confirmed) return;

    dataService.resetDemoData();
    const fresh = dataService.getSettings();
    setAdminWhatsapp(fresh.adminWhatsapp);
    setApkDownloadUrl(fresh.apkDownloadUrl);
    setErrorMsg('');
    setSavedMsg('تمت إعادة ضبط البيانات التجريبية بنجاح.');
    onRefresh();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
      >
        <div>
          <h2 className="text-lg font-black text-[#0F172A]">إعدادات المنصة</h2>
          <p className="mt-1 text-xs text-slate-500">
            أي تعديل هنا ينعكس فوراً في أزرار الواتساب ونافذة تحميل تطبيق الأندرويد.
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">
            {errorMsg}
          </div>
        )}

        {savedMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="admin-wa"
            className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
          >
            <Phone className="h-4 w-4 text-[#F59E0B]" />
            <span>رقم واتساب الإدارة</span>
          </label>
          <input
            id="admin-wa"
            type="tel"
            dir="ltr"
            value={adminWhatsapp}
            onChange={(e) => setAdminWhatsapp(e.target.value)}
            placeholder="770123456"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-left text-sm font-semibold text-[#0F172A] outline-none focus:border-[#0F172A]"
            required
          />
          <p className="mt-1 text-[11px] text-slate-500">
            يُستخدم في زر تواصل العميل السريع ورسائل توجيه العمال.
          </p>
        </div>

        <div>
          <label
            htmlFor="apk-url"
            className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
          >
            <Link2 className="h-4 w-4 text-[#F59E0B]" />
            <span>رابط تحميل تطبيق الأندرويد (APK)</span>
          </label>
          <input
            id="apk-url"
            type="url"
            dir="ltr"
            value={apkDownloadUrl}
            onChange={(e) => setApkDownloadUrl(e.target.value)}
            placeholder="https://github.com/.../app-release.apk"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-left text-sm text-[#0F172A] outline-none focus:border-[#0F172A]"
            required
          />
          <p className="mt-1 text-[11px] text-slate-500">
            رابط مباشر من Google Drive أو GitHub Releases؛ يتحدث زر التحميل في الموقع فوراً.
          </p>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-[#F59E0B] px-5 py-3 text-sm font-black text-[#0F172A] transition hover:bg-amber-400"
        >
          <Save className="h-4 w-4" />
          <span>حفظ الإعدادات</span>
        </button>
      </form>

      {/* Demo Data Reset */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h3 className="text-base font-black text-[#0F172A]">إدارة البيانات التجريبية</h3>
        <p className="mt-1 text-xs leading-6 text-slate-600">
          يعمل التطبيق حالياً محلياً عبر <code className="rounded bg-slate-100 px-1.5 py-0.5">localStorage</code>. يمكنك استعادة البيانات الافتراضية (5 عمال و3 طلبات) في أي وقت للتجربة.
        </p>
        <button
          type="button"
          onClick={handleResetDemo}
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100"
        >
          <RotateCcw className="h-4 w-4" />
          <span>إعادة ضبط البيانات التجريبية</span>
        </button>
      </div>
    </div>
  );
}
