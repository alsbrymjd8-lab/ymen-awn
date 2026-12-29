import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldBan,
  Trash2,
  UserX,
} from 'lucide-react';
import { useAppFeedback } from '../../context/app-feedback-context';
import { dataAdapter } from '../../services/dataService';
import type {
  AccountDeletionRequestRecord,
  AccountDeletionStatus,
  BlockedPhoneRecord,
  ChatViolationRecord,
} from '../../types';
import { isValidYemeniPhone } from '../../utils/phone';

const DELETION_STATUS_META: Record<AccountDeletionStatus, { label: string; cls: string }> = {
  pending: {
    label: 'قيد الانتظار',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  processing: {
    label: 'جاري المعالجة',
    cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  completed: {
    label: 'مكتمل',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  rejected: {
    label: 'مرفوض',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
};

interface SafetyTabProps {
  refreshTrigger?: number;
  onSafetyChanged?: () => void;
}

export function SafetyTab({ refreshTrigger = 0, onSafetyChanged }: SafetyTabProps = {}) {
  const [subTab, setSubTab] = useState<'deletion' | 'blocked' | 'violations'>('deletion');
  const [blockedPhones, setBlockedPhones] = useState<BlockedPhoneRecord[]>([]);
  const [deletionRequests, setDeletionRequests] = useState<AccountDeletionRequestRecord[]>([]);
  const [violations, setViolations] = useState<ChatViolationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const { showAlert, showToast } = useAppFeedback();
  const setToast = useCallback(
    (next: { type: 'ok' | 'err'; text: string } | null) => {
      if (!next?.text) return;
      if (next.type === 'err') showAlert(next.text);
      else showToast(next.text);
    },
    [showAlert, showToast]
  );

  // Add blocked phone form
  const [newPhone, setNewPhone] = useState('');
  const [newReason, setNewReason] = useState('');

  // Draft notes & statuses for deletion requests
  const [reqStatusDraft, setReqStatusDraft] = useState<Record<string, AccountDeletionStatus>>({});
  const [reqNotesDraft, setReqNotesDraft] = useState<Record<string, string>>({});

  const loadAll = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = Boolean(opts?.silent);
      if (!silent) setLoading(true);
      try {
        const [bp, dr, cv] = await Promise.all([
          dataAdapter.adminListBlockedPhones(),
          dataAdapter.adminListAccountDeletionRequests(),
          dataAdapter.adminListChatViolations(),
        ]);
        setBlockedPhones(bp);
        setDeletionRequests(dr);
        setViolations(cv);
      } catch (err) {
        if (!silent) {
          setToast({
            type: 'err',
            text: err instanceof Error ? err.message : 'تعذّر تحميل سجلات السلامة والطلبات.',
          });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [setToast]
  );

  useEffect(() => {
    if (refreshTrigger <= 0) return;
    let active = true;
    Promise.all([
      dataAdapter.adminListBlockedPhones(),
      dataAdapter.adminListAccountDeletionRequests(),
      dataAdapter.adminListChatViolations(),
    ])
      .then(([bp, dr, cv]) => {
        if (!active) return;
        setBlockedPhones(bp);
        setDeletionRequests(dr);
        setViolations(cv);
      })
      .catch(() => {
        // ignore silent background refresh error
      });
    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  useEffect(() => {
    let active = true;
    Promise.all([
      dataAdapter.adminListBlockedPhones(),
      dataAdapter.adminListAccountDeletionRequests(),
      dataAdapter.adminListChatViolations(),
    ])
      .then(([bp, dr, cv]) => {
        if (!active) return;
        setBlockedPhones(bp);
        setDeletionRequests(dr);
        setViolations(cv);
      })
      .catch((err) => {
        if (!active) return;
        setToast({
          type: 'err',
          text: err instanceof Error ? err.message : 'تعذّر تحميل سجلات السلامة والطلبات.',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setToast]);

  const handleAddBlockedPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = newPhone.trim();
    const r = newReason.trim();
    if (!isValidYemeniPhone(p)) {
      setToast({ type: 'err', text: 'يرجى إدخال رقم هاتف يمني صحيح.' });
      return;
    }
    if (!r) {
      setToast({ type: 'err', text: 'يرجى كتابة سبب الحظر.' });
      return;
    }
    setBusyKey('add-block');
    try {
      await dataAdapter.adminBlockPhone({ phone: p, reason: r });
      setNewPhone('');
      setNewReason('');
      setToast({ type: 'ok', text: `تم حظر الرقم ${p} وإضافته للقائمة السوداء.` });
      await loadAll();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر حظر الرقم.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnblockPhone = async (phone: string) => {
    setBusyKey(`unblock-${phone}`);
    try {
      await dataAdapter.adminUnblockPhone(phone);
      setToast({ type: 'ok', text: `تم فك الحظر عن الرقم ${phone}.` });
      await loadAll();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر فك الحظر.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveDeletionRequest = async (req: AccountDeletionRequestRecord) => {
    const nextStatus = reqStatusDraft[req.id] ?? req.status;
    const nextNotes =
      reqNotesDraft[req.id] !== undefined ? reqNotesDraft[req.id] : req.admin_notes ?? '';
    setBusyKey(`del-${req.id}`);
    try {
      await dataAdapter.adminUpdateAccountDeletionRequest(req.id, {
        status: nextStatus,
        admin_notes: nextNotes.trim() || null,
      });
      setToast({ type: 'ok', text: `تم تحديث طلب حذف الحساب (${req.full_name}).` });
      void loadAll({ silent: true });
      onSafetyChanged?.();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر تحديث طلب الحذف.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleMarkViolationReviewed = async (violationId: string) => {
    setBusyKey(`viol-${violationId}`);
    try {
      await dataAdapter.adminMarkChatViolationReviewed(violationId);
      setToast({ type: 'ok', text: 'تم تحديد المخالفة كمراجَعة.' });
      void loadAll({ silent: true });
      onSafetyChanged?.();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر تحديث المخالفة.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const pendingDeletionsCount = deletionRequests.filter(
    (r) => r.status === 'pending' || r.status === 'processing'
  ).length;
  const activeBlockedCount = blockedPhones.filter((b) => b.is_active).length;
  const unreviewedViolationsCount = violations.filter((v) => !v.is_reviewed).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setSubTab('deletion')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-black transition ${
              subTab === 'deletion'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
            }`}
          >
            <UserX className="h-4 w-4 shrink-0" />
            <span className="truncate">طلبات الحذف ({pendingDeletionsCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('blocked')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-black transition ${
              subTab === 'blocked'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
            }`}
          >
            <ShieldBan className="h-4 w-4 shrink-0" />
            <span className="truncate">الأرقام المحظورة ({activeBlockedCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('violations')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-black transition ${
              subTab === 'violations'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
            }`}
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span className="truncate">المخالفات ({unreviewedViolationsCount})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2.5 text-xs font-black text-[var(--text-primary)]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {/* 1) طلبات حذف الحساب */}
      {subTab === 'deletion' && (
        <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)] sm:p-5">
          <div>
            <h3 className="text-sm font-black text-[var(--text-primary)]">
              طلبات حذف الحساب والبيانات ({deletionRequests.length})
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              راجع لقطة الطلبات المفتوحة والمستحقات قبل تنفيذ الحذف مع الاحتفاظ المحاسبي بالحد الأدنى الضروري فقط.
            </p>
          </div>

          {deletionRequests.length === 0 ? (
            <p className="rounded-2xl bg-[var(--surface-bg)] p-6 text-center font-bold text-[var(--text-secondary)]">
              لا توجد طلبات حذف حساب حالياً.
            </p>
          ) : (
            <div className="space-y-3">
              {deletionRequests.map((req) => {
                const st = reqStatusDraft[req.id] ?? req.status;
                const notes =
                  reqNotesDraft[req.id] !== undefined
                    ? reqNotesDraft[req.id]
                    : req.admin_notes ?? '';
                const meta = DELETION_STATUS_META[req.status];

                return (
                  <div
                    key={req.id}
                    className="space-y-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-black text-[var(--text-primary)]">
                          {req.full_name}{' '}
                          <span dir="ltr" className="text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                            ({req.phone})
                          </span>
                        </p>
                        <p className="text-[10px] font-bold text-[var(--text-secondary)]">
                          {req.requester_type === 'worker' ? 'مقدّم خدمة' : 'زائر ويب'} •{' '}
                          {new Date(req.requested_at).toLocaleString('ar-YE')}
                        </p>
                      </div>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${meta.cls}`}>
                        {meta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[10px] font-black">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                          req.has_open_orders_snapshot
                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {req.has_open_orders_snapshot ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        <span>
                          {req.has_open_orders_snapshot ? 'لديه طلبات مفتوحة' : 'لا توجد طلبات مفتوحة'}
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                          req.has_unpaid_balance_snapshot
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {req.has_unpaid_balance_snapshot ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        <span>
                          {req.has_unpaid_balance_snapshot ? 'مستحقات معلّقة' : 'لا توجد مستحقات معلّقة'}
                        </span>
                      </span>
                    </div>

                    {req.reason && (
                      <p className="rounded-xl bg-[var(--surface-card)] px-3 py-2 text-[11px] font-semibold text-[var(--text-primary)]">
                        السبب: {req.reason}
                      </p>
                    )}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <select
                        value={st}
                        onChange={(e) =>
                          setReqStatusDraft((prev) => ({
                            ...prev,
                            [req.id]: e.target.value as AccountDeletionStatus,
                          }))
                        }
                        className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 font-bold outline-none sm:col-span-3"
                      >
                        <option value="pending">قيد الانتظار</option>
                        <option value="processing">جاري المعالجة</option>
                        <option value="completed">مكتمل</option>
                        <option value="rejected">مرفوض</option>
                      </select>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) =>
                          setReqNotesDraft((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="ملاحظات الإدارة على طلب الحذف..."
                        className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 outline-none sm:col-span-6"
                      />
                      <button
                        type="button"
                        disabled={busyKey === `del-${req.id}`}
                        onClick={() => void handleSaveDeletionRequest(req)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3 py-2 font-black text-white disabled:opacity-50 sm:col-span-3"
                      >
                        {busyKey === `del-${req.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        <span>حفظ الحالة</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2) الأرقام المحظورة (blocked_phones) */}
      {subTab === 'blocked' && (
        <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)] sm:p-5">
          <div>
            <h3 className="text-sm font-black text-[var(--text-primary)]">
              الأرقام المحظورة — القائمة السوداء ({blockedPhones.length})
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              يُمنع أي رقم نشط في هذه القائمة من إنشاء طلبات جديدة عبر النظام تلقائياً.
            </p>
          </div>

          <form onSubmit={handleAddBlockedPhone} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              type="tel"
              dir="ltr"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="77XXXXXXX"
              className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 text-left font-bold outline-none sm:col-span-3"
            />
            <input
              type="text"
              value={newReason}
              onChange={(e) => setNewReason(e.target.value)}
              placeholder="سبب الحظر..."
              className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2 font-bold outline-none sm:col-span-6"
            />
            <button
              type="submit"
              disabled={busyKey === 'add-block'}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-600 px-3 py-2 font-black text-white hover:bg-rose-700 disabled:opacity-50 sm:col-span-3"
            >
              <Plus className="h-4 w-4" />
              <span>حظر الرقم</span>
            </button>
          </form>

          {blockedPhones.length === 0 ? (
            <p className="rounded-2xl bg-[var(--surface-bg)] p-6 text-center font-bold text-[var(--text-secondary)]">
              لا توجد أرقام محظورة حالياً.
            </p>
          ) : (
            <div className="space-y-2">
              {blockedPhones.map((item) => (
                <div
                  key={item.phone}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 ${
                    item.is_active
                      ? 'border-rose-500/35 bg-rose-500/6'
                      : 'border-[var(--border-soft)] bg-[var(--surface-bg)] opacity-70'
                  }`}
                >
                  <div>
                    <p dir="ltr" className="text-right font-black text-[var(--text-primary)]">
                      {item.phone}
                    </p>
                    <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                      {item.reason} • {item.is_active ? 'محظور نشط' : 'مفكوك الحظر'}
                    </p>
                  </div>
                  {item.is_active && (
                    <button
                      type="button"
                      disabled={busyKey === `unblock-${item.phone}`}
                      onClick={() => void handleUnblockPhone(item.phone)}
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-3 py-1.5 text-[11px] font-black text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>فك الحظر</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3) نظرة عامة على مخالفات الدردشة */}
      {subTab === 'violations' && (
        <section className="space-y-3 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 text-xs shadow-[var(--shadow-card)] sm:p-5">
          <div>
            <h3 className="text-sm font-black text-[var(--text-primary)]">
              سجل مخالفات فلتر الدردشة ({violations.length})
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              محاولات مشاركة أرقام الهواتف أو الروابط أو التحايل المرصودة آلياً داخل الطلبات اليومية.
            </p>
          </div>

          {violations.length === 0 ? (
            <p className="rounded-2xl bg-[var(--surface-bg)] p-6 text-center font-bold text-[var(--text-secondary)]">
              لا توجد مخالفات مسجّلة حتى الآن.
            </p>
          ) : (
            <div className="space-y-2.5">
              {violations.map((v) => (
                <div
                  key={v.id}
                  className="space-y-2 rounded-2xl border border-rose-500/30 bg-[var(--surface-bg)] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black text-[var(--text-primary)]">
                      {v.sender_role === 'worker' ? 'مقدّم الخدمة' : 'العميل'} • {v.violation_type}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                        v.is_reviewed
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {v.is_reviewed ? 'تمت المراجعة' : 'بانتظار إجراء'}
                    </span>
                  </div>
                  <p className="rounded-xl bg-[var(--surface-card)] px-3 py-1.5 font-bold text-[var(--text-primary)]">
                    {v.attempted_body}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    السبب: {v.matched_reason}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {v.sender_role === 'customer' && v.sender_phone && (
                      <button
                        type="button"
                        disabled={busyKey === `blk-${v.id}`}
                        onClick={async () => {
                          setBusyKey(`blk-${v.id}`);
                          try {
                            await dataAdapter.adminBlockPhone({
                              phone: v.sender_phone!,
                              reason: `مخالفة دردشة: ${v.violation_type}`,
                              source_violation_id: v.id,
                            });
                            await dataAdapter.adminMarkChatViolationReviewed(v.id);
                            setToast({ type: 'ok', text: `تم حظر رقم العميل ${v.sender_phone}.` });
                            await loadAll();
                          } finally {
                            setBusyKey(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-black text-white"
                      >
                        <Ban className="h-3 w-3" />
                        <span>حظر الرقم</span>
                      </button>
                    )}
                    {!v.is_reviewed && (
                      <button
                        type="button"
                        disabled={busyKey === `viol-${v.id}`}
                        onClick={() => void handleMarkViolationReviewed(v.id)}
                        className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-1.5 text-[11px] font-bold"
                      >
                        تحديد كمراجَع
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
