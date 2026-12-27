import { MessageCircle, Wrench } from 'lucide-react';
import type { AppSettings } from '../types';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  UNIFIED_SUPPORT_PHONE,
} from '../utils/constants';
import { buildWhatsAppUrl, formatDisplayPhone } from '../utils/phone';
import { Logo } from './Logo';

interface MaintenanceScreenProps {
  settings: AppSettings;
}

/**
 * شاشة الصيانة الشاملة (maintenance_mode = 'full') — تظهر لمسارات العميل ومقدّم الخدمة فقط،
 * مع إبقاء لوحة الإدارة (/admin و /admin/login) عاملة دائماً.
 */
export function MaintenanceScreen({ settings }: MaintenanceScreenProps) {
  const message =
    settings.maintenance_message?.trim() || DEFAULT_MAINTENANCE_MESSAGE;
  const supportPhone = settings.whatsapp_number?.trim() || UNIFIED_SUPPORT_PHONE;
  const whatsappUrl = buildWhatsAppUrl(
    supportPhone,
    'السلام عليكم فريق عون، أحتاج مساعدة عاجلة أثناء فترة صيانة التطبيق.'
  );

  return (
    <div
      dir="rtl"
      className="flex min-h-screen w-full max-w-full flex-col items-center justify-center overflow-x-clip bg-[var(--surface-bg)] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-[var(--text-primary)]"
    >
      <div className="w-full max-w-md rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 text-center shadow-[var(--shadow-float)] sm:p-8">
        <div className="mx-auto flex flex-col items-center gap-3">
          <div className="relative inline-flex items-center justify-center">
            <Logo size="lg" className="h-16 w-16 shadow-md" />
            <span className="absolute -bottom-1 -left-1 inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--surface-card)] bg-[var(--brand-primary)] text-white shadow-xs">
              <Wrench className="h-3.5 w-3.5" />
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-primary-soft)] px-3 py-1 text-[11px] font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
            تحديث وصيانة مجدولة
          </span>
        </div>

        <h1 className="mt-4 text-xl font-black leading-snug text-[var(--text-primary)] sm:text-2xl">
          منصة «عون» في وضع الصيانة حالياً
        </h1>

        <p className="mt-3 text-sm leading-7 text-[var(--text-secondary)]">
          {message}
        </p>

        <div className="mt-6 space-y-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.985]"
          >
            <MessageCircle className="h-4.5 w-4.5 shrink-0" />
            <span>التواصل عبر واتساب للطوارئ</span>
          </a>

          <p className="text-xs font-bold text-[var(--text-secondary)]" dir="ltr">
            {formatDisplayPhone(supportPhone)}
          </p>
        </div>
      </div>
    </div>
  );
}
