import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  Phone,
  UserPlus,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useWorkerShell } from '../context/worker-shell-context';
import { isDemoMode } from '../lib/supabase';
import { dataAdapter } from '../services/dataService';
import { canonicalYemeniPhone, isValidCanonicalYemeniPhone } from '../utils/authIdentity';
import { setSelectedRole } from '../utils/rolePreference';

const SUPPORT_WA_NUMBER = '967774347612';

function buildForgotPasswordUrl(rawPhone: string): string {
  const cleaned = canonicalYemeniPhone(rawPhone);
  const msg = `مرحباً فريق عون، نسيت كلمة السر الخاصة بحسابي. رقم الحساب/الهاتف: ${cleaned} — يرجى إعادة تعيين كلمة سر مؤقتة جديدة.`;
  return `https://wa.me/${SUPPORT_WA_NUMBER}?text=${encodeURIComponent(msg)}`;
}

export function WorkerLoginPage() {
  const navigate = useNavigate();
  const { switchToCustomerUI } = useWorkerShell();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // نافذة نسيان كلمة السر عند ترك خانة الجوال فارغة
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotError, setForgotError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isValidCanonicalYemeniPhone(phone)) {
      setErrorMsg('يرجى إدخال رقم هاتف يمني صحيح.');
      return;
    }
    if (!password.trim()) {
      setErrorMsg('يرجى إدخال كلمة السر.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await dataAdapter.signInWithIdentifier(phone, password, 'worker');
      if (session.profile.role !== 'worker' && session.profile.role !== 'admin') {
        await dataAdapter.signOut();
        setErrorMsg('هذا الحساب غير مخصص لبوابة مقدّمي الخدمة.');
        return;
      }
      setSelectedRole('worker');
      navigate('/worker', { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'بيانات الدخول غير صحيحة أو الحساب غير مفعّل.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoWorkerLogin = async () => {
    if (!isDemoMode || !dataAdapter.signInDemoRole || submitting) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      await dataAdapter.signInDemoRole('worker');
      setSelectedRole('worker');
      navigate('/worker', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر الدخول التجريبي.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotClick = () => {
    setForgotError('');
    if (phone.trim() && isValidCanonicalYemeniPhone(phone)) {
      window.open(buildForgotPasswordUrl(phone), '_blank', 'noopener,noreferrer');
      return;
    }
    setForgotPhone(phone);
    setForgotModalOpen(true);
  };

  const handleForgotModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    if (!isValidCanonicalYemeniPhone(forgotPhone)) {
      setForgotError('يرجى إدخال رقم جوالك المسجّل بشكل صحيح.');
      return;
    }
    window.open(buildForgotPasswordUrl(forgotPhone), '_blank', 'noopener,noreferrer');
    setForgotModalOpen(false);
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-md flex-col justify-center overflow-x-clip px-3.5 pb-28 pt-8 sm:px-6 md:pb-12">
      <div className="min-w-0 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)] sm:p-7">
        <div className="flex justify-center">
          <Logo size="lg" />
        </div>

        <h1 className="mt-4 text-center text-xl font-black text-[var(--text-primary)]">
          دخول حسابي المهني
        </h1>
        <p className="mt-1 text-center text-xs text-[var(--text-secondary)]">
          أدخل رقم الهاتف وكلمة السر لمتابعة طلباتك ومستحقاتك
        </p>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--brand-emergency)]"
          >
            {errorMsg}
          </div>
        )}

        {isDemoMode ? (
          <div className="mt-5 space-y-3">
            <div className="rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] px-3.5 py-2.5 text-center text-[11px] font-bold leading-5 text-[var(--text-primary)]">
              وضع المعاينة المحلي: استخدم الزر أدناه للدخول بحساب مقدّم خدمة تجريبي.
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDemoWorkerLogin()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-black text-white shadow-xs transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
              ) : (
                <span>دخول معاينة: مقدّم خدمة تجريبي</span>
              )}
            </button>
          </div>
        ) : (
          <form onSubmit={handleLogin} className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="worker-login-phone"
                className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
              >
                رقم الهاتف
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  id="worker-login-phone"
                  type="tel"
                  dir="ltr"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="77XXXXXXX"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-3 pl-4 pr-10 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="worker-login-password"
                className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
              >
                كلمة السر
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  id="worker-login-password"
                  type="password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-3 pl-4 pr-10 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
              ) : (
                <span>تسجيل الدخول</span>
              )}
            </button>
          </form>
        )}

        {/* زر نسيت كلمة السر عبر واتساب */}
        <div className="mt-4 space-y-2.5 border-t border-[var(--border-soft)] pt-4">
          <button
            type="button"
            onClick={handleForgotClick}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-400"
          >
            <KeyRound className="h-4 w-4" />
            <span>نسيت كلمة السر؟ (استعادة عبر واتساب عون)</span>
          </button>

          <Link
            to="/register-worker"
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--brand-accent)]/50"
          >
            <UserPlus className="h-4 w-4 text-[var(--brand-accent)]" />
            <span>جديد؟ انضم كمقدّم خدمة</span>
          </Link>

          <button
            type="button"
            onClick={switchToCustomerUI}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-transparent px-4 py-2.5 text-xs font-bold text-[var(--text-secondary)] transition hover:border-[var(--brand-primary)]/40 hover:text-[var(--text-primary)]"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>التبديل إلى واجهة العميل — طلب خدمة</span>
          </button>
        </div>
      </div>

      {/* نافذة صغيرة لإدخال رقم الجوال المسجل قبل فتح واتساب */}
      {forgotModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setForgotModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-black text-[var(--text-primary)]">
                استعادة كلمة السر
              </h2>
              <button
                type="button"
                onClick={() => setForgotModalOpen(false)}
                aria-label="إغلاق"
                className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-5 text-[var(--text-secondary)]">
              أدخل رقم جوالك المسجّل لدى عون لتجهيز رسالة واتساب لإدارة المنصة:
            </p>
            <form onSubmit={handleForgotModalSubmit} className="mt-4 space-y-3">
              <input
                type="tel"
                dir="ltr"
                inputMode="tel"
                value={forgotPhone}
                onChange={(e) => setForgotPhone(e.target.value)}
                placeholder="77XXXXXXX"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                required
              />
              {forgotError && (
                <p className="text-xs font-bold text-[var(--brand-emergency)]">{forgotError}</p>
              )}
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-black text-white transition hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                <span>فتح واتساب عون</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
