import { useCallback, useMemo, useState } from 'react';
import {
  Copy,
  Edit3,
  KeyRound,
  Loader2,
  MessageCircle,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { DefaultAvatar } from '../DefaultAvatar';
import { isDemoMode } from '../../lib/supabase';
import { dataAdapter } from '../../services/dataService';
import { useAppFeedback } from '../../context/app-feedback-context';
import type { Profile, WorkerGender, WorkerRecord } from '../../types';
import { normalizeArabic } from '../../utils/arabicSearch';
import {
  canonicalYemeniPhone,
  isValidCanonicalYemeniPhone,
  isValidUsername,
  normalizeUsername,
} from '../../utils/authIdentity';
import { buildWhatsAppUrl } from '../../utils/phone';

interface AgentsTabProps {
  profiles: Profile[];
  workers: WorkerRecord[];
  onRefresh: () => Promise<void>;
}

interface AgentStatsCounts {
  total: number;
  today: number;
  thisMonth: number;
  pending: number;
  needsDocs: number;
  approved: number;
  rejected: number;
}

function generateStrongPassword(length = 12): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function buildLoginLink(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/agent/login`;
  }
  return '/agent/login';
}

export function AgentsTab({ profiles, workers, onRefresh }: AgentsTabProps) {
  // نموذج إنشاء مندوب جديد
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<WorkerGender>('male');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [initialPassword, setInitialPassword] = useState('');

  // بحث + رسائل
  const [searchQuery, setSearchQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const { showAlert, showToast } = useAppFeedback();
  const [toast, setToastRaw] = useState('');
  const [errorToast, setErrorToastRaw] = useState('');
  const setToast = useCallback(
    (msg: string) => {
      setToastRaw(msg);
      if (msg) showToast(msg);
    },
    [showToast]
  );
  const setErrorToast = useCallback(
    (msg: string) => {
      setErrorToastRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );

  // نافذة عرض بيانات الدخول لمرة واحدة بعد الإنشاء أو إعادة التعيين
  const [tempCreds, setTempCreds] = useState<{
    name: string;
    username?: string | null;
    phone?: string;
    password: string;
    isReset?: boolean;
  } | null>(null);

  // نافذة تعديل بيانات المندوب
  const [editTarget, setEditTarget] = useState<Profile | null>(null);
  const [editName, setEditName] = useState('');
  const [editGender, setEditGender] = useState<WorkerGender>('male');
  const [editUsername, setEditUsername] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editError, setEditErrorRaw] = useState('');
  const setEditError = useCallback(
    (msg: string) => {
      setEditErrorRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );

  // نافذة تغيير / إعادة تعيين كلمة السر (يدوية أو عشوائية مؤقتة)
  const [passTarget, setPassTarget] = useState<Profile | null>(null);
  const [manualNewPassword, setManualNewPassword] = useState('');
  const [passError, setPassErrorRaw] = useState('');
  const setPassError = useCallback(
    (msg: string) => {
      setPassErrorRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );

  const agents = useMemo(
    () => profiles.filter((p) => p.role === 'agent'),
    [profiles]
  );

  const filteredAgents = useMemo(() => {
    const q = normalizeArabic(searchQuery.trim());
    if (!q) return agents;
    return agents.filter((a) => {
      const hay = normalizeArabic(`${a.full_name} ${a.username ?? ''} ${a.phone ?? ''}`);
      return hay.includes(q);
    });
  }, [agents, searchQuery]);

  const [referenceTime] = useState(() => Date.now());

  // إحصاءات الأعداد والحالات فقط — لا توجد أي أرقام مالية أو تقييد مديريات
  const agentStats = useMemo(() => {
    const now = new Date(referenceTime);
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const map = new Map<string, AgentStatsCounts>();
    for (const w of workers) {
      if (!w.registered_by_agent_id) continue;
      const cur = map.get(w.registered_by_agent_id) ?? {
        total: 0,
        today: 0,
        thisMonth: 0,
        pending: 0,
        needsDocs: 0,
        approved: 0,
        rejected: 0,
      };
      cur.total += 1;
      const ms = new Date(w.created_at).getTime();
      if (ms >= startOfToday) cur.today += 1;
      if (ms >= startOfMonth) cur.thisMonth += 1;
      if (w.status === 'pending_review') cur.pending += 1;
      else if (w.status === 'needs_docs') cur.needsDocs += 1;
      else if (w.status === 'approved') cur.approved += 1;
      else if (w.status === 'rejected') cur.rejected += 1;
      map.set(w.registered_by_agent_id, cur);
    }
    return map;
  }, [workers, referenceTime]);

  const showSuccess = (msg: string) => {
    setErrorToast('');
    setToast(msg);
  };

  const showError = (msg: string) => {
    setToast('');
    setErrorToast(msg);
  };

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast('');
    setErrorToast('');

    const cleanName = fullName.trim();
    const cleanUser = username.trim() ? normalizeUsername(username) : '';
    const cleanPhone = phone.trim() ? canonicalYemeniPhone(phone) : '';

    if (cleanName.length < 2) {
      showError('يرجى إدخال الاسم الكامل للمندوب.');
      return;
    }
    if (!cleanUser && !cleanPhone) {
      showError('يجب إدخال رقم الهاتف أو اسم المستخدم على الأقل للمندوب.');
      return;
    }
    if (cleanUser && !isValidUsername(cleanUser)) {
      showError(
        'اسم المستخدم يجب أن يكون 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو (_ . -) بدون مسافات.'
      );
      return;
    }
    if (cleanPhone && !isValidCanonicalYemeniPhone(cleanPhone)) {
      showError('يرجى إدخال رقم هاتف يمني صحيح أو تركه فارغاً عند إدخال اسم مستخدم.');
      return;
    }
    if (initialPassword && initialPassword.length < 6) {
      showError('كلمة السر الأولية يجب أن تكون 6 خانات على الأقل (أو اتركها لتوليد كلمة سر عشوائية).');
      return;
    }

    setBusy(true);
    try {
      const res = await dataAdapter.adminManageUser({
        action: 'create_account',
        role: 'agent',
        full_name: cleanName,
        gender,
        username: cleanUser || undefined,
        phone: cleanPhone || undefined,
        password: initialPassword || undefined,
      });

      if (!res.ok || !res.temp_password) {
        showError(res.message ?? 'تعذّر إنشاء حساب المندوب.');
        return;
      }

      setTempCreds({
        name: cleanName,
        username: res.username ?? (cleanUser || null),
        phone: res.phone ?? cleanPhone,
        password: res.temp_password,
        isReset: false,
      });
      setFullName('');
      setGender('male');
      setUsername('');
      setPhone('');
      setInitialPassword('');
      showSuccess('تم إنشاء حساب المندوب بنجاح.');
      await onRefresh();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'حدث خطأ أثناء إضافة المندوب.');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (agent: Profile) => {
    setEditTarget(agent);
    setEditName(agent.full_name);
    setEditGender(agent.gender === 'female' ? 'female' : 'male');
    setEditUsername(agent.username ?? '');
    setEditPhone(agent.phone ?? '');
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError('');

    const cleanName = editName.trim();
    const cleanUser = editUsername.trim() ? normalizeUsername(editUsername) : '';
    const cleanPhone = editPhone.trim() ? canonicalYemeniPhone(editPhone) : '';

    if (cleanName.length < 2) {
      setEditError('يرجى إدخال الاسم الكامل للمندوب.');
      return;
    }
    if (!cleanUser && !cleanPhone) {
      setEditError('يجب توفر رقم الهاتف أو اسم المستخدم على الأقل.');
      return;
    }
    if (cleanUser && !isValidUsername(cleanUser)) {
      setEditError(
        'اسم المستخدم يجب أن يكون 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو (_ . -) بدون مسافات.'
      );
      return;
    }
    if (cleanPhone && !isValidCanonicalYemeniPhone(cleanPhone)) {
      setEditError('يرجى إدخال رقم هاتف يمني صحيح.');
      return;
    }

    setBusy(true);
    try {
      const res = await dataAdapter.adminManageUser({
        action: 'update_agent',
        user_id: editTarget.id,
        full_name: cleanName,
        gender: editGender,
        username: cleanUser || null,
        phone: cleanPhone || null,
      });
      if (!res.ok) {
        setEditError(res.message ?? 'تعذّر تحديث بيانات المندوب.');
        return;
      }
      setEditTarget(null);
      showSuccess(res.message ?? 'تم تحديث بيانات المندوب بنجاح.');
      await onRefresh();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'تعذّر تحديث بيانات المندوب.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (agent: Profile) => {
    setBusy(true);
    setToast('');
    setErrorToast('');
    try {
      const res = await dataAdapter.adminManageUser({
        action: 'toggle_active',
        user_id: agent.id,
        is_active: !agent.is_active,
      });
      if (!res.ok) {
        showError(res.message ?? 'تعذّر تحديث حالة المندوب.');
        return;
      }
      showSuccess(res.message ?? 'تم تحديث حالة المندوب.');
      await onRefresh();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذّر تحديث الحالة.');
    } finally {
      setBusy(false);
    }
  };

  const openPasswordModal = (agent: Profile) => {
    setPassTarget(agent);
    setManualNewPassword('');
    setPassError('');
  };

  const handleGenerateRandomPassword = async () => {
    if (!passTarget) return;
    setPassError('');
    setBusy(true);
    try {
      const res = await dataAdapter.adminManageUser({
        action: 'reset_random_password',
        user_id: passTarget.id,
      });
      if (!res.ok || !res.temp_password) {
        setPassError(res.message ?? 'تعذّر إعادة تعيين كلمة السر.');
        return;
      }
      const target = passTarget;
      setPassTarget(null);
      setTempCreds({
        name: target.full_name,
        username: target.username ?? null,
        phone: target.phone,
        password: res.temp_password,
        isReset: true,
      });
      showSuccess('تم توليد كلمة سر عشوائية مؤقتة جديدة.');
    } catch (err) {
      setPassError(err instanceof Error ? err.message : 'حدث خطأ أثناء إعادة التعيين.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetManualPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passTarget) return;
    setPassError('');
    if (manualNewPassword.length < 6 || !manualNewPassword.trim()) {
      setPassError('كلمة السر الجديدة يجب أن تكون 6 خانات على الأقل.');
      return;
    }
    setBusy(true);
    try {
      const res = await dataAdapter.adminManageUser({
        action: 'set_password',
        user_id: passTarget.id,
        new_password: manualNewPassword,
      });
      if (!res.ok) {
        setPassError(res.message ?? 'تعذّر تعيين كلمة السر الجديدة.');
        return;
      }
      const target = passTarget;
      const savedPass = manualNewPassword;
      setPassTarget(null);
      setManualNewPassword('');
      setTempCreds({
        name: target.full_name,
        username: target.username ?? null,
        phone: target.phone,
        password: savedPass,
        isReset: true,
      });
      showSuccess('تم تعيين كلمة السر الجديدة للمندوب بنجاح.');
    } catch (err) {
      setPassError(err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ كلمة السر.');
    } finally {
      setBusy(false);
    }
  };

  const buildShareCredentialsText = (creds: NonNullable<typeof tempCreds>) => {
    const loginUrl = buildLoginLink();
    const lines = [
      `مرحباً ${creds.name}، إليك بيانات دخول بوابة المناديب في منصة عون:`,
      `رابط البوابة المباشر: ${loginUrl}`,
    ];
    if (creds.username) lines.push(`اسم المستخدم: ${creds.username}`);
    if (creds.phone) lines.push(`رقم الهاتف: ${creds.phone}`);
    lines.push(
      `${creds.isReset ? 'كلمة السر الجديدة' : 'كلمة السر'}: ${creds.password}`
    );
    lines.push('يرجى الاحتفاظ بها — إدارة كلمات السر تتم عن طريق إدارة عون فقط.');
    return lines.join('\n');
  };

  return (
    <div className="space-y-4">
      {isDemoMode && (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs font-bold leading-5 text-[var(--text-primary)]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
          <span>
            وضع المعاينة المحلي: إضافة وتعديل وإيقاف وإعادة تعيين كلمات سر المناديب تُختبر محلياً، وفي الإنتاج تُنفّذ بالكامل عبر الـ Edge Function المحمية (<strong dir="ltr">admin-manage-users</strong>) دون أي مفتاح <strong dir="ltr">service_role</strong> في المتصفح.
          </span>
        </div>
      )}

      {toast && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          {toast}
        </div>
      )}
      {errorToast && (
        <div
          role="alert"
          className="rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-4 py-2.5 text-xs font-bold text-[var(--brand-emergency)]"
        >
          {errorToast}
        </div>
      )}

      {/* نموذج إضافة مندوب جديد (إدارة فقط — بدون حقول مديريات أو أرقام مالية) */}
      <form
        onSubmit={handleCreateAgent}
        className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4.5 w-4.5 text-[var(--brand-accent)]" />
            <h2 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
              إضافة مندوب ميداني جديد
            </h2>
          </div>
          <span className="text-[11px] font-bold text-[var(--text-secondary)]">
            يتحرك المندوب في جميع المناطق والمديريات بحرية
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="الاسم الكامل للمندوب (إجباري)"
            className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
            required
          />

          <select
            aria-label="جنس المندوب"
            value={gender}
            onChange={(e) => setGender(e.target.value as WorkerGender)}
            className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs font-bold outline-none"
          >
            <option value="male">ذكر</option>
            <option value="female">أنثى</option>
          </select>

          <input
            type="text"
            dir="ltr"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="اسم المستخدم (مثل: ahmed_sanaa)"
            className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
          />

          <input
            type="tel"
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="رقم الهاتف / واتساب (77...)"
            className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
          />

          <div className="flex gap-1.5 sm:col-span-2 lg:col-span-2">
            <input
              type="text"
              dir="ltr"
              value={initialPassword}
              onChange={(e) => setInitialPassword(e.target.value)}
              placeholder="كلمة سر أولية (6 خانات+ أو اتركها لتوليد عشوائية)"
              className="flex-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
            />
            <button
              type="button"
              onClick={() => setInitialPassword(generateStrongPassword())}
              className="inline-flex shrink-0 items-center gap-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2 text-[11px] font-black text-[var(--text-primary)] hover:border-[var(--brand-primary)]/45"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>توليد عشوائي</span>
            </button>
          </div>
        </div>

        <p className="text-[11px] font-medium text-[var(--text-secondary)]">
          يكفي إدخال اسم المستخدم أو رقم الهاتف (ويفضّل إدخال كليهما لتسهيل الدخول وإرسال البيانات عبر واتساب).
        </p>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4 text-white" />}
          <span>إنشاء حساب مندوب</span>
        </button>
      </form>

      {/* شريط بحث المناديب */}
      <div className="relative">
        <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ابحث عن مندوب بالاسم أو اسم المستخدم أو رقم الهاتف..."
          className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] py-2.5 pl-4 pr-10 text-xs font-bold outline-none focus:border-[var(--brand-accent)]"
        />
      </div>

      {/* قائمة المناديب */}
      {filteredAgents.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
          لا يوجد مناديب مطابقون للبحث الحالي.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredAgents.map((agent) => {
            const stats: AgentStatsCounts = agentStats.get(agent.id) ?? {
              total: 0,
              today: 0,
              thisMonth: 0,
              pending: 0,
              needsDocs: 0,
              approved: 0,
              rejected: 0,
            };
            const agentGender = agent.gender === 'female' ? 'female' : 'male';

            return (
              <article
                key={agent.id}
                className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <DefaultAvatar gender={agentGender} size="md" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-black text-[var(--text-primary)]">
                          {agent.full_name}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                            agentGender === 'female'
                              ? 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300'
                              : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {agentGender === 'female' ? 'أنثى' : 'ذكر'}
                        </span>
                      </div>
                      {agent.username && (
                        <p className="mt-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                          المستخدم: <span dir="ltr" className="text-[var(--text-primary)]">{agent.username}</span>
                        </p>
                      )}
                      {agent.phone && (
                        <p dir="ltr" className="mt-0.5 text-right text-[11px] font-bold text-[var(--text-secondary)]">
                          {agent.phone}
                        </p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                      agent.is_active
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {agent.is_active ? 'مفعّل' : 'موقوف'}
                  </span>
                </div>

                {/* إحصاءات المسجّلين فقط (للمحاسبة خارج التطبيق — بدون أي حقول مالية) */}
                <div className="space-y-2 rounded-2xl bg-[var(--surface-bg)] p-3">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <span className="block text-[10px] text-[var(--text-secondary)]">الإجمالي</span>
                      <strong className="text-sm font-black text-[var(--text-primary)]">
                        {stats.total}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[10px] text-[var(--text-secondary)]">اليوم</span>
                      <strong className="text-sm font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                        {stats.today}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[10px] text-[var(--text-secondary)]">هذا الشهر</span>
                      <strong className="text-sm font-black text-[var(--text-primary)]">
                        {stats.thisMonth}
                      </strong>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 border-t border-[var(--border-soft)] pt-2 text-center text-[10px]">
                    <div>
                      <span className="block text-[var(--text-secondary)]">قيد المراجعة</span>
                      <strong className="font-black text-amber-600 dark:text-amber-400">
                        {stats.pending}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[var(--text-secondary)]">ناقص وثائق</span>
                      <strong className="font-black text-orange-600 dark:text-orange-400">
                        {stats.needsDocs}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[var(--text-secondary)]">معتمد</span>
                      <strong className="font-black text-emerald-600 dark:text-emerald-400">
                        {stats.approved}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[var(--text-secondary)]">مرفوض</span>
                      <strong className="font-black text-rose-600 dark:text-rose-400">
                        {stats.rejected}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* أزرار تحكم الإدارة فقط */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEditModal(agent)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-1.5 font-bold hover:border-[var(--brand-primary)]/45"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>تعديل البيانات</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleActive(agent)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-1.5 font-bold"
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{agent.is_active ? 'إيقاف الحساب' : 'تفعيل الحساب'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openPasswordModal(agent)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] px-3 py-1.5 font-bold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>تغيير / إعادة تعيين كلمة السر</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* نافذة تعديل بيانات المندوب */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => !busy && setEditTarget(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[var(--text-primary)]">
                تعديل بيانات المندوب
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="mb-1 block font-bold text-[var(--text-secondary)]">الاسم الكامل</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 font-bold outline-none focus:border-[var(--brand-accent)]"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-[var(--text-secondary)]">الجنس</label>
                <select
                  value={editGender}
                  onChange={(e) => setEditGender(e.target.value as WorkerGender)}
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 font-bold outline-none"
                >
                  <option value="male">ذكر</option>
                  <option value="female">أنثى</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-bold text-[var(--text-secondary)]">
                  اسم المستخدم (اختياري إن وُجد هاتف)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  placeholder="ahmed_sanaa"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left font-bold outline-none focus:border-[var(--brand-accent)]"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-[var(--text-secondary)]">
                  رقم الهاتف / واتساب (اختياري إن وُجد اسم مستخدم)
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="77XXXXXXX"
                  className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left font-bold outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
            </div>

            {editError && (
              <p className="rounded-xl bg-[var(--brand-emergency-soft)] px-3 py-2 text-xs font-bold text-[var(--brand-emergency)]">
                {editError}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>حفظ ومزامنة الدخول</span>}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditTarget(null)}
                className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-bold"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* نافذة تغيير / إعادة تعيين كلمة السر (توليد عشوائي أو إدخال يدوي — لا تعرض القديمة أبداً) */}
      {passTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => !busy && setPassTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-float)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[var(--text-primary)]">
                إدارة كلمة سر ({passTarget.full_name})
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => setPassTarget(null)}
                className="rounded-lg p-1"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <p className="text-xs leading-5 text-[var(--text-secondary)]">
              لا تُعرض كلمة السر القديمة أبداً. يمكنك توليد كلمة سر عشوائية مؤقتة أو كتابة كلمة سر جديدة مباشرة (6 خانات على الأقل).
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGenerateRandomPassword()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-4 py-3 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span>توليد كلمة سر عشوائية مؤقتة</span>
            </button>

            <form
              onSubmit={handleSetManualPassword}
              className="space-y-2.5 border-t border-[var(--border-soft)] pt-3.5"
            >
              <label className="block text-xs font-bold text-[var(--text-secondary)]">
                أو اكتب كلمة سر جديدة يدوياً:
              </label>
              <input
                type="text"
                dir="ltr"
                value={manualNewPassword}
                onChange={(e) => setManualNewPassword(e.target.value)}
                placeholder="6 خانات أو أكثر"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-sm font-bold outline-none focus:border-[var(--brand-accent)]"
                required
              />
              {passError && (
                <p className="text-xs font-bold text-[var(--brand-emergency)]">{passError}</p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-2xl bg-[var(--brand-secondary)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-secondary-hover)] disabled:opacity-60"
              >
                حفظ كلمة السر الجديدة
              </button>
            </form>
          </div>
        </div>
      )}

      {/* نافذة عرض بيانات الدخول لمرة واحدة بعد الإنشاء أو إعادة التعيين */}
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
            <div className="space-y-1 text-xs text-[var(--text-secondary)]">
              <p>
                الرابط:{' '}
                <strong dir="ltr" className="text-[var(--text-primary)]">
                  /agent/login
                </strong>
              </p>
              {tempCreds.username && (
                <p>
                  اسم المستخدم:{' '}
                  <strong dir="ltr" className="text-[var(--text-primary)]">
                    {tempCreds.username}
                  </strong>
                </p>
              )}
              {tempCreds.phone && (
                <p>
                  الهاتف:{' '}
                  <strong dir="ltr" className="text-[var(--text-primary)]">
                    {tempCreds.phone}
                  </strong>
                </p>
              )}
            </div>
            <div
              dir="ltr"
              className="rounded-2xl border border-[var(--brand-accent)]/50 bg-[var(--brand-accent-soft)] px-4 py-3 text-center font-mono text-base font-black text-[var(--text-primary)]"
            >
              {tempCreds.password}
            </div>
            <p className="text-[11px] font-bold text-[var(--text-secondary)]">
              تُعرض كلمة السر لمرة واحدة فقط ولا تُخزّن كنص مكشوف. انسخها أو أرسلها الآن.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(buildShareCredentialsText(tempCreds));
                  showSuccess('تم نسخ بيانات الدخول كاملة.');
                }}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2.5 text-xs font-black"
              >
                <Copy className="h-4 w-4" />
                <span>نسخ البيانات</span>
              </button>
              {tempCreds.phone ? (
                <a
                  href={buildWhatsAppUrl(tempCreds.phone, buildShareCredentialsText(tempCreds))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-2xl bg-emerald-600 px-3 py-2.5 text-xs font-black text-white"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>واتساب</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
