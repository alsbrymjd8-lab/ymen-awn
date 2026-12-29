import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  Clock,
  Lock,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
} from 'lucide-react';
import { useAppFeedback } from '../context/app-feedback-context';
import { dataAdapter } from '../services/dataService';
import type { OrderMessageRecord } from '../types';
import { checkChatMessageContent } from '../utils/chatFilter';
import {
  buildOrderChatCacheKey,
  getCachedOrderMessages,
  setCachedOrderMessages,
} from '../utils/orderChatCache';

export interface OrderChatPanelProps {
  role: 'customer' | 'worker';
  orderId?: string;
  orderCode?: string;
  trackingToken?: string;
  phone?: string;
  readOnly?: boolean;
  readOnlyMessage?: string;
  title?: string;
  onMessagesRead?: () => void;
}

type ChatUiMessage = OrderMessageRecord & {
  _status?: 'sending' | 'failed';
};

const CHAT_POLL_INTERVAL_MS = 2800;
const NEAR_BOTTOM_THRESHOLD_PX = 120;
const POLITE_BLOCKED_TOAST =
  'تعذّر إرسال هذه الرسالة، يُرجى إبقاء التواصل داخل التطبيق.';

function mergeConfirmedWithPending(
  prev: ChatUiMessage[],
  confirmed: OrderMessageRecord[]
): ChatUiMessage[] {
  const confirmedIds = new Set(confirmed.map((m) => m.id));
  const pending = prev.filter(
    (m) => (m._status === 'sending' || m._status === 'failed') && !confirmedIds.has(m.id)
  );
  return [...confirmed, ...pending];
}

function extractConfirmed(list: ChatUiMessage[]): OrderMessageRecord[] {
  return list
    .filter((m) => !m._status)
    .map(({ id, order_id, sender_role, body, created_at }) => ({
      id,
      order_id,
      sender_role,
      body,
      created_at,
    }));
}

/**
 * دردشة نصية سريعة ومحمية بالخادم (تُحمَّل كسولاً عبر React.lazy).
 * - ذاكرة مؤقتة داخل الجلسة فقط (RAM Map) لعرض الرسائل فوراً عند الفتح.
 * - عرض تفاؤلي فوري عند الإرسال مع فحص صامت وتسجيل المخالفات في الخادم.
 * - تحديث ذكي كل 2.5–3 ثوانٍ فقط أثناء فتح الدردشة وظهور الصفحة.
 */
