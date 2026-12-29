import { useCallback, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  UserCheck,
  X,
} from 'lucide-react';
import { AgentPwaShortcutModal } from '../components/AgentPwaShortcutModal';
import { Logo } from '../components/Logo';
import { TiltCard } from '../components/TiltCard';
import { useAppFeedback } from '../context/app-feedback-context';
import { useAgentShell } from '../context/agent-shell-context';
import { isDemoMode } from '../lib/supabase';
import { dataAdapter } from '../services/dataService';

const ADMIN_WA_NUMBER = '967774347612';
const INACTIVE_MSG = 'هذا الحساب موقوف حالياً، يرجى التواصل مع إدارة عون.';

function buildAgentForgotPasswordUrl(rawValue: string): string {
  const cleaned = rawValue.trim();
  const message = `مرحباً إدارة عون، نسيت كلمة السر الخاصة بحسابي كمندوب. رقم الهاتف/اسم المستخدم: ${cleaned} — يرجى إعادة تعيين كلمة سر جديدة.`;
  return `https://wa.me/${ADMIN_WA_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function AgentLoginPage() {
  const navigate = useNavigate();
  const { authChecked, hasAgentSession, refreshSession } = useAgentShell();

  const { showAlert } = useAppFeedback();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsgRaw] = useState('');
  const setErrorMsg = useCallback(
    (msg: string) => {
      setErrorMsgRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );
  const [submitting, setSubmitting] = useState(false);

  // نافذة «نسيت كلمة السر» إذا ترك المندوب حقل المعرّف فارغاً
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotValue, setForgotValue] = useState('');
  const [forgotError, setForgotErrorRaw] = useState('');
  const setForgotError = useCallback(
    (msg: string) => {
      setForgotErrorRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );

  // نافذة خطوات اختصار الشاشة الرئيسية (PWA)
  const [pwaHelpOpen, setPwaHelpOpen] = useState(false);

  if (!authChecked) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="h-64 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
      </div>
    );
  }

  if (hasAgentSession) {
    return <Navigate to="/agent" replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedId = identifier.trim();
    if (!trimmedId) {
      setErrorMsg('يرجى إدخال رقم الهاتف أو اسم المستخدم.');
      return;
    }
    if (!password) {
      setErrorMsg('يرجى إدخال كلمة السر.');
      return;
    }

    setSubmitting(true);
    try {
      const nextSession = await dataAdapter.signInWithIdentifier(
        trimmedId,
        password,
        'agent'
      );

      if (!nextSession.profile.is_active) {
        await dataAdapter.signOut();
        setErrorMsg(INACTIVE_MSG);
        return;
      }

      if (
        nextSession.profile.role !== 'agent' &&
        nextSession.profile.role !== 'admin'
      ) {
        await dataAdapter.signOut();
        setErrorMsg('هذا الحساب غير مصرح له بدخول بوابة المناديب.');
        return;
      }

      await refreshSession();
      navigate('/agent?tab=stats', { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'بيانات الدخول غير صحيحة أو الحساب غير مفعّل.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDevDemoLogin = async () => {
    if (!isDemoMode || !import.meta.env.DEV || !dataAdapter.signInDemoRole) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      await dataAdapter.signInDemoRole('agent');
      await refreshSession();
      navigate('/agent?tab=stats', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر الدخول التجريبي.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotClick = () => {
    setForgotError('');
    const current = identifier.trim();
    if (current) {
      window.open(buildAgentForgotPasswordUrl(current), '_blank', 'noopener,noreferrer');
      return;
    }
    setForgotValue('');
    setForgotOpen(true);
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    const value = forgotValue.trim();
    if (!value) {
      setForgotError('يرجى إدخال رقم الهاتف أو اسم المستخدم أولاً.');
      return;
    }
    window.open(buildAgentForgotPasswordUrl(value), '_blank', 'noopener,noreferrer');
    setForgotOpen(false);
  };

  return (
    <div className="perspective-stage mx-auto flex w-full min-w-0 max-w-md flex-col justify-center overflow-x-clip px-3.5 pb-16 pt-8 sm:px-6">
      <TiltCard className="min-w-0 rounded-3xl" maxTilt={2.5}>
        <div className="card-3d rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 sm:p-7">
          <div className="flex flex-col items-center text-center">
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-primary)]/30 bg-[var(--brand-primary-soft)] px-3 py-1 text-[11px] font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>بوابة المناديب الميدانيين — عون</span>
            </span>

            <Logo size="lg" />

            <h1 className="mt-3 text-xl font-black text-[var(--text-primary)]">
              تسجيل دخول المندوب
            </h1>
            <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
              أدخل رقم الهاتف أو اسم المستخدم مع كلمة السر المعتمدة من إدارة عون
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold leading-5 text-[var(--brand-emergency)]"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="agent-login-identifier"
                className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
              >
                رقم الهاتف أو اسم المستخدم
              </label>
              <div className="relative">
                <UserCheck className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  id="agent-login-identifier"
                  type="text"
                  dir="ltr"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="77XXXXXXX أو ahmed_sanaa"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-3 pl-4 pr-10 text-left text-sm font-bold text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-accent)]"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="agent-login-password"
                className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
              >
                كلمة السر
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  id="agent-login-password"
                  type="password"
                  dir="ltr"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-3 pl-4 pr-10 text-left text-sm font-bold text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-accent)]"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-black text-white shadow-sm transition hover:bg-[var(--brand-primary-hover)] active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
              ) : (
                <span>دخول البوابة</span>
              )}
            </button>
          </form>

          {/* معاينة محلية للتطوير فقط — تُزال تماماً من حزمة الإنتاج */}
          {isDemoMode && import.meta.env.DEV && (
            <div className="mt-4 space-y-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-center">
              <p className="text-[11px] font-bold leading-5 text-[var(--text-primary)]">
                معاينة محلية للتطوير فقط (لا تظهر في الإنتاج):
                <br />
                اسم المستخدم: <strong dir="ltr">ahmed_sanaa</strong> • الهاتف:{' '}
                <strong dir="ltr">771234567</strong> • كلمة السر:{' '}
                <strong dir="ltr">demo1234</strong>
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDevDemoLogin()}
                className="w-full rounded-xl bg-[var(--brand-secondary)] px-3 py-2 text-xs font-black text-white transition hover:bg-[var(--brand-secondary-hover)]"
              >
                دخول سريع: مندوب تجريبي (Dev)
              </button>
            </div>
          )}

          {/* زر نسيت كلمة السر + خطوات التثبيت */}
          <div className="mt-4 space-y-2.5 border-t border-[var(--border-soft)] pt-4">
            <button
              type="button"
              onClick={handleForgotClick}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-400"
            >
              <KeyRound className="h-4 w-4" />
              <span>نسيت كلمة السر؟</span>
            </button>

            <p className="text-center text-[11px] font-bold leading-5 text-[var(--text-secondary)]">
              حسابات المناديب وإعادة تعيين كلمات السر تتم عن طريق إدارة عون فقط.
            </p>

            <button
              type="button"
              onClick={() => setPwaHelpOpen(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-4 py-2 text-[11px] font-bold text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/40"
            >
              <Smartphone className="h-3.5 w-3.5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              <span>إضافة رابط البوابة إلى الشاشة الرئيسية للجوال</span>
            </button>
          </div>
        </div>
      </TiltCard>

      {/* نافذة إدخال الهاتف أو اسم المستخدم لطلب إعادة تعيين كلمة السر عبر واتساب */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setForgotOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-black text-[var(--text-primary)]">
                طلب إعادة تعيين كلمة السر
              </h2>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                aria-label="إغلاق"
                className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-5 text-[var(--text-secondary)]">
              أدخل رقم هاتفك أو اسم المستخدم الخاص بك لتجهيز رسالة واتساب لإدارة عون:
            </p>
            <form onSubmit={handleForgotSubmit} className="mt-4 space-y-3">
              <input
                type="text"
                dir="ltr"
                value={forgotValue}
                onChange={(e) => setForgotValue(e.target.value)}
                placeholder="77XXXXXXX أو ahmed_sanaa"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-3 text-left text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
                required
              />
              {forgotError && (
                <p className="text-xs font-bold text-[var(--brand-emergency)]">
                  {forgotError}
                </p>
              )}
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-black text-white transition hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                <span>فتح واتساب الإدارة</span>
              </button>
            </form>
          </div>
        </div>
      )}

      <AgentPwaShortcutModal
        open={pwaHelpOpen}
        onClose={() => setPwaHelpOpen(false)}
      />
    </div>
  );
}
