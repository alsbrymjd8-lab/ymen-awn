import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  ChevronLeft,
  Clock,
  Grid2x2,
  ShieldCheck,
  UserPlus,
  Wallet,
  Wrench,
  Zap,
} from 'lucide-react';
import { dataAdapter } from '../services/dataService';
import type { Trade } from '../types';
import { getTradeVisual, HOME_TOP_9_KEYWORDS } from '../utils/tradeIcons';

const TRUST_FEATURES = [
  { icon: ShieldCheck, text: 'عمال موثقون بالهوية' },
  { icon: BadgeCheck, text: 'سعر واحد شامل' },
  { icon: Wallet, text: 'حساب العامل مضمون لدى عون' },
  { icon: Clock, text: 'العمل 5 ص – 10 م • طوارئ 24 ساعة' },
] as const;

export function HomePage() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [bannerFailed, setBannerFailed] = useState(false);

  useEffect(() => {
    let active = true;
    dataAdapter
      .getTrades()
      .then((data) => {
        if (!active) return;
        setTrades(data);
        setLoadError(false);
      })
      .catch(() => {
        if (!active) return;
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

  const topNineTrades = useMemo(() => {
    if (trades.length === 0) return [];
    const picked: Trade[] = [];
    const usedIds = new Set<string>();

    for (const keyword of HOME_TOP_9_KEYWORDS) {
      const match = trades.find(
        (t) => !usedIds.has(t.id) && t.name.includes(keyword)
      );
      if (match) {
        picked.push(match);
        usedIds.add(match.id);
      }
    }

    if (picked.length < 9) {
      const remaining = trades.filter((t) => !usedIds.has(t.id));
      const featuredFirst = [
        ...remaining.filter((t) => t.is_featured),
        ...remaining.filter((t) => !t.is_featured),
      ];
      for (const item of featuredFirst) {
        if (picked.length >= 9) break;
        picked.push(item);
      }
    }

    return picked.slice(0, 9);
  }, [trades]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 pb-8 pt-4 sm:space-y-8 sm:px-6 sm:pt-6">
      {/* 1) البطاقة الرئيسية البارزة + بطاقتان جانبيتان */}
      <section aria-label="الإجراءات السريعة" className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* البطاقة الرئيسية (فحمي + زر قرمزي بارز + شخصية العامل اختيارياً) */}
        <Link
          to="/order"
          className="group relative overflow-hidden rounded-3xl bg-[var(--brand-secondary)] p-5 text-white shadow-[var(--shadow-card)] transition hover:bg-[var(--brand-secondary-hover)] active:scale-[0.995] dark:border dark:border-[var(--border-soft)] sm:p-7 lg:col-span-7"
        >
          <div className="pointer-events-none absolute -left-10 -top-10 h-44 w-44 rounded-full bg-[var(--brand-primary)]/28 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-12 right-1/3 h-36 w-36 rounded-full bg-white/6 blur-2xl" />

          <div className="relative flex h-full items-center justify-between gap-4">
            <div className="flex flex-1 flex-col justify-between gap-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                  <span>خدمة مُدارة ومضمونة بالكامل</span>
                </span>

                <h1 className="mt-3 text-2xl font-black leading-snug sm:text-3xl">
                  اطلب عامل موثّق الآن
                </h1>
                <p className="mt-2 max-w-md text-xs leading-6 text-slate-200/90 sm:text-sm">
                  اختر الخدمة وأرسل تفاصيلك خلال دقيقة. نزوّدك بسعر واحد شامل وفني موثوق بالهوية لباب بيتك.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3 text-sm font-black text-white shadow-sm transition group-hover:bg-[var(--brand-primary-hover)]">
                  <Wrench className="h-4 w-4" />
                  <span>ابدأ طلب خدمة</span>
                  <ChevronLeft className="h-4 w-4 transition group-hover:-translate-x-0.5" />
                </span>
                <span className="text-[11px] font-semibold text-slate-300">
                  يومياً 5:00 ص – 10:00 م
                </span>
              </div>
            </div>

            {!bannerFailed && (
              <img
                src="/assets/awn-banner.png"
                alt="شخصية عامل عون"
                onError={() => setBannerFailed(true)}
                className="hidden h-44 w-36 shrink-0 object-contain drop-shadow-lg sm:block"
              />
            )}
          </div>
        </Link>

        {/* البطاقتان الجانبيتان */}
        <div className="grid grid-cols-2 gap-3 lg:col-span-5 lg:grid-cols-1">
          {/* بطاقة الطوارئ 24 ساعة (مميزة بأيقونة برق وشارة 24 ساعة) */}
          <Link
            to="/order?emergency=1"
            className="group relative flex flex-col justify-between overflow-hidden rounded-3xl bg-[var(--brand-emergency)] p-4 text-white shadow-[var(--shadow-card)] transition hover:bg-[var(--brand-emergency-hover)] active:scale-[0.99] sm:p-5"
          >
            <div className="pointer-events-none absolute -left-6 -bottom-6 h-24 w-24 rounded-full bg-white/15 blur-xl" />
            <div className="relative flex items-start justify-between gap-2">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                <Zap className="h-5 w-5 fill-white" />
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black text-[var(--brand-emergency)]">
                <Zap className="h-3 w-3 fill-current" />
                <span>24 ساعة</span>
              </span>
            </div>
            <div className="relative mt-4">
              <h2 className="text-base font-black sm:text-lg">طوارئ 24 ساعة</h2>
              <p className="mt-0.5 text-[11px] font-medium text-white/90 sm:text-xs">
                وصول خلال 1–2 ساعة للأعطال العاجلة
              </p>
            </div>
          </Link>

          {/* بطاقة سجّل كعامل */}
          <Link
            to="/register-worker"
            className="group flex flex-col justify-between rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)] transition hover:border-[var(--brand-primary)]/45 active:scale-[0.99] sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
                <UserPlus className="h-5 w-5" />
              </span>
              <ChevronLeft className="h-5 w-5 text-[var(--text-secondary)] transition group-hover:-translate-x-0.5 group-hover:text-[var(--brand-primary)]" />
            </div>
            <div className="mt-4">
              <h2 className="text-base font-black text-[var(--text-primary)] sm:text-lg">
                سجّل كعامل
              </h2>
              <p className="mt-0.5 text-[11px] font-medium text-[var(--text-secondary)] sm:text-xs">
                انضم لحرفيي عون واستقبل طلبات مستمرة
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* 2) شريط المميزات الأفقي المختصر */}
      <section aria-label="مميزات منصة عون">
        <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
          {TRUST_FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.text}
                className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-3.5 py-2.5 shadow-[var(--shadow-card)] sm:shrink"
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

      {/* 3) شبكة 3×3 لأكثر 9 خدمات طلباً */}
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
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
            {topNineTrades.map((trade) => {
              const { icon: Icon, shortLabel } = getTradeVisual(trade.name);
              return (
                <Link
                  key={trade.id}
                  to={`/order?trade=${encodeURIComponent(trade.id)}`}
                  className="group flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-2 py-4 text-center shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-[var(--brand-primary)]/45 active:scale-[0.98] sm:px-4 sm:py-6"
                >
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] transition group-hover:bg-[var(--brand-primary)] group-hover:text-white sm:h-14 sm:w-14">
                    <Icon className="h-5.5 w-5.5 sm:h-6 sm:w-6" strokeWidth={1.9} />
                  </span>
                  <span className="line-clamp-2 text-[11px] font-extrabold leading-4 text-[var(--text-primary)] sm:text-sm sm:leading-5">
                    {shortLabel}
                  </span>
                </Link>
              );
            })}
          </div>
        )}

        <Link
          to="/services"
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-card)] px-5 py-3.5 text-sm font-black text-[var(--text-primary)] shadow-[var(--shadow-card)] transition hover:border-[var(--brand-primary)]/50 hover:bg-[var(--brand-primary-soft)]"
        >
          <Grid2x2 className="h-4.5 w-4.5 text-[var(--brand-primary)]" />
          <span>عرض كل المهن / أخرى</span>
          <ChevronLeft className="h-4 w-4" />
        </Link>
      </section>
    </div>
  );
}
