import { Link } from 'react-router-dom';
import { Lock, MessageCircle } from 'lucide-react';
import { dataService } from '../services/dataService';
import { buildWhatsAppUrl } from '../utils/phone';

const CURRENT_YEAR = new Date().getFullYear();

export function Footer() {
  const settings = dataService.getSettings();
  const supportUrl = buildWhatsAppUrl(
    settings.adminWhatsapp,
    'السلام عليكم إدارة يمن عون، لدي استفسار بخصوص خدمات المنصة.'
  );

  return (
    <footer className="mt-auto border-t border-slate-200 bg-[#0F172A] text-slate-300">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-white">
              <img
                src="/logo.png"
                alt="يمن عون"
                className="h-9 w-9 rounded-xl border border-amber-400/30 bg-[#10182B] object-cover"
              />
              <span className="text-lg font-extrabold">يمن عون</span>
            </div>
            <p className="mt-1.5 max-w-md text-xs leading-6 text-slate-400">
              منصة وساطة مُدارة تربطك بأمهر المعلمين والعمال الموثوقين في أعمال الصيانة والبناء والخدمات اليدوية.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            <Link to="/order" className="rounded-lg px-2.5 py-1.5 transition hover:bg-slate-800 hover:text-white">
              طلب خدمة
            </Link>
            <Link to="/register-worker" className="rounded-lg px-2.5 py-1.5 transition hover:bg-slate-800 hover:text-white">
              تسجيل عامل
            </Link>
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 px-3 py-1.5 text-emerald-300 transition hover:bg-emerald-600/30"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>تواصل واتساب</span>
            </a>
            <Link
              to="/admin"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-slate-300 transition hover:border-amber-400/50 hover:text-white"
            >
              <Lock className="h-3.5 w-3.5 text-[#F59E0B]" />
              <span>لوحة الإدارة</span>
            </Link>
          </div>
        </div>

        <div className="mt-6 border-t border-slate-800 pt-4 text-center text-[11px] text-slate-500">
          جميع الحقوق محفوظة لمنصة يمن عون © {CURRENT_YEAR} — مصمم لخدمة المحافظات اليمنية
        </div>
      </div>
    </footer>
  );
}
