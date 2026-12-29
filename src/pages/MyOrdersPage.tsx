import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Link, useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Copy,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { CustomerOrderCard } from '../components/CustomerOrderCard';
import { useAppFeedback } from '../context/app-feedback-context';
import { isDemoMode } from '../lib/supabase';
import { dataAdapter } from '../services/dataService';
import type { AppSettings, CustomerOrderTrackingView, OrderStatusV2 } from '../types';
import { canonicalYemeniPhone, isValidCanonicalYemeniPhone } from '../utils/authIdentity';
import { toArabicNetworkErrorMessage } from '../utils/networkError';
import {
  readSavedCustomerOrders,
  removeCustomerOrderRef,
  saveCustomerOrderRef,
  type SavedCustomerOrderRef,
} from '../utils/customerOrdersStorage';
import { buildWhatsAppUrl } from '../utils/phone';

interface LoadedOrderEntry {
  ref: SavedCustomerOrderRef;
  view: CustomerOrderTrackingView;
}

interface CustomerOrderSnapshot {
  status: OrderStatusV2;
  final_price: number | null;
  payment_rejection_reason: string | null;
  unread_messages_count: number;
}

const ACTIVE_ORDERS_POLL_MS = 11_000;

function isOrderActiveStatus(status: OrderStatusV2): boolean {
  return status !== 'completed' && status !== 'cancelled';
}

function buildOrderSnapshot(view: CustomerOrderTrackingView): CustomerOrderSnapshot {
  return {
    status: view.status,
    final_price: view.final_price ?? null,
    payment_rejection_reason: view.payment_rejection_reason ?? null,
    unread_messages_count: view.unread_messages_count ?? 0,
  };
}

function detectCustomerOrderToast(
  prev: CustomerOrderSnapshot,
  next: CustomerOrderTrackingView,
  isChatOpen: boolean
): string | null {
  if (
    next.payment_rejection_reason &&
    next.payment_rejection_reason !== prev.payment_rejection_reason
  ) {
    return `يوجد ملاحظة على سند الدفع لطلبك ${next.order_code} — يرجى إعادة الرفع`;
  }

  if (next.status !== prev.status) {
    if (next.status === 'quoted') {
      return `تم تسعير طلبك ${next.order_code}`;
    }
    if (next.status === 'confirmed') {
      return `تم تأكيد الدفع لطلبك ${next.order_code}`;
    }
    if (next.status === 'on_the_way') {
      return `مقدّم الخدمة في الطريق لطلبك ${next.order_code}`;
    }
    if (next.status === 'arrived') {
      return `وصل مقدّم الخدمة لطلبك ${next.order_code}`;
    }
    if (next.status === 'pending_admin_review') {
      return `أبلغ مقدّم الخدمة بإنجاز طلبك ${next.order_code} — يرجى التقييم`;
    }
    if (next.status === 'completed') {
      return `تم إكمال طلبك ${next.order_code}`;
    }
    if (next.status === 'cancelled') {
      return `تم إلغاء طلبك ${next.order_code}`;
    }
  }

  if (
    next.final_price !== null &&
    next.final_price !== undefined &&
    next.final_price !== prev.final_price
  ) {
    return `تم تحديث سعر طلبك ${next.order_code}`;
  }

  if ((next.unread_messages_count ?? 0) > prev.unread_messages_count && !isChatOpen) {
    return `رسالة جديدة في طلبك ${next.order_code}`;
  }

  return null;
}

const FALLBACK_SETTINGS: AppSettings = {
  id: 1,
  whatsapp_number: '774347612',
  call_phone: '774347612',
  working_hours_text: 'يومياً من 5:00 صباحاً حتى 10:00 مساءً',
  emergency_hours_text: 'خدمة الطوارئ متاحة 24 ساعة (وصول خلال ساعة إلى ساعتين)',
  payment_wallet_name: '',
  payment_wallet_number: '',
  payment_wallet_holder: '',
  payment_instructions: '',
  emergency_note: '',
  apk_download_url: '',
  updated_at: '',
};

