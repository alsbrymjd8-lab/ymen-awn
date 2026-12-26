import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  Globe,
  PlusCircle,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { Trade, TradeCategory } from '../types';
import { findSimilarTrades, searchTrades } from '../utils/arabicSearch';
import { getCategoryIconByName, getTradeVisual } from '../utils/tradeIcons';

interface BaseProps {
  categories: TradeCategory[];
  trades: Trade[];
  loading?: boolean;
  searchPlaceholder?: string;
}

interface BrowseProps extends BaseProps {
  mode: 'browse';
}

interface SingleProps extends BaseProps {
  mode: 'single';
  selectedTradeId: string;
  isCustomSelected: boolean;
  customText: string;
  onSelectTrade: (tradeId: string) => void;
  onSelectCustom: (prefill?: string) => void;
  onCustomTextChange: (value: string) => void;
  customInputLabel?: string;
  customInputPlaceholder?: string;
}

interface MultiProps extends BaseProps {
  mode: 'multi';
  selectedTradeIds: string[];
  customText: string;
  onToggleTrade: (tradeId: string) => void;
  onCustomTextChange: (value: string) => void;
  customInputLabel?: string;
  customInputPlaceholder?: string;
  defaultOpenCustom?: boolean;
}

export type TradeAccordionPickerProps = BrowseProps | SingleProps | MultiProps;

function formatTradeCount(count: number): string {
  if (count === 1) return 'مهنة واحدة';
  if (count === 2) return 'مهنتان';
  if (count >= 3 && count <= 10) return `${count} مهن`;
  return `${count} مهنة`;
}