export function OrderChatPanel({
  role,
  orderId,
  orderCode,
  trackingToken,
  phone,
  readOnly = false,
  readOnlyMessage = 'المحادثة للعرض فقط في هذه المرحلة.',
  title = 'دردشة الطلب',
  onMessagesRead,
}: OrderChatPanelProps) {
  const cacheKey = buildOrderChatCacheKey(
    role,
    role === 'customer' ? (orderCode ?? '') : (orderId ?? '')
  );

  const [messages, setMessages] = useState<ChatUiMessage[]>(
    () => getCachedOrderMessages(cacheKey) ?? []
  );
  const [loading, setLoading] = useState<boolean>(
    () => !getCachedOrderMessages(cacheKey)
  );
  const [refreshing, setRefreshing] = useState(false);
  const [draft, setDraft] = useState('');
  const { showToast } = useAppFeedback();

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isFetchingRef = useRef(false);
  const pendingFetchRef = useRef(false);
  const mountedRef = useRef(true);
  const didInitialScrollRef = useRef(false);
  const scrollReasonRef = useRef<'send' | 'incoming' | null>(null);
  const lastConfirmedTailIdRef = useRef<string | null>(null);
  const onMessagesReadRef = useRef(onMessagesRead);
  const cacheKeyRef = useRef(cacheKey);

  useEffect(() => {
    onMessagesReadRef.current = onMessagesRead;
  }, [onMessagesRead]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (cacheKeyRef.current !== cacheKey) {
      cacheKeyRef.current = cacheKey;
      didInitialScrollRef.current = false;
      const cached = getCachedOrderMessages(cacheKey);
      setMessages(cached ?? []);
      setLoading(!cached);
      lastConfirmedTailIdRef.current = cached?.[cached.length - 1]?.id ?? null;
    }
  }, [cacheKey]);

  const fetchMessages = useCallback(async (): Promise<OrderMessageRecord[]> => {
    if (role === 'customer') {
      if (!orderCode || !trackingToken) return [];
      return dataAdapter.getOrderMessagesCustomer(orderCode, trackingToken, phone);
    }
    if (!orderId) return [];
    return dataAdapter.getOrderMessagesWorker(orderId);
  }, [role, orderCode, trackingToken, phone, orderId]);

  const syncMessages = useCallback(async () => {
    if (isFetchingRef.current) {
      pendingFetchRef.current = true;
      return;
    }
    isFetchingRef.current = true;

    try {
      while (true) {
        pendingFetchRef.current = false;
        const list = await fetchMessages();
        if (!mountedRef.current || cacheKeyRef.current !== cacheKey) return;

        setCachedOrderMessages(cacheKey, list);

        const prevTail = lastConfirmedTailIdRef.current;
        const nextTail = list[list.length - 1]?.id ?? null;
        if (nextTail && nextTail !== prevTail) {
          const el = listRef.current;
          const isNearBottom = el
            ? el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM_THRESHOLD_PX
            : true;
          if (didInitialScrollRef.current && isNearBottom) {
            scrollReasonRef.current = 'incoming';
          }
        }
        lastConfirmedTailIdRef.current = nextTail;

        setMessages((prev) => mergeConfirmedWithPending(prev, list));
        onMessagesReadRef.current?.();

        if (!pendingFetchRef.current || !mountedRef.current || cacheKeyRef.current !== cacheKey) {
          break;
        }
      }
    } catch {
      // ignore transient polling errors
    } finally {
      isFetchingRef.current = false;
      pendingFetchRef.current = false;
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [cacheKey, fetchMessages]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    void syncMessages();
  };

  useEffect(() => {
    let active = true;
    const initTimer = window.setTimeout(() => {
      if (active) {
        void syncMessages();
      }
    }, 0);

    const triggerSync = () => {
      if (active) {
        void syncMessages();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSync();
      }
    };

    const handleOnline = () => {
      triggerSync();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    let appStateHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          triggerSync();
        }
      }).then((handle) => {
        if (!active) {
          void handle.remove();
          return;
        }
        appStateHandle = handle;
      });
    }

    const timer = window.setInterval(() => {
      if (!active || document.hidden || navigator.onLine === false) return;
      triggerSync();
    }, CHAT_POLL_INTERVAL_MS);

    return () => {
      active = false;
      window.clearTimeout(initTimer);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      if (appStateHandle) {
        void appStateHandle.remove();
      }
    };
  }, [syncMessages]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;

    if (!didInitialScrollRef.current && messages.length > 0) {
      el.scrollTop = el.scrollHeight;
      didInitialScrollRef.current = true;
      scrollReasonRef.current = null;
      return;
    }

    if (scrollReasonRef.current === 'send') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      scrollReasonRef.current = null;
      return;
    }

    if (scrollReasonRef.current === 'incoming') {
      el.scrollTop = el.scrollHeight;
      scrollReasonRef.current = null;
    }
  }, [messages]);

  const sendMessageRpc = useCallback(
    (body: string) =>
      role === 'customer'
        ? dataAdapter.sendOrderMessageCustomer(
            orderCode ?? '',
            trackingToken ?? '',
            body,
            phone
          )
        : dataAdapter.sendOrderMessageWorker(orderId ?? '', body),
    [role, orderCode, trackingToken, phone, orderId]
  );

  const sendBody = useCallback(
    async (rawBody: string, retryTempId?: string) => {
      if (readOnly) return;
      const body = rawBody.trim();
      if (!body) return;

      const localFilter = checkChatMessageContent(body);
      if (localFilter.blocked) {
        if (retryTempId) {
          setMessages((prev) => prev.filter((m) => m.id !== retryTempId));
        } else {
          setDraft('');
          inputRef.current?.focus();
        }
        showToast(POLITE_BLOCKED_TOAST);
        // تمرير صامت للخادم لتسجيل المحاولة في chat_violations دون عرض أي رسالة تقنية أو إعادة محاولة
        void sendMessageRpc(body).catch(() => undefined);
        return;
      }

      const tempId =
        retryTempId ??
        `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      scrollReasonRef.current = 'send';
      if (retryTempId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === retryTempId ? { ...m, _status: 'sending' } : m))
        );
      } else {
        const optimistic: ChatUiMessage = {
          id: tempId,
          order_id: orderId ?? orderCode ?? '',
          sender_role: role,
          body,
          created_at: new Date().toISOString(),
          _status: 'sending',
        };
        setMessages((prev) => [...prev, optimistic]);
        setDraft('');
        inputRef.current?.focus();
      }

      try {
        const res = await sendMessageRpc(body);
        if (!mountedRef.current || cacheKeyRef.current !== cacheKey) return;

        if (res.blocked) {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          showToast(POLITE_BLOCKED_TOAST);
          return;
        }

        if (!res.ok) {
          setMessages((prev) =>
            prev.map((m) => (m.id === tempId ? { ...m, _status: 'failed' } : m))
          );
          if (res.reason) {
            showToast(res.reason);
          }
          return;
        }

        if (res.message) {
          const saved = res.message;
          lastConfirmedTailIdRef.current = saved.id;
          setMessages((prev) => {
            const withoutDuplicate = prev.filter(
              (m) => m.id === tempId || m.id !== saved.id
            );
            const next = withoutDuplicate.map((m) =>
              m.id === tempId ? saved : m
            );
            setCachedOrderMessages(cacheKey, extractConfirmed(next));
            return next;
          });
        } else {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          void syncMessages();
        }
      } catch {
        if (!mountedRef.current || cacheKeyRef.current !== cacheKey) return;
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, _status: 'failed' } : m))
        );
      }
    },
    [
      cacheKey,
      orderCode,
      orderId,
      readOnly,
      role,
      sendMessageRpc,
      showToast,
      syncMessages,
    ]
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    void sendBody(draft);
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
          onClick={handleManualRefresh}
          aria-label="تحديث الرسائل"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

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
            لا توجد رسائل بعد. يمكنك البدء بالتنسيق هنا بسهولة.
          </p>
        ) : (
          messages.map((m) => {
            const isMine = m.sender_role === role;
            const isAdmin = m.sender_role === 'admin';
            const isSending = m._status === 'sending';
            const isFailed = m._status === 'failed';
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-[11px] transition-opacity ${
                  isMine
                    ? 'mr-6 bg-[var(--brand-primary-soft)] text-[var(--text-primary)]'
                    : isAdmin
                      ? 'border border-indigo-500/30 bg-indigo-500/10 text-[var(--text-primary)]'
                      : 'ml-6 bg-[var(--surface-muted)] text-[var(--text-primary)]'
                } ${isSending ? 'opacity-75' : ''} ${
                  isFailed ? 'border border-rose-500/45' : ''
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
                  <span className="inline-flex items-center gap-1">
                    {isSending && <Clock className="h-3 w-3 opacity-80" />}
                    <span>
                      {new Date(m.created_at).toLocaleTimeString('ar-YE', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words font-bold leading-5">
                  {m.body}
                </p>
                {isFailed && (
                  <div className="mt-1.5 flex items-center justify-end gap-2">
                    <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                      تعذّر الإرسال
                    </span>
                    <button
                      type="button"
                      onClick={() => void sendBody(m.body, m.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[10px] font-black text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>إعادة المحاولة</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {readOnly ? (
        <div className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2.5 text-[11px] font-bold text-[var(--text-secondary)]">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{readOnlyMessage}</span>
        </div>
      ) : (
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            maxLength={1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="اكتب رسالتك هنا..."
            className="flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>إرسال</span>
          </button>
        </form>
      )}
    </div>
  );
}

export default OrderChatPanel;
