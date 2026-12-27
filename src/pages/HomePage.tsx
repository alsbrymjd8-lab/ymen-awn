import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Briefcase,
  ChevronLeft,
  Clock,
  Grid2x2,
  ShieldCheck,
  Wallet,
  Zap,
} from 'lucide-react';
import { FlipCard } from '../components/FlipCard';
import { HeroSlider } from '../components/HeroSlider';
import { TiltCard } from '../components/TiltCard';
import { TradeAccordionPicker } from '../components/TradeAccordionPicker';
import { dataAdapter } from '../services/dataService';
import type { Trade, TradeCategory } from '../types';
import { readCatalogCache } from '../utils/catalogCache';
import { getTradeVisual, HOME_TOP_9_KEYWORDS } from '../utils/tradeIcons';

const TRUST_FEATURES = [
  { icon: ShieldCheck, text: 'مقدّمو خدمة موثّقون بالهوية' },
  { icon: BadgeCheck, text: 'سعر واحد شامل' },
  { icon: Wallet, text: 'مستحقات مقدّم الخدمة مضمونة لدى عون' },
  { icon: Clock, text: 'العمل 5 ص – 10 م • طوارئ 24 ساعة' },
] as const;

export function HomePage() {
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
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([dataAdapter.getTradeCategories(), dataAdapter.getTrades()])
      .then(([cats, data]) => {
        if (!active) return;
        setCategories(cats);
        setTrades(data);
        setLoadError(false);
      })
      .catch(() => {
        if (!active) return;
        const cachedCats = readCatalogCache<TradeCategory[]>('trade_categories');
        const cachedTrades = readCatalogCache<Trade[]>('trades');
        if (cachedCats && cachedCats.length > 0 && cachedTrades && cachedTrades.length > 0) {
          setCategories(cachedCats);
          setTrades(cachedTrades);
          setLoadError(false);
        } else {
          setCategories([]);
          setTrades([]);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  const activeCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.is_active !== false).map((c) => c.id)),
    [categories]
  );

  const visibleTrades = useMemo(
    () => trades.filter((t) => t.is_active !== false && activeCategoryIds.has(t.category_id)),
    [trades, activeCategoryIds]
  );

  const topNineTrades = useMemo(() => {
    if (visibleTrades.length === 0) return [];
    const featured = visibleTrades.filter((t) => t.is_featured);
    const pool = featured.length > 0 ? featured : visibleTrades;

    const getPreferredRank = (name: string): number => {
      const idx = HOME_TOP_9_KEYWORDS.findIndex((kw) => name.includes(kw));
      return idx === -1 ? 999 : idx;
    };

    return [...pool]
      .sort((a, b) => {
        const ra = getPreferredRank(a.name);
        const rb = getPreferredRank(b.name);
        if (ra !== rb) return ra - rb;
        return a.sort_order - b.sort_order;
      })
      .slice(0, 9);
  }, [visibleTrades]);

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-6 overflow-x-clip px-3.5 pb-8 pt-4 sm:space-y-7 sm:px-6 sm:pt-6">
      {/* 1) شريط البطائق المنزلق التلقائي + بطاقتان جانبيتان */}
      <section aria-label="الإجراءات السريعة" className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <HeroSlider />
        </div>

        {/* البطاقتان الجانبيتان */}
        <div className="perspective-stage grid min-w-0 grid-cols-2 gap-3 lg:col-span-5 lg:grid-cols-1">
          {/* بطاقة الطوارئ 24 ساعة (نبض هادئ وشارة برق) */}
          <TiltCard className="min-w-0 rounded-3xl" maxTilt={5}>
            <Link
              to="/order?emergency=true"
              className="card-3d card-3d-primary group relative flex h-full flex-col justify-between overflow-hidden rounded-3xl bg-[var(--brand-emergency)] p-4 text-white transition hover:bg-[var(--brand-emergency-hover)] sm:p-5"
            >
              <div className="pointer-events-none absolute -left-6 -bottom-6 h-24 w-24 rounded-full bg-white/15 blur-xl" />
              <div className="relative flex items-start justify-between gap-2">
                <span className="icon-3d-layered inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                  <Zap className="h-5 w-5 fill-white" />
                </span>
                <span className="animate-emergency-pulse inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black text-[var(--brand-emergency)]">
                  <Zap className="h-3 w-3 fill-current" />
                  <span>24 ساعة</span>
                </span>
              </div>
              <div className="card-3d-pop relative mt-4">
                <h2 className="text-base font-black sm:text-lg">طوارئ 24 ساعة</h2>
                <p className="mt-0.5 text-[11px] font-medium text-white/90 sm:text-xs">
                  وصول خلال 1–2 ساعة للأعطال العاجلة
                </p>
              </div>
            </Link>
          </TiltCard>

          {/* بطاقة انضم كمقدّم خدمة */}
          <TiltCard className="min-w-0 rounded-3xl" maxTilt={5}>
            <Link
              to="/register-worker"
              className="card-3d group flex h-full flex-col justify-between rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 transition hover:border-[var(--brand-primary)]/45 sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="icon-3d-badge inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
                  <Briefcase className="h-5 w-5" />
                </span>
                <ChevronLeft className="h-5 w-5 text-[var(--text-secondary)] transition group-hover:-translate-x-0.5 group-hover:text-[var(--brand-primary)]" />
              </div>
              <div className="card-3d-pop mt-4">
                <h2 className="text-base font-black text-[var(--text-primary)] sm:text-lg">
                  انضم كمقدّم خدمة
                </h2>
                <p className="mt-0.5 text-[11px] font-medium text-[var(--text-secondary)] sm:text-xs">
                  سجّل لاستقبال طلبات مستمرة ومضمونة
                </p>
              </div>
            </Link>
          </TiltCard>
        </div>
      </section>

      {/* 1.5) بطاقة بارزة لتوظيف الشركات والجهات (B2B) */}
      <section aria-label="توظيف للشركات والجهات">
        <TiltCard className="rounded-3xl" maxTilt={3}>
          <Link
            to="/order?type=employee"
            className="card-3d group flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-indigo-500/35 bg-gradient-to-l from-indigo-600/12 via-[var(--surface-card)] to-[var(--surface-card)] p-4 transition hover:border-indigo-500 sm:p-5"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <span className="icon-3d-badge inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
                <Briefcase className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <span className="inline-flex rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-black text-indigo-700 dark:text-indigo-300">
                  خدمات الأعمال (B2B)
                </span>
                <h2 className="mt-1 text-sm font-black text-[var(--text-primary)] sm:text-base">
                  توظيف للشركات والجهات — اطلب موظفاً رسمياً
                </h2>
                <p className="mt-0.5 text-[11px] font-medium text-[var(--text-secondary)] sm:text-xs">
                  رشّح لك «عون» كفاءات موثّقة بدوام كامل أو جزئي — ملف سيرة ذاتية منزوع الهوية قبل الدفع، وكامل بعد التأكيد.
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white transition group-hover:bg-indigo-700">
              <span>اطلب موظفاً</span>
              <ChevronLeft className="h-4 w-4" />
            </span>
          </Link>
        </TiltCard>
      </section>

      {/* 2) شريط المميزات الأفقي المختصر */}
      <section aria-label="مميزات منصة عون" className="min-w-0">
        <div className="no-scrollbar flex w-full max-w-full gap-2.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
          {TRUST_FEATURES.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.text}
                style={{ '--stagger-i': idx } as CSSProperties}
                className="stagger-item flex shrink-0 items-center gap-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3.5 py-2.5 shadow-[var(--shadow-card)] sm:shrink"
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
                  <Icon className="h-4 w-4" strokeWidth={2.2} />
                </span>
                <span className="whitespace-nowrap text-xs font-bold text-[var(--text-primary)] sm:whitespace-normal sm:leading-5">
                  {item.text}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3) شبكة 3×3 لأكثر 9 خدمات طلباً بلمسات 3D وحركة دخول متتالية */}
      <section aria-labelledby="top-services-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="top-services-heading"
              className="text-lg font-black text-[var(--text-primary)] sm:text-xl"
            >
              الخدمات الأكثر طلباً
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              اختر الخدمة لبدء الطلب مباشرة
            </p>
          </div>
          <Link
            to="/services"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-extrabold text-[var(--brand-primary)] transition hover:bg-[var(--brand-primary-soft)]"
          >
            <span>كل المهن</span>
            <ChevronLeft className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
            {Array.from({ length: 9 }).map((_, idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] sm:h-32"
              />
            ))}
          </div>
        ) : loadError || topNineTrades.length === 0 ? (
          <div className="rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-6 py-10 text-center shadow-[var(--shadow-card)]">
            <p className="text-sm font-black text-[var(--text-primary)]">
              {loadError
                ? 'تعذّر تحميل الخدمات حالياً — تحقق من الاتصال بالإنترنت.'
                : 'لا توجد خدمات متاحة للعرض حالياً.'}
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
          <div className="perspective-stage grid grid-cols-3 gap-2 sm:gap-3.5">
            {topNineTrades.map((trade, idx) => {
              const { icon: Icon, shortLabel } = getTradeVisual(trade.name);
              return (
                <TiltCard
                  key={trade.id}
                  maxTilt={6}
                  style={{ '--stagger-i': idx } as CSSProperties}
                  className="stagger-item min-w-0 rounded-3xl"
                >
                  <Link
                    to={`/order?trade=${encodeURIComponent(trade.id)}`}
                    className="card-3d group flex h-full flex-col items-center justify-center gap-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2 py-4 text-center transition hover:border-[var(--brand-primary)]/45 sm:px-4 sm:py-6"
                  >
                    <span className="icon-3d-badge inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] group-hover:bg-[var(--brand-primary)] group-hover:text-white sm:h-14 sm:w-14">
                      <Icon className="h-5.5 w-5.5 sm:h-6 sm:w-6" strokeWidth={1.9} />
                    </span>
                    <span className="card-3d-pop line-clamp-2 text-[11px] font-extrabold leading-4 text-[var(--text-primary)] sm:text-sm sm:leading-5">
                      {shortLabel}
                    </span>
                  </Link>
                </TiltCard>
              );
            })}
          </div>
        )}

        <Link
          to="/services"
          className="card-3d flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-5 py-3.5 text-sm font-black text-[var(--text-primary)] transition hover:border-[var(--brand-primary)]/50 hover:bg-[var(--brand-primary-soft)]"
        >
          <Grid2x2 className="h-4.5 w-4.5 text-[var(--brand-primary)]" />
          <span>عرض كل المهن / أخرى</span>
          <ChevronLeft className="h-4 w-4" />
        </Link>
      </section>

      {/* 4) جميع الفئات والمهن (بحث ذكي + فئات مطوية مغلقة افتراضياً) */}
      <section aria-labelledby="all-categories-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="all-categories-heading"
              className="text-lg font-black text-[var(--text-primary)] sm:text-xl"
            >
              جميع الفئات والمهن
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              ابحث مباشرة أو اضغط على أي فئة لاستعراض خدماتها
            </p>
          </div>
          <Link
            to="/services"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-extrabold text-[var(--brand-primary)] transition hover:bg-[var(--brand-primary-soft)]"
          >
            <span>صفحة الخدمات</span>
            <ChevronLeft className="h-4 w-4" />
          </Link>
        </div>

        <TradeAccordionPicker
          mode="browse"
          categories={categories}
          trades={visibleTrades}
          loading={loading}
        />
      </section>

      {/* 5) بطاقة قابلة للقلب 3D: كيف يضمن عون حقك؟ */}
      <section aria-label="ضمان عون">
        <FlipCard />
      </section>
    </div>
  );
}
