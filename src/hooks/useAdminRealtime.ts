import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { isDemoMode, isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  AccountDeletionRequestRecord,
  ChatViolationRecord,
  OrderRecord,
  OrderStatusV2,
  WorkerRecord,
} from '../types';
import { playAdminNotificationTone } from '../utils/adminSound';

export type AdminRealtimeConnectionMode = 'live' | 'polling' | 'connecting' | 'idle';

const REALTIME_DEBOUNCE_MS = 500;
const FALLBACK_POLL_INTERVAL_MS = 28_000;

interface UseAdminRealtimeOptions {
  enabled: boolean;
  initialLoaded: boolean;
  orders: OrderRecord[];
  workers: WorkerRecord[];
  violations: ChatViolationRecord[];
  deletionRequests: AccountDeletionRequestRecord[];
  soundEnabled: boolean;
  showToast: (message: string) => void;
  onSilentRefresh: () => Promise<void>;
  onSafetyEvent?: () => void;
}

/**
 * هوك التحديث اللحظي للوحة الإدارة (/admin):
 * - اشتراك Supabase Realtime على الجداول الخمسة مع debounce 500ms.
 * - فحص احتياطي صامت كل 28 ثانية يتوقف عند إخفاء التبويب ويتنشّط فور العودة أو عودة الشبكة.
 * - تنبيهات Toast + نغمة Web Audio لطيفة بدون الحاجة لـ REPLICA IDENTITY FULL.
 */