export function TradeAccordionPicker(props: TradeAccordionPickerProps) {
  const {
    categories,
    trades,
    loading = false,
    searchPlaceholder = 'ابحث عن مهنة أو خدمة (مثال: سباك، مصوّر، معلّم خصوصي، تنظيف خزان)...',
  } = props;

  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [openCategoryId, setOpenCategoryId] = useState<string | null>(null);
  const [multiCustomOpen, setMultiCustomOpen] = useState(
    props.mode === 'multi' ? Boolean(props.defaultOpenCustom || props.customText.trim()) : false
  );
  const customInputRef = useRef<HTMLInputElement | null>(null);

  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => c.is_active !== false)
        .sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  const activeCategoryIds = useMemo(
    () => new Set(activeCategories.map((c) => c.id)),
    [activeCategories]
  );

  const activeCategoryMap = useMemo(
    () => new Map(activeCategories.map((c) => [c.id, c])),
    [activeCategories]
  );

  const activeTrades = useMemo(
    () =>
      trades
        .filter((t) => t.is_active !== false && activeCategoryIds.has(t.category_id))
        .sort((a, b) => a.sort_order - b.sort_order),
    [trades, activeCategoryIds]
  );

  const tradesByCategory = useMemo(() => {
    const map = new Map<string, Trade[]>();
    for (const cat of activeCategories) {
      map.set(cat.id, []);
    }
    for (const t of activeTrades) {
      const list = map.get(t.category_id);
      if (list) list.push(t);
    }
    return map;
  }, [activeCategories, activeTrades]);

  const trimmedQuery = query.trim();
  const searchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    return searchTrades(trimmedQuery, activeTrades, activeCategories);
  }, [trimmedQuery, activeTrades, activeCategories]);

  const customText = props.mode === 'browse' ? '' : props.customText;
  const isSingleCustomSelected = props.mode === 'single' ? props.isCustomSelected : false;
  const similarSuggestions = useMemo(() => {
    if (props.mode === 'browse') return [];
    const showManual =
      props.mode === 'single'
        ? isSingleCustomSelected
        : multiCustomOpen || customText.trim().length > 0;
    if (!showManual) return [];
    return findSimilarTrades(customText, activeTrades, 3);
  }, [props.mode, isSingleCustomSelected, customText, multiCustomOpen, activeTrades]);

  const selectedTradeObj =
    props.mode === 'single' && props.selectedTradeId && !props.isCustomSelected
      ? activeTrades.find((t) => t.id === props.selectedTradeId) ?? null
      : null;

  const focusCustomInputSoon = () => {
    window.setTimeout(() => {
      customInputRef.current?.focus();
    }, 60);
  };

  const handleEmptySearchCustomAction = () => {
    if (props.mode === 'browse') {
      const encoded = trimmedQuery ? `&label=${encodeURIComponent(trimmedQuery)}` : '';
      navigate(`/order?custom=1${encoded}`);
      return;
    }
    if (props.mode === 'single') {
      props.onSelectCustom(trimmedQuery);
      setQuery('');
      focusCustomInputSoon();
      return;
    }
    setMultiCustomOpen(true);
    props.onCustomTextChange(trimmedQuery);
    setQuery('');
    focusCustomInputSoon();
  };

  const handleSuggestionClick = (trade: Trade) => {
    if (props.mode === 'single') {
      props.onSelectTrade(trade.id);
      props.onCustomTextChange('');
      return;
    }
    if (props.mode === 'multi') {
      if (!props.selectedTradeIds.includes(trade.id)) {
        props.onToggleTrade(trade.id);
      }
      props.onCustomTextChange('');
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-12 animate-pulse rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]" />
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-16 animate-pulse rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)]"
            />
          ))}
        </div>
      </div>
    );
  }

  const isMultiCustomVisible =
    props.mode === 'multi' && (multiCustomOpen || props.customText.trim().length > 0);

  return (
    <div className="space-y-3.5">
      {/* مربع البحث الذكي */}
      <div className="relative">
        <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--text-secondary)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label="ابحث عن مهنة أو خدمة"
          className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] py-3.5 pl-10 pr-11 text-xs font-medium text-[var(--text-primary)] shadow-[var(--shadow-card)] outline-none transition placeholder:text-[var(--text-secondary)] focus:border-[var(--brand-primary)] sm:text-sm"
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

      {/* ملخص الاختيار الحالي في وضع الاختيار الفردي */}
      {props.mode === 'single' && selectedTradeObj && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] px-3.5 py-2.5 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-white">
              <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
            </span>
            <div className="min-w-0">
              <span className="block text-[10px] font-bold text-[var(--text-secondary)]">
                الخدمة المختارة
              </span>
              <span className="block truncate font-black text-[var(--text-primary)]">
                {selectedTradeObj.name}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => props.onSelectTrade('')}
            className="shrink-0 rounded-xl bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)] transition hover:text-[var(--brand-primary)]"
          >
            تغيير
          </button>
        </div>
      )}

      {/* ملخص الاختيارات في وضع الاختيار المتعدد */}
      {props.mode === 'multi' && props.selectedTradeIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--brand-primary)]/25 bg-[var(--brand-primary-soft)]/60 p-2.5">
          <span className="ml-1 text-[11px] font-black text-[var(--brand-primary)]">
            المختارة ({props.selectedTradeIds.length}):
          </span>
          {props.selectedTradeIds.map((id) => {
            const trade = activeTrades.find((t) => t.id === id);
            if (!trade) return null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => props.onToggleTrade(id)}
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] shadow-xs transition hover:bg-rose-500/10 hover:text-rose-600"
              >
                <span className="truncate max-w-[180px]">{trade.name}</span>
                <X className="h-3 w-3 shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      {/* نتائج البحث الفوري */}
      {trimmedQuery ? (
        searchResults.length === 0 ? (
          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-5 py-8 text-center shadow-[var(--shadow-card)]">
            <p className="text-sm font-black text-[var(--text-primary)]">
              لم نجد مهنة مطابقة لعبارة «{trimmedQuery}»
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              لا تقلق — يمكنك إضافتها يدوياً وسيصلك عرض مناسب من فريق عون.
            </p>
            <button
              type="button"
              onClick={handleEmptySearchCustomAction}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[var(--brand-primary-hover)] active:scale-[0.98]"
            >
              <PlusCircle className="h-4 w-4" />
              <span>أضفها كمهنة مخصّصة / أخرى</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="px-1 text-[11px] font-bold text-[var(--text-secondary)]">
              نتائج البحث ({searchResults.length})
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {searchResults.map(({ trade, category }) => {
                const { icon: Icon } = getTradeVisual(trade.name);
                const catLabel = category?.name ?? activeCategoryMap.get(trade.category_id)?.name;

                if (props.mode === 'browse') {
                  return (
                    <Link
                      key={trade.id}
                      to={`/order?trade=${encodeURIComponent(trade.id)}`}
                      className="card-3d group flex items-center gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-3 transition hover:border-[var(--brand-primary)]/45"
                    >
                      <span className="icon-3d-badge inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] group-hover:bg-[var(--brand-primary)] group-hover:text-white">
                        <Icon className="h-4.5 w-4.5" strokeWidth={2} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 truncate text-xs font-extrabold text-[var(--text-primary)] sm:text-sm">
                          <span className="truncate">{trade.name}</span>
                          {trade.is_remote_allowed && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[9px] font-black text-indigo-700 dark:text-indigo-300">
                              <Globe className="h-2.5 w-2.5" />
                              <span>متاح عن بُعد</span>
                            </span>
                          )}
                        </span>
                        {catLabel && (
                          <span className="mt-0.5 inline-block rounded-lg bg-[var(--surface-muted)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                            {catLabel}
                          </span>
                        )}
                      </div>
                      <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition group-hover:-translate-x-0.5 group-hover:text-[var(--brand-primary)]" />
                    </Link>
                  );
                }

                const isSelected =
                  props.mode === 'single'
                    ? !props.isCustomSelected && props.selectedTradeId === trade.id
                    : props.selectedTradeIds.includes(trade.id);

                return (
                  <button
                    key={trade.id}
                    type="button"
                    onClick={() => {
                      if (props.mode === 'single') {
                        props.onSelectTrade(trade.id);
                        setQuery('');
                      } else {
                        props.onToggleTrade(trade.id);
                      }
                    }}
                    className={`flex items-center gap-3 rounded-2xl border p-3 text-right transition ${
                      isSelected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                        : 'border-[var(--border-soft)] bg-[var(--surface-card)] hover:border-[var(--brand-primary)]/45'
                    }`}
                  >
                    <span
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                        isSelected
                          ? 'bg-[var(--brand-primary)] text-white'
                          : 'bg-[var(--surface-muted)] text-[var(--brand-primary)]'
                      }`}
                    >
                      {isSelected ? (
                        <Check className="h-4 w-4" strokeWidth={2.8} />
                      ) : (
                        <Icon className="h-4.5 w-4.5" strokeWidth={1.9} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-extrabold text-[var(--text-primary)] sm:text-sm">
                        {trade.name}
                      </span>
                      {catLabel && (
                        <span className="mt-0.5 inline-block rounded-lg bg-[var(--surface-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                          {catLabel}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )
      ) : (
        /* الحالة الافتراضية: فئات مطوية مغلقة (single-open accordion) */
        <div className="space-y-2.5">
          {activeCategories.map((category) => {
            const items = tradesByCategory.get(category.id) ?? [];
            if (items.length === 0) return null;
            const isOpen = openCategoryId === category.id;
            const CatIcon = getCategoryIconByName(category.icon_name, category.name);
            const selectedInCat =
              props.mode === 'multi'
                ? items.filter((t) => props.selectedTradeIds.includes(t.id)).length
                : props.mode === 'single' && !props.isCustomSelected
                  ? items.some((t) => t.id === props.selectedTradeId)
                    ? 1
                    : 0
                  : 0;

            return (
              <div
                key={category.id}
                className={`overflow-hidden rounded-2xl border bg-[var(--surface-card)] shadow-[var(--shadow-card)] transition-colors duration-200 ${
                  isOpen
                    ? 'border-[var(--brand-primary)]/45'
                    : 'border-[var(--border-soft)] hover:border-[var(--brand-primary)]/30'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`cat-panel-${category.id}`}
                  onClick={() =>
                    setOpenCategoryId((prev) => (prev === category.id ? null : category.id))
                  }
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-right transition hover:bg-[var(--surface-bg)]/60 sm:px-4 sm:py-3.5"
                >
                  <span
                    className={`icon-3d-badge inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                      isOpen
                        ? 'bg-[var(--brand-primary)] text-white'
                        : 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                    }`}
                  >
                    <CatIcon className="h-5 w-5" strokeWidth={2} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-black text-[var(--text-primary)] sm:text-sm">
                        {category.name}
                      </span>
                      {props.mode === 'multi' && selectedInCat > 0 && (
                        <span className="inline-flex items-center rounded-full bg-[var(--brand-primary)] px-2 py-0.5 text-[10px] font-black text-white">
                          مختار: {selectedInCat}
                        </span>
                      )}
                      {props.mode === 'single' && selectedInCat > 0 && (
                        <span className="inline-flex items-center rounded-full bg-[var(--brand-primary)]/15 px-2 py-0.5 text-[10px] font-black text-[var(--brand-primary)]">
                          مختار
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="shrink-0 rounded-xl bg-[var(--surface-muted)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--text-secondary)]">
                    {formatTradeCount(items.length)}
                  </span>

                  <ChevronDown
                    className={`h-4.5 w-4.5 shrink-0 text-[var(--text-secondary)] transition-transform duration-300 ease-out ${
                      isOpen ? 'rotate-180 text-[var(--brand-primary)]' : ''
                    }`}
                  />
                </button>

                {/* أنيميشن فتح وطيّ ناعم بـ Pure CSS Grid بدون قفز في التمرير */}
                <div
                  id={`cat-panel-${category.id}`}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="border-t border-[var(--border-soft)] bg-[var(--surface-bg)]/45 p-2.5 sm:p-3">
                      {props.mode === 'browse' ? (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {items.map((trade) => {
                            const { icon: Icon } = getTradeVisual(trade.name);
                            return (
                              <Link
                                key={trade.id}
                                to={`/order?trade=${encodeURIComponent(trade.id)}`}
                                className="group flex items-center gap-2.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3 py-2.5 transition hover:border-[var(--brand-primary)]/45 active:scale-[0.99]"
                              >
                                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] transition group-hover:bg-[var(--brand-primary)] group-hover:text-white">
                                  <Icon className="h-4 w-4" strokeWidth={2} />
                                </span>
                                <span className="min-w-0 flex-1 space-y-0.5">
                                  <span className="block text-xs font-bold leading-5 text-[var(--text-primary)]">
                                    {trade.name}
                                  </span>
                                  {trade.is_remote_allowed && (
                                    <span className="inline-flex items-center gap-0.5 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[9px] font-black text-indigo-700 dark:text-indigo-300">
                                      <Globe className="h-2.5 w-2.5" />
                                      <span>متاح عن بُعد</span>
                                    </span>
                                  )}
                                </span>
                                <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition group-hover:-translate-x-0.5 group-hover:text-[var(--brand-primary)]" />
                              </Link>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 sm:gap-2">
                          {items.map((trade) => {
                            const selected =
                              props.mode === 'single'
                                ? !props.isCustomSelected && props.selectedTradeId === trade.id
                                : props.selectedTradeIds.includes(trade.id);
                            return (
                              <button
                                key={trade.id}
                                type="button"
                                onClick={() => {
                                  if (props.mode === 'single') {
                                    props.onSelectTrade(trade.id);
                                  } else {
                                    props.onToggleTrade(trade.id);
                                  }
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-[0.98] ${
                                  selected
                                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-xs'
                                    : 'border-[var(--border-soft)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]/50'
                                }`}
                              >
                                {selected && <Check className="h-3.5 w-3.5 shrink-0 text-white" strokeWidth={2.8} />}
                                <span>{trade.name}</span>
                                {trade.is_remote_allowed && (
                                  <span
                                    className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-black ${
                                      selected
                                        ? 'bg-white/20 text-white'
                                        : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                    }`}
                                  >
                                    <Globe className="h-2.5 w-2.5" />
                                    <span>عن بُعد</span>
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* خيار أخرى / تحديد يدوي مع الاقتراح الذكي الاختياري */}
      {props.mode === 'single' && (
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              props.onSelectCustom(props.customText);
              focusCustomInputSoon();
            }}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-xs font-black transition sm:text-sm ${
              props.isCustomSelected
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                : 'border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]/50 hover:text-[var(--text-primary)]'
            }`}
          >
            <PlusCircle className="h-4 w-4 shrink-0" />
            <span>أخرى / تحديد يدوي</span>
          </button>

          {props.isCustomSelected && (
            <div className="space-y-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5">
              <label className="block text-xs font-bold text-[var(--text-primary)]">
                {props.customInputLabel ?? 'اكتب نوع الخدمة المطلوبة'}
              </label>
              <input
                ref={customInputRef}
                type="text"
                value={props.customText}
                onChange={(e) => props.onCustomTextChange(e.target.value)}
                placeholder={
                  props.customInputPlaceholder ??
                  'مثال: تركيب رفوف جدارية، تصوير منتج، مدرّس خط...'
                }
                className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
              />

              {similarSuggestions.length > 0 && (
                <div className="rounded-2xl border border-[var(--brand-primary)]/25 bg-[var(--brand-primary-soft)]/70 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black text-[var(--text-primary)]">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]" />
                    <span>هل تقصد إحدى هذه المهن الموجودة؟</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {similarSuggestions.map((suggested) => (
                      <button
                        key={suggested.id}
                        type="button"
                        onClick={() => handleSuggestionClick(suggested)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--brand-primary)]/35 bg-[var(--surface-card)] px-2.5 py-1.5 text-[11px] font-extrabold text-[var(--text-primary)] shadow-xs transition hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary)] hover:text-white"
                      >
                        <span>{suggested.name}</span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[10px] font-medium text-[var(--text-secondary)]">
                    اختياري تماماً — يمكنك اختيار إحدى المهن أعلاه أو إكمال طلبك بما كتبته يدوياً.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {props.mode === 'multi' && (
        <div className="space-y-2.5 pt-1">
          {!isMultiCustomVisible ? (
            <button
              type="button"
              onClick={() => {
                setMultiCustomOpen(true);
                focusCustomInputSoon();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-soft)] bg-[var(--surface-bg)] px-4 py-2.5 text-xs font-extrabold text-[var(--text-secondary)] transition hover:border-[var(--brand-primary)]/50 hover:text-[var(--text-primary)]"
            >
              <PlusCircle className="h-4 w-4 text-[var(--brand-primary)]" />
              <span>أخرى / إضافة مهنة يدوياً (اختياري)</span>
            </button>
          ) : (
            <div className="space-y-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-bg)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[var(--text-primary)]">
                  {props.customInputLabel ?? 'مهنة أخرى يدوياً (اختياري)'}
                </label>
                {!props.customText.trim() && (
                  <button
                    type="button"
                    onClick={() => setMultiCustomOpen(false)}
                    className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    إخفاء
                  </button>
                )}
              </div>
              <input
                ref={customInputRef}
                type="text"
                value={props.customText}
                onChange={(e) => props.onCustomTextChange(e.target.value)}
                placeholder={
                  props.customInputPlaceholder ??
                  'مثال: تركيب ألواح طاقة، صيانة مولدات، تصوير أعراس...'
                }
                className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
              />

              {similarSuggestions.length > 0 && (
                <div className="rounded-2xl border border-[var(--brand-primary)]/25 bg-[var(--brand-primary-soft)]/70 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black text-[var(--text-primary)]">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]" />
                    <span>هل تقصد إحدى هذه المهن الموجودة؟</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {similarSuggestions.map((suggested) => {
                      const alreadySelected = props.selectedTradeIds.includes(suggested.id);
                      return (
                        <button
                          key={suggested.id}
                          type="button"
                          onClick={() => handleSuggestionClick(suggested)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold shadow-xs transition ${
                            alreadySelected
                              ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                              : 'border-[var(--brand-primary)]/35 bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary)] hover:text-white'
                          }`}
                        >
                          {alreadySelected && <Check className="h-3 w-3 shrink-0" />}
                          <span>{suggested.name}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-[10px] font-medium text-[var(--text-secondary)]">
                    اختياري تماماً — انقر لاعتماد المهنة الموجودة أو أكمل تسجيلك بالمهنة اليدوية.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
