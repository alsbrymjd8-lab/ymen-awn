import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, WifiOff } from 'lucide-react';
import { TradeAccordionPicker } from '../components/TradeAccordionPicker';
import { dataAdapter } from '../services/dataService';
import type { Trade, TradeCategory } from '../types';
import { readCatalogCache } from '../utils/catalogCache';

export function ServicesPage() {
  const [categories, setCategories] = useState<TradeCategory[]>(
    () => readCatalogCache<TradeCategory[]>('trade_categories') ?? []
  );
  const [trades, setTrades] = useState<Trade[]>(
    () => readCatalogCache<Trade[]>('trades') ?? []
  );
  const [loading, setLoading] = useState(() => {
    const c = readCatalogCache<TradeCategory[]>('trade_categories');
    const t = readCatalogCache<Trade[]>('trades');
    return !(c && c.length > 0 && t && t.length > 0);
  });
  const [loadError, setLoadError] = useState(false);
  const [usingCachedNotice, setUsingCachedNotice] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([dataAdapter.getTradeCategories(), dataAdapter.getTrades()])
      .then(([cats, list]) => {
        if (!active) return;
        setCategories(cats);
        setTrades(list);
        setLoadError(false);
        setUsingCachedNotice(false);
      })
      .catch(() => {
        if (!active) return;
        const cachedCats = readCatalogCache<TradeCategory[]>('trade_categories');
        const cachedTrades = readCatalogCache<Trade[]>('trades');
        if (cachedCats && cachedCats.length > 0 && cachedTrades && cachedTrades.length > 0) {
          setCategories(cachedCats);
          setTrades(cachedTrades);
          setLoadError(false);
          setUsingCachedNotice(true);
        } else {
          setCategories([]);
          setTrades([]);
          setLoadError(true);
          setUsingCachedNotice(false);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  return (
    <div className="mx-auto w-full min-w-0 max-w-4xl overflow-x-clip px-3.5 pb-32 pt-4 sm:px-6 sm:pt-6">
      <div className="mb-5 space-y-1">
        <h1 className="text-xl font-black text-[var(--text-primary)] sm:text-2xl">
          جميع الخدمات والمهن
        </h1>
        <p className="text-xs text-[var(--text-secondary)] sm:text-sm">
          ابحث مباشرة بالاسم أو المرادف، أو افتح الفئة المناسبة لبدء الطلب فوراً
        </p>
      </div>

      {usingCachedNotice && !loadError && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-bold text-amber-800 dark:text-amber-200"
        >
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>تم عرض آخر قائمة مهن محفوظة محلياً بسبب تعذّر الاتصال بالشبكة.</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setRetryKey((k) => k + 1);
            }}
            className="rounded-xl border border-amber-500/40 bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-black text-amber-800 transition hover:bg-amber-500/15 dark:text-amber-200"
          >
            تحديث
          </button>
        </div>
      )}

      {loadError ? (
        <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-6 py-12 text-center shadow-[var(--shadow-card)]">
          <p className="text-sm font-black text-[var(--text-primary)]">
            تعذّر تحميل قائمة المهن والخدمات — يرجى التحقق من اتصال الإنترنت.
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setRetryKey((k) => k + 1);
            }}
            className="mt-4 inline-flex items-center justify-center rounded-2xl bg-[var(--brand-primary)] px-5 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)]"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : (
        <TradeAccordionPicker
          mode="browse"
          categories={categories}
          trades={trades}
          loading={loading}
        />
      )}

      {/* زر ثابت واضح في الأسفل: خدمة أخرى / تحديد يدوي */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[5.25rem] z-30 px-4 md:bottom-5">
        <div className="mx-auto flex max-w-md justify-center">
          <Link
            to="/order?custom=1"
            className="pointer-events-auto flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-secondary)] px-5 py-3.5 text-sm font-black text-white shadow-[var(--shadow-float)] ring-1 ring-[var(--brand-primary)]/40 transition hover:bg-[var(--brand-secondary-hover)] active:scale-[0.99]"
          >
            <PlusCircle className="h-5 w-5 text-[var(--brand-accent)]" />
            <span>خدمة أخرى / تحديد يدوي</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