export function useAdminRealtime({
  enabled,
  initialLoaded,
  orders,
  workers,
  violations,
  deletionRequests,
  soundEnabled,
  showToast,
  onSilentRefresh,
  onSafetyEvent,
}: UseAdminRealtimeOptions): {
  connectionMode: AdminRealtimeConnectionMode;
  markOrderKnown: (orderId: string, status: OrderStatusV2) => void;
} {
  const [connectionMode, setConnectionMode] = useState<AdminRealtimeConnectionMode>('idle');

  const initializedRef = useRef(false);
  const knownOrderStatusesRef = useRef<Map<string, OrderStatusV2>>(new Map());
  const knownWorkerResubmittedRef = useRef<Map<string, string | null>>(new Map());
  const knownViolationIdsRef = useRef<Set<string>>(new Set());
  const knownDeletionIdsRef = useRef<Set<string>>(new Set());

  const showToastRef = useRef(showToast);
  const soundEnabledRef = useRef(soundEnabled);
  const onSilentRefreshRef = useRef(onSilentRefresh);
  const onSafetyEventRef = useRef(onSafetyEvent);

  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    onSilentRefreshRef.current = onSilentRefresh;
  }, [onSilentRefresh]);

  useEffect(() => {
    onSafetyEventRef.current = onSafetyEvent;
  }, [onSafetyEvent]);

  const notifyAdmin = useCallback((message: string) => {
    showToastRef.current(message);
    if (soundEnabledRef.current) {
      playAdminNotificationTone();
    }
  }, []);

  const markOrderKnown = useCallback((orderId: string, status: OrderStatusV2) => {
    knownOrderStatusesRef.current.set(orderId, status);
  }, []);

  // مزامنة المرجع المحلي بعد التحميل الأول، وكشف أي مستجدات وصلت عبر الفحص الاحتياطي
  useEffect(() => {
    if (!enabled || !initialLoaded) {
      if (!enabled) {
        initializedRef.current = false;
        knownOrderStatusesRef.current.clear();
        knownWorkerResubmittedRef.current.clear();
        knownViolationIdsRef.current.clear();
        knownDeletionIdsRef.current.clear();
      }
      return;
    }

    if (!initializedRef.current) {
      const nextOrders = new Map<string, OrderStatusV2>();
      for (const o of orders) nextOrders.set(o.id, o.status);
      knownOrderStatusesRef.current = nextOrders;

      const nextWorkers = new Map<string, string | null>();
      for (const w of workers) nextWorkers.set(w.id, w.docs_resubmitted_at ?? null);
      knownWorkerResubmittedRef.current = nextWorkers;

      knownViolationIdsRef.current = new Set(violations.map((v) => v.id));
      knownDeletionIdsRef.current = new Set(deletionRequests.map((r) => r.id));
      initializedRef.current = true;
      return;
    }

    // مقارنة التحديثات الواردة من الجلب الصامت أو Polling مع المرجع السابق
    for (const o of orders) {
      const prevStatus = knownOrderStatusesRef.current.get(o.id);
      if (prevStatus === undefined) {
        knownOrderStatusesRef.current.set(o.id, o.status);
        notifyAdmin(`طلب جديد (${o.order_code})`);
      } else if (prevStatus !== o.status) {
        knownOrderStatusesRef.current.set(o.id, o.status);
        if (o.status === 'worker_quoted') {
          notifyAdmin(`تم استلام تسعيرة حرفي للطلب ${o.order_code}`);
        } else if (o.status === 'payment_submitted') {
          notifyAdmin(`تم رفع سند دفع للطلب ${o.order_code}`);
        }
      }
    }

    for (const w of workers) {
      const nextResubmitted = w.docs_resubmitted_at ?? null;
      if (!knownWorkerResubmittedRef.current.has(w.id)) {
        knownWorkerResubmittedRef.current.set(w.id, nextResubmitted);
        notifyAdmin(`طلب انضمام جديد: ${w.full_name}`);
      } else {
        const prevResubmitted = knownWorkerResubmittedRef.current.get(w.id) ?? null;
        if (nextResubmitted && nextResubmitted !== prevResubmitted) {
          knownWorkerResubmittedRef.current.set(w.id, nextResubmitted);
          notifyAdmin(`إعادة رفع وثائق: ${w.full_name}`);
        } else {
          knownWorkerResubmittedRef.current.set(w.id, nextResubmitted);
        }
      }
    }

    for (const v of violations) {
      if (!knownViolationIdsRef.current.has(v.id)) {
        knownViolationIdsRef.current.add(v.id);
        notifyAdmin('تم رصد مخالفة دردشة جديدة');
      }
    }

    for (const r of deletionRequests) {
      if (!knownDeletionIdsRef.current.has(r.id)) {
        knownDeletionIdsRef.current.add(r.id);
        notifyAdmin(`طلب حذف حساب جديد${r.full_name ? `: ${r.full_name}` : ''}`);
      }
    }
  }, [enabled, initialLoaded, orders, workers, violations, deletionRequests, notifyAdmin]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let disposed = false;
    let debounceTimer: number | null = null;

    const scheduleSilentRefresh = (delayMs = REALTIME_DEBOUNCE_MS) => {
      if (disposed) return;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (!disposed) {
          void onSilentRefreshRef.current();
        }
      }, delayMs);
    };

    // فحص احتياطي صامت للشبكات الضعيفة (يتوقف عند إخفاء التبويب)
    const pollId = window.setInterval(() => {
      if (disposed || document.hidden) return;
      void onSilentRefreshRef.current();
    }, FALLBACK_POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (!disposed && !document.hidden) {
        void onSilentRefreshRef.current();
      }
    };

    const handleOnline = () => {
      if (!disposed) {
        void onSilentRefreshRef.current();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    if (isDemoMode || !isSupabaseConfigured || !supabase) {
      const modeTimer = window.setTimeout(() => {
        if (!disposed) setConnectionMode('polling');
      }, 0);
      return () => {
        disposed = true;
        window.clearTimeout(modeTimer);
        window.clearInterval(pollId);
        if (debounceTimer !== null) window.clearTimeout(debounceTimer);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('online', handleOnline);
      };
    }

    const connectTimer = window.setTimeout(() => {
      if (!disposed) setConnectionMode('connecting');
    }, 0);

    const handleOrderChange = (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
      if (initializedRef.current && (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE')) {
        const row = payload.new as Partial<OrderRecord>;
        if (row.id && row.status) {
          const prevStatus = knownOrderStatusesRef.current.get(row.id);
          if (payload.eventType === 'INSERT' && prevStatus === undefined) {
            knownOrderStatusesRef.current.set(row.id, row.status);
            notifyAdmin(`طلب جديد (${row.order_code ?? ''})`);
          } else if (prevStatus !== row.status) {
            knownOrderStatusesRef.current.set(row.id, row.status);
            if (row.status === 'worker_quoted') {
              notifyAdmin(`تم استلام تسعيرة حرفي للطلب ${row.order_code ?? ''}`);
            } else if (row.status === 'payment_submitted') {
              notifyAdmin(`تم رفع سند دفع للطلب ${row.order_code ?? ''}`);
            }
          }
        }
      }
      scheduleSilentRefresh();
    };

    const handleWorkerChange = (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
      if (initializedRef.current && (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE')) {
        const row = payload.new as Partial<WorkerRecord>;
        if (row.id) {
          const nextResubmitted = row.docs_resubmitted_at ?? null;
          if (payload.eventType === 'INSERT' && !knownWorkerResubmittedRef.current.has(row.id)) {
            knownWorkerResubmittedRef.current.set(row.id, nextResubmitted);
            notifyAdmin(`طلب انضمام جديد: ${row.full_name ?? 'مقدّم خدمة'}`);
          } else {
            const prevResubmitted = knownWorkerResubmittedRef.current.get(row.id) ?? null;
            if (nextResubmitted && nextResubmitted !== prevResubmitted) {
              knownWorkerResubmittedRef.current.set(row.id, nextResubmitted);
              notifyAdmin(`إعادة رفع وثائق: ${row.full_name ?? 'مقدّم خدمة'}`);
            } else {
              knownWorkerResubmittedRef.current.set(row.id, nextResubmitted);
            }
          }
        }
      }
      scheduleSilentRefresh();
    };

    const handleViolationChange = (
      payload: RealtimePostgresChangesPayload<Record<string, unknown>>
    ) => {
      if (initializedRef.current && payload.eventType === 'INSERT') {
        const row = payload.new as Partial<ChatViolationRecord>;
        if (row.id && !knownViolationIdsRef.current.has(row.id)) {
          knownViolationIdsRef.current.add(row.id);
          notifyAdmin('تم رصد مخالفة دردشة جديدة');
        }
      }
      onSafetyEventRef.current?.();
      scheduleSilentRefresh();
    };

    const handleDeletionChange = (
      payload: RealtimePostgresChangesPayload<Record<string, unknown>>
    ) => {
      if (initializedRef.current && payload.eventType === 'INSERT') {
        const row = payload.new as Partial<AccountDeletionRequestRecord>;
        if (row.id && !knownDeletionIdsRef.current.has(row.id)) {
          knownDeletionIdsRef.current.add(row.id);
          notifyAdmin(`طلب حذف حساب جديد${row.full_name ? `: ${row.full_name}` : ''}`);
        }
      }
      onSafetyEventRef.current?.();
      scheduleSilentRefresh();
    };

    const client = supabase;
    const channel = client
      .channel('awn-admin-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, handleOrderChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'workers' }, handleWorkerChange)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_violations' },
        handleViolationChange
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_messages' }, () => {
        scheduleSilentRefresh();
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'account_deletion_requests' },
        handleDeletionChange
      )
      .subscribe((status) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') {
          setConnectionMode('live');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConnectionMode('polling');
        }
      });

    return () => {
      disposed = true;
      window.clearTimeout(connectTimer);
      window.clearInterval(pollId);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      void client.removeChannel(channel);
    };
  }, [enabled, notifyAdmin]);

  return {
    connectionMode: enabled ? connectionMode : 'idle',
    markOrderKnown,
  };
}
