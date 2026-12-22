import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, PlusCircle, Search, X } from 'lucide-react';
import { dataAdapter } from '../services/dataService';
import type { Trade, TradeCategory } from '../types';
import { getCategoryIcon, getTradeVisual } from '../utils/tradeIcons';

export function ServicesPage() {
  const [categories, setCategories] = useState<TradeCategory[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([dataAdapter.getTradeCategories(), dataAdapter.getTrades()])
      .then(([cats, list]) => {
        if (!active) return;
        setCategories(cats);
        setTrades(list);
        setLoadError(false);
      })
      .catch(() => {
        if (!active) return;
        setCategories([]);
        setTrades([]);
        setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  const normalizedQuery = query.trim().toLowerCase();

  const visibleSections = useMemo(() => {
    return categories
      .filter(
        (cat) => selectedCategoryId === 'all' || cat.id === selectedCategoryId
      )
      .map((cat) => {
        const items = trades.filter((t) => {
          if (t.category_id !== cat.id) return false;
          if (!normalizedQuery) return true;
          return (
            t.name.toLowerCase().includes(normalizedQuery) ||
            cat.name.toLowerCase().includes(normalizedQuery)
          );
        });
        return { category: cat, items };
      })
      .filter((section) => section.items.length > 0);
  }, [categories, trades, selectedCategoryId, normalizedQuery]);

  const totalMatches = useMemo(
    () => visibleSections.reduce((sum, s) => sum + s.items.length, 0),
    [visibleSections]
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-32 pt-4 sm:px-6 sm:pt-6">
      {/* العنوان وشريط البحث */}
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-black text-[var(--text-primary)] sm:text-2xl">
            جميع الخدمات والمهن
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)] sm:text-sm">
            اختر المهنة المطلوبة أو ابحث بسرعة بالعربي
          </p>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute right-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن خدمة: سباك، خزانات، دهان، طاقة شمسية..."
            aria-label="ابحث عن خدمة"
            className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] py-3.5 pl-10 pr-11 text-sm font-medium text-[var(--text-primary)] shadow-[var(--shadow-card)] outline-none placeholder:text-[var(--text-secondary)] focus:border-[var(--brand-accent)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="مسح البحث"
              className="absolute left-3 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg bg-[var(--surface-muted)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* تبويبات المجموعات الأربع */}
        <div
          role="tablist"
          aria-label="تصنيفات المهن"
          className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategoryId === 'all'}
            onClick={() => setSelectedCategoryId('all')}
            className={`shrink-0 rounded-2xl px-4 py-2 text-xs font-extrabold transition ${
              selectedCategoryId === 'all'
                ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            الكل ({trades.length})
          </button>
          {categories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            const count = trades.filter((t) => t.category_id === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`shrink-0 rounded-2xl px-4 py-2 text-xs font-extrabold transition ${
                  active
                    ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                    : 'border border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {cat.name} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* قائمة الأقسام والمهن */}
      <div className="mt-6 space-y-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]"
              />
            ))}
          </div>
        ) : loadError ? (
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
        ) : totalMatches === 0 ? (
          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-6 py-12 text-center shadow-[var(--shadow-card)]">
            <p className="text-sm font-black text-[var(--text-primary)]">
              لم نجد مهنة مطابقة لعبارة «{query}»
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              يمكنك طلب أي خدمة مخصصة عبر التحديد اليدوي بالأسفل.
            </p>
            <Link
              to="/order?custom=1"
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-5 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-accent-hover)]"
            >
              <PlusCircle className="h-4 w-4" />
              <span>خدمة أخرى / تحديد يدوي</span>
            </Link>
          </div>
        ) : (
          visibleSections.map(({ category, items }) => {
            const CatIcon = getCategoryIcon(category.name);
            return (
              <section key={category.id} className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]">
                    <CatIcon className="h-4 w-4" />
                  </span>
                  <h2 className="text-base font-black text-[var(--text-primary)] sm:text-lg">
                    {category.name}
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((trade, idx) => {
                    const { icon: Icon } = getTradeVisual(trade.name);
                    return (
                      <Link
                        key={trade.id}
                        style={{ '--stagger-i': Math.min(idx, 10) } as CSSProperties}
                        to={`/order?trade=${encodeURIComponent(trade.id)}`}
                        className="stagger-item card-3d group flex items-center gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3.5 transition hover:border-[var(--brand-primary)]/45 active:scale-[0.99]"
                      >
                        <span className="icon-3d-badge inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] group-hover:bg-[var(--brand-primary)] group-hover:text-white">
                          <Icon className="h-5 w-5" strokeWidth={1.9} />
                        </span>
                        <span className="min-w-0 flex-1 text-sm font-bold leading-5 text-[var(--text-primary)]">
                          {trade.name}
                        </span>
                        <ChevronLeft className="h-4.5 w-4.5 shrink-0 text-[var(--text-secondary)] transition group-hover:-translate-x-0.5 group-hover:text-[var(--brand-accent)]" />
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>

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
