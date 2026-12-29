import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { dataAdapter } from '../services/dataService';
import { useAppFeedback } from '../context/app-feedback-context';
import type { OrderMessageRecord } from '../types';

export interface OrderChatPanelProps {
  role: 'customer' | 'worker';
  orderId?: string;
  orderCode?: string;
  trackingToken?: string;
  phone?: string;
  readOnly?: boolean;
  readOnlyMessage?: string;
  title?: string;
}

const POLL_INTERVAL_MS = 9000;

/**
 * دردشة نصية داخلية مفلترة ومحمية بالخادم (تُحمَّل كسولاً عبر React.lazy).
 * - تمرر كل محاولة إرسال إلى الخادم لتسجيل أي مخالفة في chat_violations قبل عرض التحذير.
 * - تتحدث تلقائياً كل 9 ثوانٍ فقط عندما تكون الصفحة مرئية.
 */
export function OrderChatPanel({
  role,
  orderId,
  orderCode,
  trackingToken,
  phone,
  readOnly = false,
  readOnlyMessage = 'المحادثة للعرض فقط في هذه المرحلة.',
  title = 'المحادثة المباشرة عبر منصة عون',
}: OrderChatPanelProps) {
  const [messages, setMessages] = useState<OrderMessageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const { showAlert } = useAppFeedback();
  const [warningMsg, setWarningMsgRaw] = useState('');
  const [errorMsg, setErrorMsgRaw] = useState('');
  const setWarningMsg = useCallback(
    (msg: string) => {
      setWarningMsgRaw(msg);
      if (msg) showAlert(msg, 'تنبيه مخالفة الدردشة');
    },
    [showAlert]
  );
  const setErrorMsg = useCallback(
    (msg: string) => {
      setErrorMsgRaw(msg);
      if (msg) showAlert(msg);
    },
    [showAlert]
  );
  const listRef = useRef<HTMLDivElement | null>(null);

  const fetchMessages = useCallback(async (): Promise<OrderMessageRecord[]> => {
    if (role === 'customer') {
      if (!orderCode || !trackingToken) return [];
      return dataAdapter.getOrderMessagesCustomer(orderCode, trackingToken, phone);
    }
    if (!orderId) return [];
    return dataAdapter.getOrderMessagesWorker(orderId);
  }, [role, orderCode, trackingToken, phone, orderId]);

  useEffect(() => {
    let active = true;
    fetchMessages()
      .then((list) => {
        if (active) setMessages(list);
      })
      .catch(() => {
        // ignore transient network glitches
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void fetchMessages()
        .then((list) => {
          if (active) setMessages(list);
        })
        .catch(() => {
          // ignore transient polling errors
        });
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [fetchMessages]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleManualRefresh = async () => {
    setLoading(true);
    try {
      const list = await fetchMessages();
      setMessages(list);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const body = draft.trim();
    if (!body) return;

    setSending(true);
    setWarningMsg('');
    setErrorMsg('');

    try {
      // نمرّر الرسالة مباشرة للخادم لتسجيل المخالفة في chat_violations إن وُجدت وعدم إيصالها للطرف الآخر
      const res =
        role === 'customer'
          ? await dataAdapter.sendOrderMessageCustomer(
              orderCode ?? '',
              trackingToken ?? '',
              body,
              phone
            )
          : await dataAdapter.sendOrderMessageWorker(orderId ?? '', body);

      if (res.blocked || !res.ok) {
        setWarningMsg(
          res.warning ||
            res.reason ||
            'تم منع هذه الرسالة لأنها تحتوي على بيانات تواصل خارج المنصة. تكرار المحاولة يعرّض حسابك للحظر.'
        );
        return;
      }

      setDraft('');
      if (res.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.message!.id) ? prev : [...prev, res.message!]
        );
      } else {
        const list = await fetchMessages();
        setMessages(list);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر إرسال الرسالة حالياً.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-black text-[var(--text-primary)]">
          <MessageSquare className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
          <span>{title}</span>
        </div>
        <button
          type="button"
          onClick={() => void handleManualRefresh()}
          aria-label="تحديث الرسائل"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <p className="flex items-start gap-1.5 rounded-xl border border-amber-500/25 bg-amber-500/8 px-2.5 py-2 text-[10px] font-bold leading-4 text-amber-800 dark:text-amber-200">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          يُمنع مشاركة أرقام الهواتف أو الروابط أو حسابات التواصل خارج «عون». جميع الرسائل تخضع لفلترة تلقائية.
        </span>
      </p>

      <div
        ref={listRef}
        className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-2.5"
      >
        {loading && messages.length === 0 ? (
          <p className="py-5 text-center text-[11px] font-bold text-[var(--text-secondary)]">
            جاري تحميل المحادثة...
          </p>
        ) : messages.length === 0 ? (
          <p className="py-5 text-center text-[11px] font-bold text-[var(--text-secondary)]">
            لا توجد رسائل بعد. يمكنك البدء بالتنسيق هنا بأمان.
          </p>
        ) : (
          messages.map((m) => {
            const isMine = m.sender_role === role;
            const isAdmin = m.sender_role === 'admin';
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-[11px] ${
                  isMine
                    ? 'mr-6 bg-[var(--brand-primary-soft)] text-[var(--text-primary)]'
                    : isAdmin
                      ? 'border border-indigo-500/30 bg-indigo-500/10 text-[var(--text-primary)]'
                      : 'ml-6 bg-[var(--surface-muted)] text-[var(--text-primary)]'
                }`}
              >
                <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px] font-black text-[var(--text-secondary)]">
                  <span>
                    {isMine
                      ? 'أنت'
                      : isAdmin
                        ? 'فريق عون'
                        : role === 'customer'
                          ? 'مقدّم الخدمة'
                          : 'العميل'}
                  </span>
                  <span>
                    {new Date(m.created_at).toLocaleTimeString('ar-YE', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words font-bold leading-5">
                  {m.body}
                </p>
              </div>
            );
          })
        )}
      </div>

      {warningMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/12 px-3 py-2 text-[11px] font-bold leading-5 text-rose-700 dark:text-rose-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{warningMsg}</span>
        </div>
      )}

      {errorMsg && (
        <p className="text-[11px] font-bold text-[var(--brand-emergency)]">{errorMsg}</p>
      )}

      {readOnly ? (
        <div className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2.5 text-[11px] font-bold text-[var(--text-secondary)]">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{readOnlyMessage}</span>
        </div>
      ) : (
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            maxLength={1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="اكتب رسالتك هنا (بدون أرقام أو روابط)..."
            className="flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
          >
            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>إرسال</span>
          </button>
        </form>
      )}
    </div>
  );
}

export default OrderChatPanel;
