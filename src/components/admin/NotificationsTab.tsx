import { useCallback, useMemo, useState } from 'react';
import { Bell, CheckCircle2, Loader2, Send } from 'lucide-react';
import { dataAdapter } from '../../services/dataService';
import { useAppFeedback } from '../../context/app-feedback-context';
import type { District, OrderRecord, Trade, WorkerRecord } from '../../types';

interface NotificationsTabProps {
  workers: WorkerRecord[];
  orders: OrderRecord[];
  trades: Trade[];
  districts: District[];
}

export function NotificationsTab({
  workers,
  orders,
  trades,
  districts,
}: NotificationsTabProps) {
  const [targetMode, setTargetMode] = useState<'single' | 'group'>('single');
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [groupTradeId, setGroupTradeId] = useState('');
  const [groupDistrictId, setGroupDistrictId] = useState('');

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const { showAlert, showToast } = useAppFeedback();
  const [statusMsg, setStatusMsgRaw] = useState('');
  const [errorMsg, setErrorMsgRaw] = useState('');
  const setStatusMsg = useCallback(
    (msg: string) => {
      setStatusMsgRaw(msg);
      if (msg) showToast(msg);
    },
    [showToast]
  );
  const setErrorMsg = useCallback(
    (msg: string) => {
      setErrorMsgRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );

  const approvedWorkers = useMemo(
    () => workers.filter((w) => w.status === 'approved'),
    [workers]
  );

  const targetWorkers = useMemo(() => {
    if (targetMode === 'single') {
      const found = workers.find((w) => w.id === selectedWorkerId);
      return found ? [found] : [];
    }
    return approvedWorkers.filter((w) => {
      if (groupTradeId && !w.trade_ids.includes(groupTradeId)) return false;
      if (groupDistrictId && w.district_id !== groupDistrictId) return false;
      return true;
    });
  }, [targetMode, workers, approvedWorkers, selectedWorkerId, groupTradeId, groupDistrictId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');

    if (targetWorkers.length === 0) {
      setErrorMsg('لا يوجد مقدّمو خدمة مطابقون لاختيار الإرسال.');
      return;
    }
    if (!title.trim() || !body.trim()) {
      setErrorMsg('يرجى إدخال عنوان ونص الإشعار.');
      return;
    }

    setBusy(true);
    try {
      const workerIds = targetWorkers.map((w) => w.id);
      const orderId = targetMode === 'single' && selectedOrderId ? selectedOrderId : null;
      await dataAdapter.createNotificationsBulk({
        worker_ids: workerIds,
        order_id: orderId,
        title: title.trim(),
        body: body.trim(),
      });
      const pushRes = await dataAdapter.sendWorkersPushBatch({
        worker_ids: workerIds,
        order_id: orderId,
        title: title.trim(),
        body: body.trim(),
      });
      const pushNote = pushRes.message ?? '';

      setStatusMsg(
        `تم إرسال الإشعار إلى ${targetWorkers.length} مقدّم خدمة داخل التطبيق.${
          pushNote ? ` (${pushNote})` : ''
        }`
      );
      setTitle('');
      setBody('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر إرسال الإشعار.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <form
        onSubmit={handleSend}
        className="space-y-4 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)] sm:p-6"
      >
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-[var(--brand-accent)]" />
          <h2 className="text-base font-black text-[var(--text-primary)]">
            مركز إرسال الإشعارات لمقدّمي الخدمة
          </h2>
        </div>

        {errorMsg && (
          <div className="rounded-2xl border border-[var(--brand-emergency)]/30 bg-[var(--brand-emergency-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--brand-emergency)]">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTargetMode('single')}
            className={`rounded-2xl px-4 py-2.5 text-xs font-black transition ${
              targetMode === 'single'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'border border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
            }`}
          >
            مقدّم خدمة محدد
          </button>
          <button
            type="button"
            onClick={() => setTargetMode('group')}
            className={`rounded-2xl px-4 py-2.5 text-xs font-black transition ${
              targetMode === 'group'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'border border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
            }`}
          >
            مجموعة مقدّمي خدمة ({approvedWorkers.length})
          </button>
        </div>

        {targetMode === 'single' ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                اختر مقدّم الخدمة
              </label>
              <select
                value={selectedWorkerId}
                onChange={(e) => setSelectedWorkerId(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2.5 text-xs font-bold outline-none"
                required
              >
                <option value="">— اختر مقدّم خدمة —</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.full_name} ({w.phone})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                ربط بطلب (اختياري)
              </label>
              <select
                value={selectedOrderId}
                onChange={(e) => setSelectedOrderId(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2.5 text-xs font-bold outline-none"
              >
                <option value="">بدون ربط (إشعار عام)</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_code} — {o.customer_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                تصفية حسب المهنة (اختياري)
              </label>
              <select
                value={groupTradeId}
                onChange={(e) => setGroupTradeId(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2.5 text-xs outline-none"
              >
                <option value="">كل المهن</option>
                {trades.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
                تصفية حسب المديرية (اختياري)
              </label>
              <select
                value={groupDistrictId}
                onChange={(e) => setGroupDistrictId(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3 py-2.5 text-xs outline-none"
              >
                <option value="">كل المديريات</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        <p className="text-[11px] font-bold text-[var(--text-secondary)]">
          سيصل الإشعار إلى:{' '}
          <strong className="text-[var(--text-primary)]">{targetWorkers.length} مقدّم خدمة</strong>
        </p>

        <div>
          <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
            عنوان الإشعار
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثال: فرصة عمل متاحة اليوم في مديرية السبعين"
            className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-sm outline-none focus:border-[var(--brand-accent)]"
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
            نص الإشعار
          </label>
          <textarea
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="اكتب الرسالة التي ستظهر داخل حساب مقدّم الخدمة..."
            className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-sm outline-none focus:border-[var(--brand-accent)]"
            required
          />
        </div>

        <button
          type="submit"
          disabled={busy || targetWorkers.length === 0}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span>إرسال الإشعار الآن</span>
        </button>
      </form>
    </div>
  );
}
