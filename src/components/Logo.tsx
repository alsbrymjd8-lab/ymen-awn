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
 * مكوّن شعار «عون» الرسمي (المصافحة القرمزية المعتمدة في المنصة وأيقونة التطبيق).
 */
export function Logo({ size = 'md', className = '' }: LogoProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-0.5 shadow-xs ring-1 ring-black/6 transition dark:ring-white/15 ${SIZE_CLASSES[size]} ${className}`}
    >
      {!imageFailed ? (
        <img
          src="/assets/awn-logo.png"
          alt="شعار عون"
          onError={() => setImageFailed(true)}
          className="h-full w-full rounded-[14px] object-contain"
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
          <rect width="64" height="64" rx="16" fill="#D6192C" />
          <text
            x="32"
            y="39"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="18"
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
