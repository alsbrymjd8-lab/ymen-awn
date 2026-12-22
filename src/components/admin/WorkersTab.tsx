import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Copy,
  Eye,
  KeyRound,
  Loader2,
  MessageCircle,
  Save,
  X,
  XCircle,
} from 'lucide-react';
import { dataAdapter } from '../../services/dataService';
import type {
  District,
  Governorate,
  Trade,
  WorkerRecord,
  WorkerStatusV2,
} from '../../types';
import { buildWhatsAppUrl } from '../../utils/phone';

const STATUS_BADGE: Record<WorkerStatusV2, { label: string; cls: string }> = {
  pending_review: {
    label: 'قيد المراجعة',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  approved: {
    label: 'معتمد',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  rejected: {
    label: 'مرفوض',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  suspended: {
    label: 'موقوف',
    cls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  },
};

interface WorkersTabProps {
  workers: WorkerRecord[];
  trades: Trade[];
  governorates: Governorate[];
  districts: District[];
  onRefresh: () => Promise<void>;
  onPreviewImage: (src: string, title: string) => void;
}

export function WorkersTab({
  workers,
  trades,
  governorates,
  districts,
  onRefresh,
  onPreviewImage,
}: WorkersTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | WorkerStatusV2>('all');
  const [tradeFilter, setTradeFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'self' | 'agent'>('all');
  const [updatesOnly, setUpdatesOnly] = useState(false);

  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  // نافذة كلمة السر المؤقتة لمرة واحدة
  const [tempCreds, setTempCreds] = useState<{
    workerName: string;
    phone: string;
    password: string;
  } | null>(null);

  const tradeMap = useMemo(() => new Map(trades.map((t) => [t.id, t.name])), [trades]);
  const govMap = useMemo(() => new Map(governorates.map((g) => [g.id, g.name])), [governorates]);
  const distMap = useMemo(() => new Map(districts.map((d) => [d.id, d.name])), [districts]);

  const updatesCount = useMemo(
    () => workers.filter((w) => w.profile_update_needs_review).length,
    [workers]
  );

  const filteredWorkers = useMemo(() => {
    return workers.filter((w) => {
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (tradeFilter && !w.trade_ids.includes(tradeFilter)) return false;
      if (districtFilter && w.district_id !== districtFilter) return false;
      if (availabilityFilter === 'yes' && !w.is_available_today) return false;
      if (availabilityFilter === 'no' && w.is_available_today) return false;
      if (sourceFilter === 'self' && w.registered_by_agent_id) return false;
      if (sourceFilter === 'agent' && !w.registered_by_agent_id) return false;
      if (updatesOnly && !w.profile_update_needs_review) return false;
      return true;
    });
  }, [
    workers,
    statusFilter,
    tradeFilter,
    districtFilter,
    availabilityFilter,
    sourceFilter,
    updatesOnly,
  ]);

  const openSignedDoc = async (path: string | null, title: string) => {
    if (!path) return;
    const url = await dataAdapter.getSignedFileUrl('worker-docs', path, 600);
    if (url) onPreviewImage(url, title);
    else setToast('تعذّر جلب الرابط المؤقت للصورة.');
  };

  const updateWorker = async (
    workerId: string,
    patch: Parameters<typeof dataAdapter.adminUpdateWorker>[1],
    doneText: string
  ) => {
    setBusyId(workerId);
    setToast('');
    try {
      await dataAdapter.adminUpdateWorker(workerId, patch);
      setToast(doneText);
      await onRefresh();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'تعذّر تحديث مقدّم الخدمة.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetOrCreatePassword = async (worker: WorkerRecord) => {
    setBusyId(worker.id);
    setToast('');
    try {
      const result = worker.auth_user_id
        ? await dataAdapter.adminManageUser({
            action: 'reset_random_password',
            user_id: worker.auth_user_id,
          })
        : await dataAdapter.adminManageUser({
            action: 'create_account',
            role: 'worker',
            full_name: worker.full_name,
            phone: worker.phone,
            worker_id: worker.id,
          });

      if (!result.ok || !result.temp_password) {
        setToast(result.message ?? 'تعذّر توليد كلمة سر مؤقتة.');
        return;
      }

      setTempCreds({
        workerName: worker.full_name,
        phone: worker.phone,
        password: result.temp_password,
      });
      await onRefresh();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'حدث خطأ أثناء إعادة التعيين.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          {toast}
        </div>
      )}

      {/* الفلاتر */}
      <div className="space-y-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: 'الكل' },
              { key: 'pending_review', label: 'قيد المراجعة' },
              { key: 'approved', label: 'معتمد' },
              { key: 'rejected', label: 'مرفوض' },
              { key: 'suspended', label: 'موقوف' },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={`rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                statusFilter === f.key
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'border border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
              }`}
            >
              {f.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setUpdatesOnly((p) => !p)}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-black transition ${
              updatesOnly
                ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)] text-white'
                : 'border-[var(--brand-accent)]/45 bg-[var(--brand-accent-soft)] text-[var(--text-primary)]'
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5" />
            <span>تحديثات حسابات للمراجعة ({updatesCount})</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <select
            value={tradeFilter}
            onChange={(e) => setTradeFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 text-xs outline-none"
          >
            <option value="">كل المهن</option>
            {trades.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 text-xs outline-none"
          >
            <option value="">كل المديريات</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <select
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value as 'all' | 'yes' | 'no')}
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 text-xs outline-none"
          >
            <option value="all">التوفر: الكل</option>
            <option value="yes">متاح اليوم</option>
            <option value="no">مشغول</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | 'self' | 'agent')}
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-2.5 py-2 text-xs outline-none"
          >
            <option value="all">المصدر: الكل</option>
            <option value="self">تسجيل ذاتي</option>
            <option value="agent">عبر مندوب</option>
          </select>
        </div>
      </div>

      {/* قائمة مقدّمي الخدمة */}
      {filteredWorkers.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-8 text-center text-xs font-bold text-[var(--text-secondary)]">
          لا يوجد مقدّمو خدمة مطابقون للفلاتر الحالية.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredWorkers.map((worker) => {
            const badge = STATUS_BADGE[worker.status];
            const tradeLabels = [
              ...worker.trade_ids.map((id) => tradeMap.get(id)).filter(Boolean),
              ...worker.trades_custom,
            ];
            const area = [
              govMap.get(worker.governorate_id),
              worker.district_id ? distMap.get(worker.district_id) : worker.custom_area_text,
            ]
              .filter(Boolean)
              .join(' — ');
            const noteValue =
              notesDraft[worker.id] !== undefined
                ? notesDraft[worker.id]
                : worker.admin_notes ?? '';

            return (
              <article
                key={worker.id}
                className={`space-y-3 rounded-3xl border bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)] sm:p-5 ${
                  worker.profile_update_needs_review
                    ? 'border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)]/25'
                    : 'border-[var(--border-soft)]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-black text-[var(--text-primary)] sm:text-base">
                        {worker.full_name}
                      </h3>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          worker.is_available_today
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {worker.is_available_today ? 'متاح اليوم' : 'مشغول'}
                      </span>
                      {worker.profile_update_needs_review && (
                        <span className="rounded-full bg-[var(--brand-accent)] px-2.5 py-0.5 text-[10px] font-black text-white">
                          تحديث جديد للمراجعة
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-semibold text-[var(--text-secondary)]">
                      {tradeLabels.join('، ') || 'غير محدد'} • خبرة {worker.experience_years} سنوات
                    </p>
                  </div>
                  <span className="rounded-xl bg-[var(--surface-muted)] px-2.5 py-1 text-[10px] font-bold text-[var(--text-secondary)]">
                    {worker.registered_by_agent_name
                      ? `مندوب: ${worker.registered_by_agent_name}`
                      : 'تسجيل ذاتي'}
                  </span>
                </div>

                {/* بيانات سرّية للمدير فقط */}
                <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3 sm:grid-cols-2">
                  <p>
                    <strong className="text-[var(--text-primary)]">الهاتف:</strong>{' '}
                    <span dir="ltr" className="font-bold">{worker.phone}</span>
                  </p>
                  <p>
                    <strong className="text-[var(--text-primary)]">أرقام بديلة/قريب:</strong>{' '}
                    <span dir="ltr" className="font-bold">
                      {worker.alt_phones.length ? worker.alt_phones.join(' , ') : '—'}
                    </span>
                  </p>
                  <p>
                    <strong className="text-[var(--text-primary)]">المنطقة:</strong> {area}
                  </p>
                  <p>
                    <strong className="text-[var(--text-primary)]">البلاد:</strong>{' '}
                    {worker.home_origin || '—'}
                  </p>
                  <p className="sm:col-span-2">
                    <strong className="text-[var(--text-primary)]">العنوان الدقيق:</strong>{' '}
                    {worker.exact_address_landmarks || '—'}
                  </p>
                </div>

                {/* صور الهوية والأعمال (Signed URLs) */}
                <div className="flex flex-wrap gap-2">
                  {worker.id_front_path && (
                    <button
                      type="button"
                      onClick={() =>
                        void openSignedDoc(
                          worker.id_front_path,
                          worker.id_doc_type === 'passport'
                            ? `جواز سفر — ${worker.full_name}`
                            : `البطاقة الأمامية — ${worker.full_name}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-1.5 font-bold hover:border-[var(--brand-accent)]"
                    >
                      <Eye className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                      <span>
                        {worker.id_doc_type === 'passport' ? 'صورة الجواز' : 'البطاقة (أمام)'}
                      </span>
                    </button>
                  )}
                  {worker.id_back_path && (
                    <button
                      type="button"
                      onClick={() =>
                        void openSignedDoc(worker.id_back_path, `البطاقة الخلفية — ${worker.full_name}`)
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-1.5 font-bold hover:border-[var(--brand-accent)]"
                    >
                      <Eye className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                      <span>البطاقة (خلف)</span>
                    </button>
                  )}
                  {worker.work_photo_paths.map((p, idx) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => void openSignedDoc(p, `عمل ${idx + 1} — ${worker.full_name}`)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-1.5 font-bold"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>صورة عمل {idx + 1}</span>
                    </button>
                  ))}
                </div>

                {/* ملاحظات الإدارة */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteValue}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [worker.id]: e.target.value }))
                    }
                    placeholder="ملاحظات الإدارة الخاصة بمقدّم الخدمة..."
                    className="flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyId === worker.id}
                    onClick={() =>
                      void updateWorker(
                        worker.id,
                        { admin_notes: noteValue.trim() || null },
                        'تم حفظ ملاحظات الإدارة.'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2 font-bold"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>حفظ</span>
                  </button>
                </div>

                {/* أزرار الإجراءات */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyId === worker.id}
                    onClick={() =>
                      void updateWorker(worker.id, { status: 'approved' }, 'تم اعتماد مقدّم الخدمة.')
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 font-black text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>اعتماد</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === worker.id}
                    onClick={() =>
                      void updateWorker(worker.id, { status: 'rejected' }, 'تم رفض مقدّم الخدمة.')
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 font-black text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>رفض</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === worker.id}
                    onClick={() =>
                      void updateWorker(worker.id, { status: 'suspended' }, 'تم إيقاف مقدّم الخدمة.')
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2 font-bold"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>إيقاف</span>
                  </button>

                  {worker.profile_update_needs_review && (
                    <button
                      type="button"
                      disabled={busyId === worker.id}
                      onClick={() =>
                        void updateWorker(
                          worker.id,
                          { profile_update_needs_review: false },
                          'تم تأكيد مراجعة تحديثات مقدّم الخدمة وصوره.'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand-accent)] px-3 py-2 font-black text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>تمت مراجعة التحديثات والصور</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyId === worker.id}
                    onClick={() => void handleResetOrCreatePassword(worker)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] px-3 py-2 font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
                  >
                    {busyId === worker.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5" />
                    )}
                    <span>إعادة تعيين كلمة سر عشوائية مؤقتة</span>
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
                كلمة السر المؤقتة ({tempCreds.workerName})
              </h3>
              <button
                type="button"
                onClick={() => setTempCreds(null)}
                className="rounded-lg p-1 text-[var(--text-secondary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p className="text-xs leading-5 text-[var(--text-secondary)]">
              تُعرض هذه الكلمة العشوائية لمرة واحدة فقط ولا تُخزّن كنص مكشوف. سلّمها لمقدّم الخدمة الآن:
            </p>
            <div
              dir="ltr"
              className="rounded-2xl border border-[var(--brand-accent)]/50 bg-[var(--brand-accent-soft)] px-4 py-3 text-center font-mono text-base font-black tracking-wider text-[var(--text-primary)]"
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
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-muted)] px-3 py-2.5 text-xs font-black"
              >
                <Copy className="h-4 w-4" />
                <span>نسخ</span>
              </button>
              <a
                href={buildWhatsAppUrl(
                  tempCreds.phone,
                  `مرحباً ${tempCreds.workerName}، تم إعادة تعيين كلمة السر المؤقتة لحسابك في منصة عون.\nرقم الدخول: ${tempCreds.phone}\nكلمة السر المؤقتة: ${tempCreds.password}\nيرجى الاحتفاظ بها.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-3 py-2.5 text-xs font-black text-white"
              >
                <MessageCircle className="h-4 w-4" />
                <span>إرسال عبر واتساب</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
