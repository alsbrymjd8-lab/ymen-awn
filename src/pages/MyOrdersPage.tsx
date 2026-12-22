import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { CustomerOrderCard } from '../components/CustomerOrderCard';
import { isDemoMode } from '../lib/supabase';
import { dataAdapter } from '../services/dataService';
import type { AppSettings, CustomerOrderTrackingView } from '../types';
import { canonicalYemeniPhone, isValidCanonicalYemeniPhone } from '../utils/authIdentity';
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
    newlyCreatedPhone?: string;
  } | null;

  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [entries, setEntries] = useState<LoadedOrderEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // البحث من جهاز آخر
  const [lookupCode, setLookupCode] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupSuccess, setLookupSuccess] = useState('');

  const loadAllSavedOrders = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [loadedSettings] = await Promise.all([dataAdapter.getSettings()]);
      setSettings(loadedSettings);

      const savedRefs = readSavedCustomerOrders();
      if (savedRefs.length === 0) {
        setEntries([]);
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

      setEntries(results.filter((item): item is LoadedOrderEntry => item !== null));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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
          setEntries(results.filter((item): item is LoadedOrderEntry => item !== null));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  const handleCrossDeviceLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookupSuccess('');

    const code = lookupCode.trim().toUpperCase();
    if (!/^AWN-\d+$/i.test(code)) {
      setLookupError('أدخل رقم الطلب بالصيغة الصحيحة مثل: AWN-1001');
      return;
    }
    if (!isValidCanonicalYemeniPhone(lookupPhone)) {
      setLookupError('أدخل رقم جوال يمني صحيح مرتبط بالطلب.');
      return;
    }

    setLookupLoading(true);
    try {
      const normalizedPhone = canonicalYemeniPhone(lookupPhone);
      const view = await dataAdapter.getOrderForCustomer(code, null, normalizedPhone);
      if (!view) {
        setLookupError('لم يتم العثور على طلب مطابق لرقم الطلب ورقم الجوال.');
        return;
      }

      saveCustomerOrderRef({
        order_code: view.order_code,
        tracking_token: view.tracking_token ?? '',
        phone: normalizedPhone,
        created_at: view.created_at,
      });
      setLookupCode('');
      setLookupPhone('');
      setLookupSuccess(`تمت إضافة الطلب ${view.order_code} إلى قائمتك على هذا الجهاز.`);
      await loadAllSavedOrders();
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'تعذّر البحث عن الطلب حالياً.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleRemoveLocal = (orderCode: string) => {
    removeCustomerOrderRef(orderCode);
    setEntries((prev) => prev.filter((item) => item.view.order_code !== orderCode));
  };

  const supportPhone = settings.whatsapp_number || '774347612';
  const createdWhatsAppUrl = navState?.newlyCreatedOrderCode
    ? buildWhatsAppUrl(
        supportPhone,
        `السلام عليكم فريق عون، قمت بإرسال طلب جديد برقم ${navState.newlyCreatedOrderCode}.`
      )
    : '';

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 pb-28 pt-4 sm:px-6 sm:pt-6 md:pb-12">
      {/* بطاقة تأكيد أنيقة عند الوصول مباشرة بعد إرسال الطلب */}
      {navState?.newlyCreatedOrderCode && (
        <div className="rounded-3xl border border-emerald-500/35 bg-emerald-500/10 p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-black text-[var(--text-primary)]">
                تم استلام طلبك بنجاح!
              </h2>
              <p className="mt-1 text-xs leading-6 text-[var(--text-secondary)]">
                احتفظ برقم الطلب التالي للمتابعة من أي جهاز:{' '}
                <strong
                  dir="ltr"
                  className="inline-block rounded-lg bg-[var(--surface-card)] px-2 py-0.5 font-black text-[var(--brand-primary)] dark:text-[var(--brand-accent)]"
                >
                  {navState.newlyCreatedOrderCode}
                </strong>
              </p>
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
          <h1 className="text-xl font-black text-[var(--text-primary)] sm:text-2xl">
            طلباتي
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            تابع حالة طلباتك ووافق على التسعيرة دون الحاجة لحساب
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAllSavedOrders(true)}
          disabled={refreshing}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--brand-accent)]/50"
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

        <form onSubmit={handleCrossDeviceLookup} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            dir="ltr"
            value={lookupCode}
            onChange={(e) => setLookupCode(e.target.value)}
            placeholder="AWN-1001"
            aria-label="رقم الطلب"
            className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold uppercase text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)] sm:col-span-4 sm:text-sm"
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
            className="rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-left text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)] sm:col-span-5 sm:text-sm"
            required
          />
          <button
            type="submit"
            disabled={lookupLoading}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 sm:col-span-3"
          >
            {lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>بحث</span>}
          </button>
        </form>

        {lookupError && (
          <p className="mt-2.5 text-xs font-bold text-[var(--brand-emergency)]">
            {lookupError}
          </p>
        )}
        {lookupSuccess && (
          <p className="mt-2.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            {lookupSuccess}
          </p>
        )}

        {isDemoMode && (
          <p className="mt-2.5 text-[11px] font-medium text-[var(--text-secondary)]">
            للتجربة في وضع المعاينة: جرّب البحث عن{' '}
            <code dir="ltr" className="rounded bg-[var(--surface-muted)] px-1 font-bold">
              AWN-1003
            </code>{' '}
            مع{' '}
            <code dir="ltr" className="rounded bg-[var(--surface-muted)] px-1 font-bold">
              770001122
            </code>{' '}
            (طلب مسعّر جاهز للموافقة).
          </p>
        )}
      </section>

      {/* قائمة الطلبات */}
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
                onRefresh={() => loadAllSavedOrders(true)}
                onRemoveLocal={handleRemoveLocal}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
