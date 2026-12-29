import { useCallback, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/Logo';
import { TiltCard } from '../components/TiltCard';
import { useAppFeedback } from '../context/app-feedback-context';
import { useAdminShell } from '../context/admin-shell-context';
import { isDemoMode } from '../lib/supabase';
import { dataAdapter } from '../services/dataService';
import { hasAdminAccess } from '../utils/adminPermissions';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { authChecked, hasAdminSession, refreshSession } = useAdminShell();

  const { showAlert } = useAppFeedback();
  const [identifierInput, setIdentifierInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginErrorRaw] = useState('');
  const setLoginError = useCallback(
    (msg: string) => {
      setLoginErrorRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!authChecked) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="h-64 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
      </div>
    );
  }

  if (hasAdminSession) {
    return <Navigate to="/admin?tab=dashboard" replace />;
  }

  const handleSupabaseLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsSubmitting(true);
    try {
      const nextSession = await dataAdapter.signInWithIdentifier(
        identifierInput,
        passwordInput,
        'admin'
      );
      if (!hasAdminAccess(nextSession.profile)) {
        await dataAdapter.signOut();
        setLoginError('هذا الحساب لا يملك صلاحية الدخول إلى لوحة الإدارة.');
        return;
      }
      setPasswordInput('');
      await refreshSession();
      navigate('/admin?tab=dashboard', { replace: true });
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'تعذّر تسجيل الدخول، تحقق من البيانات وحاول مرة أخرى.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoAdminLogin = async () => {
    if (!isDemoMode || !dataAdapter.signInDemoRole) return;
    setLoginError('');
    setIsSubmitting(true);
    try {
      const nextSession = await dataAdapter.signInDemoRole('admin');
      if (!hasAdminAccess(nextSession.profile)) {
        await dataAdapter.signOut();
        setLoginError('هذا الحساب لا يملك صلاحية الدخول إلى لوحة الإدارة.');
        return;
      }
      await refreshSession();
      navigate('/admin?tab=dashboard', { replace: true });
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'تعذّر الدخول التجريبي.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="perspective-stage mx-auto flex w-full min-w-0 max-w-md flex-col justify-center overflow-x-clip px-3.5 pb-16 pt-10 sm:px-6">
      <TiltCard className="min-w-0 rounded-3xl" maxTilt={2.5}>
        <div className="card-3d rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-6 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-primary)]/30 bg-[var(--brand-primary-soft)] px-3 py-1 text-[11px] font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>لوحة إدارة عون — وصول مخصّص للفريق</span>
            </span>

            <Logo size="lg" />

            <h1 className="mt-3 text-xl font-black text-[var(--text-primary)]">
              تسجيل دخول الإدارة
            </h1>
            <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
              {isDemoMode
                ? 'وضع المعاينة المحلي مفعّل على هذا الجهاز'
                : 'أدخل بيانات حساب الإدارة المعتمد للمتابعة'}
            </p>
          </div>

          {loginError && (
            <div
              role="alert"
              className="mt-4 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--brand-emergency)]"
            >
              {loginError}
            </div>
          )}

          {isDemoMode ? (
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)] px-3.5 py-2.5 text-center text-[11px] font-bold leading-5 text-[var(--text-primary)]">
                دخول مخصص لبيئة المعاينة المحلية قبل ربط الخادم.
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleDemoAdminLogin()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-black text-white shadow-sm transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                ) : (
                  <span>دخول معاينة: مدير تجريبي</span>
                )}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSupabaseLogin} className="mt-5 space-y-3.5">
              <div>
                <label
                  htmlFor="admin-identifier"
                  className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
                >
                  البريد الإلكتروني للمدير
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                  <input
                    id="admin-identifier"
                    type="email"
                    dir="ltr"
                    autoComplete="username"
                    value={identifierInput}
                    onChange={(e) => setIdentifierInput(e.target.value)}
                    placeholder="admin@example.com"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-3 pl-4 pr-10 text-left text-sm font-bold outline-none focus:border-[var(--brand-accent)]"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
                >
                  كلمة المرور
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                  <input
                    id="admin-password"
                    type="password"
                    dir="ltr"
                    autoComplete="current-password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] py-3 pl-4 pr-10 text-left text-sm font-bold outline-none focus:border-[var(--brand-accent)]"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3.5 text-sm font-black text-white shadow-sm transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                ) : (
                  <span>دخول لوحة الإدارة</span>
                )}
              </button>
            </form>
          )}
        </div>
      </TiltCard>
    </div>
  );
}
