import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, MessageCircle, Phone } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { dataAdapter } from '../services/dataService';
import { buildWhatsAppUrl, formatDisplayPhone } from '../utils/phone';
import { ApkDownloadModal } from './ApkDownloadModal';
import { Logo } from './Logo';

const CURRENT_YEAR = new Date().getFullYear();

/**
 * تذييل نظيف بدون أي رابط للوحة الإدارة أو المندوب.
 */
export function Footer() {
  const [supportPhone, setSupportPhone] = useState('774347612');
  const [callPhone, setCallPhone] = useState('774347612');
  const [apkUrl, setApkUrl] = useState('');
  const [workingHours, setWorkingHours] = useState('يومياً من 5:00 ص حتى 10:00 م');
  const [isApkModalOpen, setIsApkModalOpen] = useState(false);
  const [isNativeApp] = useState(() => Capacitor.isNativePlatform());

  useEffect(() => {
    let active = true;
    const sync = async () => {
      try {
        const settings = await dataAdapter.getSettings();
        if (!active) return;
        setSupportPhone(settings.whatsapp_number || '774347612');
        setCallPhone(settings.call_phone || settings.whatsapp_number || '774347612');
        setApkUrl(settings.apk_download_url || '');
        if (settings.working_hours_text) setWorkingHours(settings.working_hours_text);
      } catch {
        // Keep safe defaults
      }
    };
    void sync();
    window.addEventListener('awn-settings-updated', sync);
    return () => {
      active = false;
      window.removeEventListener('awn-settings-updated', sync);
    };
  }, []);

  const supportUrl = buildWhatsAppUrl(
    supportPhone,
    'السلام عليكم فريق عون، لدي استفسار بخصوص خدمات المنصة.'
  );

  return (
    <>
      <footer className="mt-auto border-t border-[var(--border-soft)] bg-[var(--surface-card)] pb-24 text-[var(--text-secondary)] md:pb-6">
        <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Logo size="md" />
              <div>
                <span className="block text-base font-black text-[var(--brand-primary)] dark:text-white">
                  منصة عون
                </span>
                <p className="mt-1 max-w-sm text-xs leading-6 text-[var(--text-secondary)]">
                  وساطة موثوقة للأعمال اليدوية والصيانة والتشطيبات. {workingHours}، وطوارئ 24 ساعة.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <a
                href={`tel:${callPhone}`}
                dir="ltr"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2 text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/40"
              >
                <Phone className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                <span>{formatDisplayPhone(callPhone)}</span>
              </a>

              <a
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/12 px-3 py-2 text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-400"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>واتساب الدعم</span>
              </a>

              {!isNativeApp && (
                <button
                  type="button"
                  onClick={() => setIsApkModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand-accent)] px-3 py-2 font-extrabold text-white transition hover:bg-[var(--brand-accent-hover)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>تحميل APK</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-col items-center justify-between gap-2 border-t border-[var(--border-soft)] pt-4 text-center text-[11px] text-[var(--text-secondary)] sm:flex-row">
            <span>جميع الحقوق محفوظة لمنصة عون © {CURRENT_YEAR}</span>
            <nav aria-label="الروابط القانونية" className="flex items-center gap-4 font-bold">
              <Link to="/privacy" className="transition hover:text-[var(--brand-primary)] dark:hover:text-white">
                سياسة الخصوصية وحذف الحساب
              </Link>
              <Link to="/terms" className="transition hover:text-[var(--brand-primary)] dark:hover:text-white">
                الشروط والسياسات
              </Link>
            </nav>
          </div>
        </div>
      </footer>

      {!isNativeApp && (
        <ApkDownloadModal
          isOpen={isApkModalOpen}
          onClose={() => setIsApkModalOpen(false)}
          apkUrl={apkUrl}
        />
      )}
    </>
  );
}
