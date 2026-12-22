import { useState } from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<LogoProps['size']>, string> = {
  sm: 'h-9 w-9',
  md: 'h-10 w-10 sm:h-11 sm:w-11',
  lg: 'h-14 w-14',
};

/**
 * مكوّن شعار «عون» الرسمي (شعار المصافحة والأدوات).
 *
 * ضع الشعار الرسمي في المسار:
 *   public/assets/awn-logo.png
 *
 * يتفادى ظهور مربع أبيض حاد في الوضع الداكن عبر حاوية دائرية/مستديرة ناعمة،
 * ويعرض تلقائياً شعار SVG قرمزي/فحمي مؤقت باسم «عون» عند عدم توفر الملف بعد.
 */
export function Logo({ size = 'md', className = '' }: LogoProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-soft)] bg-white/95 p-0.5 shadow-xs ring-1 ring-black/5 transition dark:border-white/15 dark:bg-[#F2F4F7]/95 dark:ring-white/10 ${SIZE_CLASSES[size]} ${className}`}
    >
      {!imageFailed ? (
        <img
          src="/assets/awn-logo.png"
          alt="شعار عون"
          onError={() => setImageFailed(true)}
          className="h-full w-full rounded-full object-contain p-0.5"
        />
      ) : (
        <svg
          viewBox="0 0 64 64"
          className="h-full w-full"
          role="img"
          aria-label="عون"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="32" cy="32" r="30" fill="#D6192C" />
          <circle cx="32" cy="32" r="24" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="2" />
          <path
            d="M32 13L47 21.5V34.5C47 42.6 40.6 48 32 50.5C23.4 48 17 42.6 17 34.5V21.5L32 13Z"
            fill="#22252A"
          />
          <text
            x="32"
            y="38"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="14.5"
            fontWeight="900"
            fontFamily="Cairo, Tajawal, sans-serif"
          >
            عون
          </text>
        </svg>
      )}
    </span>
  );
}
