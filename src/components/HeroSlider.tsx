import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  ChevronLeft,
  Clock,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react';
import { TiltCard } from './TiltCard';

interface SlideItem {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel?: string;
  ctaTo?: string;
  tone: 'charcoal' | 'crimson' | 'emergency' | 'hours';
  icon: typeof ShieldCheck;
  showBanner?: boolean;
}

const SLIDES: SlideItem[] = [
  {
    id: 'trusted',
    badge: 'خدمة مُدارة ومضمونة بالكامل',
    title: 'اطلب خدمة موثّقة في صنعاء',
    subtitle: 'فنيون ومقدّمو خدمة موثّقون بالهوية لباب بيتك بسرعة وأمان.',
    ctaLabel: 'اطلب الآن',
    ctaTo: '/order',
    tone: 'charcoal',
    icon: ShieldCheck,
    showBanner: true,
  },
  {
    id: 'pricing',
    badge: 'ضمان عون',
    title: 'سعر واحد شامل — بدون تعقيد',
    subtitle: 'ضمان الإنجاز وحفظ أجر مقدّم الخدمة لدى عون حتى تأكيدك للعمل.',
    ctaLabel: 'استعراض الخدمات',
    ctaTo: '/services',
    tone: 'crimson',
    icon: BadgeCheck,
  },
  {
    id: 'emergency',
    badge: '24 ساعة',
    title: 'طوارئ 24 ساعة',
    subtitle: 'وصول سريع خلال ساعة إلى ساعتين للأعطال العاجلة في أي وقت.',
    ctaLabel: 'طلب طوارئ الآن',
    ctaTo: '/order?emergency=true',
    tone: 'emergency',
    icon: Zap,
  },
  {
    id: 'hours',
    badge: 'دوام عادي',
    title: 'ساعات العمل العادية',
    subtitle: 'يومياً من 5:00 صباحاً حتى 10:00 مساءً لتلبية جميع طلباتكم.',
    ctaLabel: 'اطلب خدمة',
    ctaTo: '/order',
    tone: 'hours',
    icon: Clock,
  },
];

const AUTO_INTERVAL_MS = 4000;

export function HeroSlider() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    if (paused || reducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length);
    }, AUTO_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [paused, reducedMotion]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    setPaused(true);
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const startX = touchStartX.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartX.current = null;
    if (startX !== null && endX !== null) {
      const delta = endX - startX;
      if (Math.abs(delta) > 40) {
        // RTL swipe handling: swiping right advances to next visually natural slide
        if (delta > 0) {
          setActiveIndex((prev) => (prev + 1) % SLIDES.length);
        } else {
          setActiveIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
        }
      }
    }
    window.setTimeout(() => setPaused(false), 1800);
  };

  const slide = SLIDES[activeIndex];
  const Icon = slide.icon;

  const toneClass =
    slide.tone === 'emergency'
      ? 'bg-[var(--brand-emergency)] text-white card-3d-primary'
      : slide.tone === 'crimson'
        ? 'bg-[var(--brand-primary)] text-white card-3d-primary'
        : 'bg-[var(--brand-secondary)] text-white card-3d-secondary dark:border dark:border-[var(--border-soft)]';

  return (
    <div
      className="perspective-stage"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <TiltCard className="rounded-3xl" maxTilt={4}>
        <div
          key={slide.id}
          className={`card-3d relative min-h-[218px] overflow-hidden rounded-3xl p-5 sm:min-h-[234px] sm:p-7 ${toneClass}`}
        >
          {/* إضاءة خلفية ناعمة بدون مكتبات ثقيلة */}
          <div className="pointer-events-none absolute -left-10 -top-10 h-44 w-44 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-12 right-1/3 h-36 w-36 rounded-full bg-black/15 blur-2xl" />

          <div className="relative flex h-full items-center justify-between gap-4 animate-fade-up">
            <div className="flex flex-1 flex-col justify-between gap-4">
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black ${
                    slide.tone === 'emergency'
                      ? 'animate-emergency-pulse bg-white text-[var(--brand-emergency)]'
                      : 'bg-white/15 text-white'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      slide.tone === 'emergency' ? 'fill-current' : ''
                    }`}
                  />
                  <span>{slide.badge}</span>
                </span>

                <h1 className="card-3d-pop mt-3 text-2xl font-black leading-snug sm:text-3xl">
                  {slide.title}
                </h1>
                <p className="mt-1.5 max-w-md text-xs leading-6 text-white/90 sm:text-sm">
                  {slide.subtitle}
                </p>
              </div>

              {slide.ctaLabel && slide.ctaTo && (
                <div className="card-3d-pop flex items-center gap-3">
                  <Link
                    to={slide.ctaTo}
                    className={`inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-black shadow-sm transition active:scale-95 ${
                      slide.tone === 'emergency' || slide.tone === 'crimson'
                        ? 'bg-white text-[var(--brand-primary)] hover:bg-white/92'
                        : 'bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-hover)]'
                    }`}
                  >
                    {slide.tone === 'emergency' ? (
                      <Zap className="h-4 w-4 fill-current" />
                    ) : (
                      <Wrench className="h-4 w-4" />
                    )}
                    <span>{slide.ctaLabel}</span>
                    <ChevronLeft className="h-4 w-4" />
                  </Link>
                </div>
              )}
            </div>

            {slide.showBanner && !bannerFailed && (
              <img
                src="/assets/awn-banner.png"
                alt="شخصية مقدّم خدمة عون"
                onError={() => setBannerFailed(true)}
                className="animate-float-slow hidden h-44 w-36 shrink-0 object-contain drop-shadow-lg sm:block"
              />
            )}
          </div>
        </div>
      </TiltCard>

      {/* نقاط التنقل الواضحة */}
      <div
        className="mt-3 flex items-center justify-center gap-2"
        role="tablist"
        aria-label="شرائح العرض"
      >
        {SLIDES.map((item, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`الشريحة ${idx + 1}: ${item.title}`}
              onClick={() => setActiveIndex(idx)}
              className={`h-2 rounded-full transition-all duration-300 ${
                isActive
                  ? 'w-7 bg-[var(--brand-primary)]'
                  : 'w-2 bg-[var(--border-soft)] hover:bg-[var(--text-secondary)]/50'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
