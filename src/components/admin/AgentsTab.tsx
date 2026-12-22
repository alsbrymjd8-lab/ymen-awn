import { useMemo, useState } from 'react';
import {
  Copy,
  KeyRound,
  Loader2,
  MessageCircle,
  Power,
  UserPlus,
  X,
} from 'lucide-react';
import { dataAdapter } from '../../services/dataService';
import type { Profile, WorkerRecord } from '../../types';
import { canonicalYemeniPhone, isValidCanonicalYemeniPhone } from '../../utils/authIdentity';
import { buildWhatsAppUrl } from '../../utils/phone';

interface AgentsTabProps {
  profiles: Profile[];
  workers: WorkerRecord[];
  onRefresh: () => Promise<void>;
}

export function AgentsTab({ profiles, workers, onRefresh }: AgentsTabProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [tempCreds, setTempCreds] = useState<{
    name: string;
    identifier: string;
    phone: string;
    password: string;
  } | null>(null);

  const agents = useMemo(
    () => profiles.filter((p) => p.role === 'agent'),
    [profiles]
  );

  const agentStats = useMemo(() => {
    const map = new Map<string, { total: number; pending: number; approved: number }>();
    for (const w of workers) {
      if (!w.registered_by_agent_id) continue;
      const cur = map.get(w.registered_by_agent_id) ?? { total: 0, pending: 0, approved: 0 };
      cur.total += 1;
      if (w.status === 'pending_review') cur.pending += 1;
      if (w.status === 'approved') cur.approved += 1;
      map.set(w.registered_by_agent_id, cur);
    }
    return map;
  }, [workers]);

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast('');
    if (fullName.trim().length < 2) {
      setToast('يرجى إدخال اسم المندوب.');
      return;
    }
    if (!isValidCanonicalYemeniPhone(phone)) {
      setToast('يرجى إدخال رقم هاتف يمني صحيح للمندوب.');
      return;
    }

    setBusy(true);
    try {
      const normalizedPhone = canonicalYemeniPhone(phone);
      const res = await dataAdapter.adminManageUser({
        action: 'create_account',
        role: 'agent',
        full_name: fullName.trim(),
        phone: normalizedPhone,
        email: email.trim() || undefined,
      });

      if (!res.ok || !res.temp_password) {
        setToast(res.message ?? 'تعذّر إنشاء حساب المندوب.');
        return;
      }

      setTempCreds({
        name: fullName.trim(),
        identifier: res.email ?? normalizedPhone,
        phone: normalizedPhone,
        password: res.temp_password,
      });
      setFullName('');
      setPhone('');
      setEmail('');
      await onRefresh();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'حدث خطأ أثناء إضافة المندوب.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (agent: Profile) => {
    setBusy(true);
    setToast('');
    try {
      const res = await dataAdapter.adminManageUser({
        action: 'toggle_active',
        user_id: agent.id,
        is_active: !agent.is_active,
      });
      setToast(res.message ?? 'تم تحديث حالة المندوب.');
      await onRefresh();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'تعذّر تحديث الحالة.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (agent: Profile) => {
    setBusy(true);
    setToast('');
    try {
      const res = await dataAdapter.adminManageUser({
        action: 'reset_random_password',
        user_id: agent.id,
      });
      if (!res.ok || !res.temp_password) {
        setToast(res.message ?? 'تعذّر إعادة تعيين كلمة السر.');
        return;
      }
      setTempCreds({
        name: agent.full_name,
        identifier: agent.phone,
        phone: agent.phone,
        password: res.temp_password,
      });
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'حدث خطأ أثناء إعادة التعيين.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          {toast}
        </div>
      )}

      {/* نموذج إضافة مندوب */}
      <form
        onSubmit={handleCreateAgent}
        className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5"
      >
        <div className="flex items-center gap-2">
          <UserPlus className="h-4.5 w-4.5 text-[var(--brand-accent)]" />
          <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
            إضافة مندوب ميداني جديد
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="الاسم الكامل للمندوب"
            className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs outline-none"
            required
          />
          <input
            type="tel"
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="رقم الهاتف (77...)"
            className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold outline-none"
            required
          />
          <input
            type="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="بريد إلكتروني (اختياري)"
            className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4 text-white" />}
          <span>إنشاء حساب مندوب</span>
        </button>
      </form>

      {/* قائمة المناديب */}
      {agents.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
          لا يوجد مناديب مضافون بعد.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {agents.map((agent) => {
            const stats = agentStats.get(agent.id) ?? { total: 0, pending: 0, approved: 0 };
            return (
              <article
                key={agent.id}
                className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-[var(--text-primary)]">
                      {agent.full_name}
                    </h3>
                    <p dir="ltr" className="mt-0.5 text-right font-bold text-[var(--text-secondary)]">
                      {agent.phone}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                      agent.is_active
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {agent.is_active ? 'مفعّل' : 'معطّل'}
                  </span>
                </div>

                {/* إحصائية العمال فقط (بدون عمولات داخلية) */}
                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[var(--surface-bg)] p-2.5 text-center">
                  <div>
                    <span className="block text-[10px] text-[var(--text-secondary)]">الإجمالي</span>
                    <strong className="text-sm font-black text-[var(--text-primary)]">
                      {stats.total}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[var(--text-secondary)]">قيد المراجعة</span>
                    <strong className="text-sm font-black text-amber-600 dark:text-amber-400">
                      {stats.pending}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[var(--text-secondary)]">معتمد</span>
                    <strong className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                      {stats.approved}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleActive(agent)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-1.5 font-bold"
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{agent.is_active ? 'تعطيل' : 'تفعيل'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResetPassword(agent)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] px-3 py-1.5 font-bold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>إعادة تعيين كلمة سر عشوائية</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* نافذة عرض كلمة السر المؤقتة لمرة واحدة */}
      {tempCreds && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setTempCreds(null)}
        >
          <div
            className="w-full max-w-sm space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[var(--text-primary)]">
                بيانات دخول المندوب ({tempCreds.name})
              </h3>
              <button type="button" onClick={() => setTempCreds(null)} className="rounded-lg p-1">
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              معرّف الدخول:{' '}
              <strong dir="ltr" className="text-[var(--text-primary)]">
                {tempCreds.identifier}
              </strong>
            </p>
            <div
              dir="ltr"
              className="rounded-2xl border border-[var(--brand-accent)]/50 bg-[var(--brand-accent-soft)] px-4 py-3 text-center font-mono text-base font-black text-[var(--text-primary)]"
            >
              {tempCreds.password}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(tempCreds.password);
                  setToast('تم نسخ كلمة السر المؤقتة.');
                }}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2.5 text-xs font-black"
              >
                <Copy className="h-4 w-4" />
                <span>نسخ</span>
              </button>
              <a
                href={buildWhatsAppUrl(
                  tempCreds.phone,
                  `مرحباً ${tempCreds.name}، إليك بيانات دخول بوابة المناديب في منصة عون:\nالمعرّف: ${tempCreds.identifier}\nكلمة السر المؤقتة: ${tempCreds.password}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-2xl bg-emerald-600 px-3 py-2.5 text-xs font-black text-white"
              >
                <MessageCircle className="h-4 w-4" />
                <span>واتساب</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