export function MyOrdersPage() {
  const location = useLocation();
  const navState = (location.state ?? null) as {
    newlyCreatedOrderCode?: string;
    newlyCreatedTrackingToken?: string;
    newlyCreatedPhone?: string;
  } | null;

  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [entries, setEntries] = useState<LoadedOrderEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [copiedToken, setCopiedToken] = useState(false);

  // البحث من جهاز آخر (يتطلب رقم الطلب + رمز التتبع السري + رقم الجوال)
  const [lookupCode, setLookupCode] = useState('');
  const [lookupToken, setLookupToken] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const { showAlert, showToast } = useAppFeedback();
  const mountedRef = useRef(true);
  const entriesRef = useRef<LoadedOrderEntry[]>([]);
  const activePollInFlightRef = useRef(false);
  const openChatCodesRef = useRef<Set<string>>(new Set());
  const prevOrdersSnapshotRef = useRef<Map<string, CustomerOrderSnapshot>>(new Map());
  const snapshotInitializedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const setLookupError = useCallback(
    (msg: string) => {
      if (msg) showAlert(msg);
    },
    [showAlert]
  );
  const setLookupSuccess = useCallback(
    (msg: string) => {
      if (msg) showToast(msg);
    },
    [showToast]
  );

  const applyFetchedEntries = useCallback(
    (loaded: LoadedOrderEntry[], emitToasts: boolean) => {
      let pendingToast: string | null = null;
      const normalized = loaded.map((entry) => {
        const isChatOpen = openChatCodesRef.current.has(entry.view.order_code);
        const view = isChatOpen
          ? { ...entry.view, unread_messages_count: 0 }
          : entry.view;

        if (snapshotInitializedRef.current && emitToasts && !pendingToast) {
          const prevSnap = prevOrdersSnapshotRef.current.get(view.order_code);
          if (prevSnap) {
            pendingToast = detectCustomerOrderToast(prevSnap, view, isChatOpen);
          }
        }
        prevOrdersSnapshotRef.current.set(view.order_code, buildOrderSnapshot(view));
        return { ref: entry.ref, view };
      });

      snapshotInitializedRef.current = true;
      setEntries(normalized);
      if (pendingToast) {
        showToast(pendingToast);
      }
    },
    [showToast]
  );

  const loadAllSavedOrders = useCallback(
    async (opts: boolean | { manual?: boolean; silent?: boolean } = false) => {
      const isManual = typeof opts === 'boolean' ? opts : Boolean(opts.manual);
      const isSilent = typeof opts === 'object' && Boolean(opts.silent);
      if (isManual && !isSilent) setRefreshing(true);
      if (!isSilent) setLoadError('');
      try {
        const [loadedSettings] = await Promise.all([dataAdapter.getSettings()]);
        if (!mountedRef.current) return;
        setSettings(loadedSettings);

        const savedRefs = readSavedCustomerOrders();
        if (savedRefs.length === 0) {
          setEntries([]);
          prevOrdersSnapshotRef.current.clear();
          snapshotInitializedRef.current = true;
          return;
        }

        const results = await Promise.all(
          savedRefs.map(async (ref) => {
            try {
              const view = await dataAdapter.getOrderForCustomer(
                ref.order_code,
                ref.tracking_token,
                ref.phone
              );
              return view ? { ref, view } : null;
            } catch {
              return null;
            }
          })
        );

        if (!mountedRef.current) return;
        applyFetchedEntries(
          results.filter((item): item is LoadedOrderEntry => item !== null),
          true
        );
      } catch (err) {
        if (!isSilent && mountedRef.current) {
          setLoadError(
            toArabicNetworkErrorMessage(
              err,
              'تعذّر تحديث الطلبات حالياً، يرجى التحقق من اتصال الإنترنت والمحاولة مجدداً.'
            )
          );
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [applyFetchedEntries]
  );

  const syncActiveOrdersSilent = useCallback(async () => {
    if (activePollInFlightRef.current) return;
    const activeEntries = entriesRef.current.filter((entry) =>
      isOrderActiveStatus(entry.view.status)
    );
    if (activeEntries.length === 0) return;

    activePollInFlightRef.current = true;
    try {
      const settled = await Promise.allSettled(
        activeEntries.map((entry) =>
          dataAdapter.getOrderForCustomer(
            entry.ref.order_code,
            entry.ref.tracking_token,
            entry.ref.phone
          )
        )
      );

      if (!mountedRef.current) return;

      const freshByCode = new Map<string, CustomerOrderTrackingView>();
      settled.forEach((result, idx) => {
        if (result.status === 'fulfilled' && result.value) {
          freshByCode.set(activeEntries[idx].view.order_code, result.value);
        }
      });

      if (freshByCode.size === 0) return;

      let pendingToast: string | null = null;
      setEntries((prev) =>
        prev.map((item) => {
          const fresh = freshByCode.get(item.view.order_code);
          if (!fresh) return item;

          const isChatOpen = openChatCodesRef.current.has(fresh.order_code);
          const nextView = isChatOpen
            ? { ...fresh, unread_messages_count: 0 }
            : fresh;

          if (snapshotInitializedRef.current && !pendingToast) {
            const prevSnap = prevOrdersSnapshotRef.current.get(nextView.order_code);
            if (prevSnap) {
              pendingToast = detectCustomerOrderToast(prevSnap, nextView, isChatOpen);
            }
          }
          prevOrdersSnapshotRef.current.set(
            nextView.order_code,
            buildOrderSnapshot(nextView)
          );
          return { ...item, view: nextView };
        })
      );

      if (pendingToast) {
        showToast(pendingToast);
      }
    } catch {
      // تجاهل الأخطاء العابرة أثناء المتابعة الصامتة
    } finally {
      activePollInFlightRef.current = false;
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const loadedSettings = await dataAdapter.getSettings();
        if (!active) return;
        setSettings(loadedSettings);

        const savedRefs = readSavedCustomerOrders();
        if (savedRefs.length === 0) {
          setEntries([]);
          snapshotInitializedRef.current = true;
          return;
        }

        const results = await Promise.all(
          savedRefs.map(async (ref) => {
            try {
              const view = await dataAdapter.getOrderForCustomer(
                ref.order_code,
                ref.tracking_token,
                ref.phone
              );
              return view ? { ref, view } : null;
            } catch {
              return null;
            }
          })
        );

        if (active) {
          const loaded = results.filter((item): item is LoadedOrderEntry => item !== null);
          applyFetchedEntries(loaded, false);
        }
      } catch (err) {
        if (active) {
          setLoadError(
            toArabicNetworkErrorMessage(
              err,
              'تعذّر تحميل الطلبات حالياً، يرجى التحقق من اتصال الإنترنت.'
            )
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [applyFetchedEntries]);

  const hasActiveOrders = useMemo(
    () => entries.some((entry) => isOrderActiveStatus(entry.view.status)),
    [entries]
  );

  // تحديث صامت ذكي للطلبات النشطة فقط + مزامنة فورية عند العودة
  useEffect(() => {
    if (!hasActiveOrders) return;

    let disposed = false;
    const triggerSync = () => {
      if (!disposed) {
        void syncActiveOrdersSilent();
      }
    };

    const handleVisibility = () => {
      if (!document.hidden) {
        triggerSync();
      }
    };

    const handleFocus = () => {
      if (!document.hidden) {
        triggerSync();
      }
    };

    const handleOnline = () => {
      triggerSync();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);

    let appStateHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          triggerSync();
        }
      }).then((handle) => {
        if (disposed) {
          void handle.remove();
          return;
        }
        appStateHandle = handle;
      });
    }

    const pollId = window.setInterval(() => {
      if (disposed || document.hidden || navigator.onLine === false) return;
      triggerSync();
    }, ACTIVE_ORDERS_POLL_MS);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      if (appStateHandle) {
        void appStateHandle.remove();
      }
      window.clearInterval(pollId);
    };
  }, [hasActiveOrders, syncActiveOrdersSilent]);

  const handleCrossDeviceLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookupSuccess('');

    const code = lookupCode.trim().toUpperCase();
    const token = lookupToken.trim();
    if (!/^AWN-[A-Z0-9]{4,12}$/i.test(code)) {
      setLookupError('أدخل رقم الطلب بالصيغة الصحيحة مثل: AWN-7K4M9X أو AWN-1001');
      return;
    }
    if (!token) {
      setLookupError('أدخل رمز التتبع السري الخاص بالطلب لحماية خصوصية بياناتك.');
      return;
    }
    if (!isValidCanonicalYemeniPhone(lookupPhone)) {
      setLookupError('أدخل رقم جوال يمني صحيح مرتبط بالطلب.');
      return;
    }

    setLookupLoading(true);
    try {
      const normalizedPhone = canonicalYemeniPhone(lookupPhone);
      const view = await dataAdapter.getOrderForCustomer(code, token, normalizedPhone);
      if (!view) {
        setLookupError('لم يتم العثور على طلب مطابق لرقم الطلب ورمز التتبع ورقم الجوال.');
        return;
      }

      const newRef: SavedCustomerOrderRef = {
        order_code: view.order_code,
        tracking_token: token,
        phone: normalizedPhone,
        created_at: view.created_at,
      };
      saveCustomerOrderRef(newRef);
      prevOrdersSnapshotRef.current.set(view.order_code, buildOrderSnapshot(view));
      setEntries((prev) => [
        { ref: newRef, view },
        ...prev.filter((item) => item.view.order_code !== view.order_code),
      ]);
      setLookupCode('');
      setLookupToken('');
      setLookupPhone('');
      setLookupSuccess(`تمت إضافة الطلب ${view.order_code} إلى قائمتك على هذا الجهاز.`);
    } catch (err) {
      setLookupError(
        toArabicNetworkErrorMessage(err, 'تعذّر البحث عن الطلب حالياً، يرجى المحاولة مجدداً.')
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCopyTrackingToken = async () => {
    const token = navState?.newlyCreatedTrackingToken;
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopiedToken(true);
      showToast('تم نسخ رمز التتبع السري.');
      window.setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      // ignore clipboard errors on restricted WebViews
    }
  };

  const handleRemoveLocal = (orderCode: string) => {
    removeCustomerOrderRef(orderCode);
    prevOrdersSnapshotRef.current.delete(orderCode);
    openChatCodesRef.current.delete(orderCode);
    setEntries((prev) => prev.filter((item) => item.view.order_code !== orderCode));
  };

  const handleChatOpenChange = useCallback((orderCode: string, isOpen: boolean) => {
    if (isOpen) {
      openChatCodesRef.current.add(orderCode);
    } else {
      openChatCodesRef.current.delete(orderCode);
    }
  }, []);

  const handlePatchOrderView = useCallback(
    (orderCode: string, patch: Partial<CustomerOrderTrackingView>) => {
      setEntries((prev) =>
        prev.map((item) => {
          if (item.view.order_code !== orderCode) return item;
          const nextView = { ...item.view, ...patch };
          prevOrdersSnapshotRef.current.set(orderCode, buildOrderSnapshot(nextView));
          return { ...item, view: nextView };
        })
      );
    },
    []
  );

  const supportPhone = settings.whatsapp_number || '774347612';
  const createdWhatsAppUrl = navState?.newlyCreatedOrderCode
    ? buildWhatsAppUrl(
        supportPhone,
        `السلام عليكم فريق عون، قمت بإرسال طلب جديد برقم ${navState.newlyCreatedOrderCode}.`
      )
    : '';

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl space-y-5 overflow-x-clip px-3.5 pb-28 pt-4 sm:px-6 sm:pt-6 md:pb-12">
      {/* بطاقة تأكيد أنيقة عند الوصول مباشرة بعد إرسال الطلب */}
      {navState?.newlyCreatedOrderCode && (
        <div className="rounded-3xl border border-emerald-500/35 bg-emerald-500/10 p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-black text-[var(--text-primary)]">
                تم استلام طلبك بنجاح
              </h2>
              <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">
                احتفظ برقم الطلب التالي للمتابعة:{' '}
                <strong
                  dir="ltr"
                  className="inline-block rounded-lg bg-[var(--surface-card)] px-2 py-0.5 font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
                >
                  {navState.newlyCreatedOrderCode}
                </strong>
              </p>
              {navState.newlyCreatedTrackingToken && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2 text-[11px]">
                  <span className="font-bold text-[var(--text-secondary)]">
                    رمز التتبع السري (يُعرض مرة واحدة):
                  </span>
                  <code
                    dir="ltr"
                    className="break-all font-mono text-[10px] font-bold text-[var(--text-primary)]"
                  >
                    {navState.newlyCreatedTrackingToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyTrackingToken()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-soft)] bg-[var(--surface-muted)] px-2 py-1 text-[10px] font-bold text-[var(--text-primary)]"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedToken ? 'تم النسخ' : 'نسخ'}</span>
                  </button>
                </div>
              )}
              <a
                href={createdWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                <span>تواصل احتياطي عبر واتساب الإدارة ({supportPhone})</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* العنوان وزر التحديث */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-black text-[var(--text-primary)] sm:text-2xl">
              طلباتي
            </h1>
            {hasActiveOrders && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                <span>متابعة تلقائية</span>
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            تابع حالة طلباتك ووافق على التسعيرة دون الحاجة لحساب
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAllSavedOrders(true)}
          disabled={refreshing}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--brand-accent)]/50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {/* صندوق البحث: متابعة طلب من جهاز آخر */}
      <section className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <Search className="h-4 w-4 text-[var(--brand-accent)]" />
          <h2 className="text-xs font-black text-[var(--text-primary)] sm:text-sm">
            متابعة طلب من جهاز آخر
          </h2>
        </div>

        <form onSubmit={handleCrossDeviceLookup} className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              dir="ltr"
              value={lookupCode}
              onChange={(e) => setLookupCode(e.target.value)}
              placeholder="رقم الطلب (مثل AWN-7K4M9X)"
              aria-label="رقم الطلب"
              className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold uppercase text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)] sm:text-sm"
              required
            />
            <input
              type="tel"
              dir="ltr"
              inputMode="tel"
              value={lookupPhone}
              onChange={(e) => setLookupPhone(e.target.value)}
              placeholder="رقم الجوال (77...)"
              aria-label="رقم الجوال المرتبط بالطلب"
              className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)] sm:text-sm"
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              dir="ltr"
              value={lookupToken}
              onChange={(e) => setLookupToken(e.target.value)}
              placeholder="رمز التتبع السري للطلب"
              aria-label="رمز التتبع السري للطلب"
              className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)] sm:col-span-9 sm:text-sm"
              required
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 sm:col-span-3"
            >
              {lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>بحث</span>}
            </button>
          </div>
        </form>

        {isDemoMode && (
          <p className="mt-2.5 text-[11px] font-medium leading-5 text-[var(--text-secondary)]">
            للتجربة المحلية: رقم الطلب{' '}
            <code dir="ltr" className="rounded bg-[var(--surface-muted)] px-1 font-bold">
              AWN-1003
            </code>{' '}
            — الجوال{' '}
            <code dir="ltr" className="rounded bg-[var(--surface-muted)] px-1 font-bold">
              770001122
            </code>{' '}
            — رمز التتبع{' '}
            <code dir="ltr" className="break-all rounded bg-[var(--surface-muted)] px-1 text-[10px] font-bold">
              50000000-0000-4000-8000-000000000003
            </code>
          </p>
        )}
      </section>

      {/* قائمة الطلبات */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--brand-emergency)]/35 bg-[var(--brand-emergency-soft)] px-4 py-3 text-xs font-bold text-[var(--brand-emergency)]"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadAllSavedOrders(true)}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand-emergency)] px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-[var(--brand-emergency-hover)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <div className="h-40 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
          <div className="h-40 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-6 py-12 text-center shadow-[var(--shadow-card)]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
            <ClipboardList className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-base font-black text-[var(--text-primary)]">
            لا توجد طلبات محفوظة على هذا الجهاز بعد
          </h2>
          <p className="mt-1.5 text-xs leading-6 text-[var(--text-secondary)]">
            أرسل طلب خدمة جديداً وسيظهر هنا تلقائياً لمتابعته خطوة بخطوة، أو ابحث عن طلبك بالأعلى.
          </p>
          <Link
            to="/order"
            className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-5 py-3 text-xs font-black text-white transition hover:bg-[var(--brand-accent-hover)] sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>اطلب خدمة الآن</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {entries.map((entry, idx) => (
            <div
              key={entry.view.order_code}
              style={{ '--stagger-i': Math.min(idx, 8) } as CSSProperties}
              className="stagger-item"
            >
              <CustomerOrderCard
                orderRef={entry.ref}
                view={entry.view}
                settings={settings}
                onRefresh={() => loadAllSavedOrders({ silent: true })}
                onPatchView={handlePatchOrderView}
                onChatOpenChange={handleChatOpenChange}
                onRemoveLocal={handleRemoveLocal}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
