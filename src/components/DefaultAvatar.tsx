interface DefaultAvatarProps {
  gender?: 'male' | 'female';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  label?: string;
}

const SIZE_CLASSES: Record<NonNullable<DefaultAvatarProps['size']>, string> = {
  sm: 'h-10 w-10',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-22 w-22',
};

/**
 * صورة ملف شخصي افتراضية «بدون أي ملامح للوجه نهائياً».
 * تتكيّف تلقائياً مع الجنس (ذكر / أنثى) ومع الوضعين الفاتح والداكن.
 */
export function DefaultAvatar({
  gender = 'male',
  size = 'md',
  className = '',
  label,
}: DefaultAvatarProps) {
  const isFemale = gender === 'female';
  const ariaLabel = label ?? (isFemale ? 'صورة افتراضية (أنثى)' : 'صورة افتراضية (ذكر)');

  return (
    <span
      role="img"
      aria-label={ariaLabel}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-gradient-to-b from-slate-100 to-slate-200/90 text-slate-500 shadow-inner dark:from-[#252A34] dark:to-[#1B1F27] dark:text-slate-400 ${SIZE_CLASSES[size]} ${className}`}
    >
      {isFemale ? (
        /* ظل أنثى محتشم وبسيط مع إطار حجاب ناعم — بدون أي ملامح وجه إطلاقاً */
        <svg
          viewBox="0 0 80 80"
          className="h-full w-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* هالة خلفية هادئة */}
          <circle cx="40" cy="36" r="28" fill="currentColor" opacity="0.06" />
          {/* الكتفان والرداء المحتشم */}
          <path
            d="M14 80c1.5-15.5 11.5-24.5 26-24.5S64.5 64.5 66 80H14Z"
            fill="currentColor"
            opacity="0.88"
          />
          {/* الغطاء / الحجاب المنسدل حول الكتفين والرأس */}
          <path
            d="M40 13c-12 0-20 9.5-20 22.5 0 8.5 2.2 18.8 5.2 26.5 4.4 2.4 9.5 3.6 14.8 3.6s10.4-1.2 14.8-3.6c3-7.7 5.2-18 5.2-26.5C60 22.5 52 13 40 13Z"
            fill="currentColor"
          />
          {/* إطار الوجه المصمت بالكامل (خلفية ناعمة بدون أي ملامح وجه) */}
          <ellipse
            cx="40"
            cy="35"
            rx="11"
            ry="13.5"
            className="fill-slate-100 dark:fill-[#252A34]"
          />
          {/* ثنية حجاب خفيفة أسفل الذقن لإبراز البساطة والوقار */}
          <path
            d="M27.5 49c3.8 3 8.1 4.5 12.5 4.5s8.7-1.5 12.5-4.5"
            className="stroke-slate-100/45 dark:stroke-white/15"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        /* ظل رجل بسيط ومحترم — بدون أي ملامح وجه إطلاقاً */
        <svg
          viewBox="0 0 80 80"
          className="h-full w-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* هالة خلفية هادئة */}
          <circle cx="40" cy="36" r="28" fill="currentColor" opacity="0.06" />
          {/* الرأس المصمت بدون أي ملامح وجه */}
          <ellipse cx="40" cy="30" rx="13.5" ry="15" fill="currentColor" />
          {/* الرقبة */}
          <rect x="34.5" y="42" width="11" height="9" rx="3" fill="currentColor" />
          {/* الكتفان والصدر */}
          <path
            d="M12 80c1.8-17 12.5-28 28-28s26.2 11 28 28H12Z"
            fill="currentColor"
          />
          {/* لمسة ياقة هندسية خفيفة جداً بدون ملامح */}
          <path
            d="M33.5 52.5 40 60l6.5-7.5"
            className="stroke-slate-100/45 dark:stroke-white/15"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
}
