import { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { isDemoMode, supabaseConfigError } from '../lib/supabase';

/**
 * Collapsible top warning bar rendered strictly when running in Demo Preview Mode
 * (i.e. Supabase keys are empty or invalid). Completely hidden in live production builds.
 */
export function DemoPreviewBanner() {
  const [collapsed, setCollapsed] = useState(false);

  if (!isDemoMode) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative z-50 border-b border-amber-300/80 bg-amber-100 text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/80 dark:text-amber-200"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-1.5 text-[11px] sm:px-6 sm:text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <Info className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
          {collapsed ? (
            <span className="truncate font-bold">وضع المعاينة التجريبي</span>
          ) : (
            <span className="font-bold leading-5">
              وضع المعاينة التجريبي — البيانات محفوظة على جهازك فقط (لم يتم ربط Supabase بعد)
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'توسيع شريط المعاينة' : 'طي شريط المعاينة'}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/70 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-900 transition hover:bg-white dark:border-amber-500/40 dark:bg-amber-900/60 dark:text-amber-100 dark:hover:bg-amber-900 sm:text-[11px]"
        >
          <span>{collapsed ? 'تفاصيل' : 'طي'}</span>
          {collapsed ? (
            <ChevronDown className="h-3 w-3" />
          ) : (
            <ChevronUp className="h-3 w-3" />
          )}
        </button>
      </div>

      {!collapsed && supabaseConfigError && (
        <div className="border-t border-amber-300/60 bg-amber-50/90 px-3 py-1 text-center text-[10px] font-semibold text-amber-900 dark:border-amber-500/25 dark:bg-amber-950/90 dark:text-amber-300 sm:px-6">
          {supabaseConfigError}
        </div>
      )}
    </div>
  );
}
