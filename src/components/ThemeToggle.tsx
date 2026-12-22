import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';
import type { ThemeMode } from '../context/theme-context';

const MODE_LABELS: Record<ThemeMode, string> = {
  system: 'تلقائي',
  light: 'فاتح',
  dark: 'داكن',
};

interface ThemeToggleProps {
  compact?: boolean;
}

/**
 * Simple 3-state theme switcher: تلقائي (system) → فاتح (light) → داكن (dark).
 */
export function ThemeToggle({ compact = false }: ThemeToggleProps) {
  const { mode, cycleMode } = useTheme();
  const label = MODE_LABELS[mode];

  return (
    <button
      type="button"
      onClick={cycleMode}
      title={`المظهر الحالي: ${label} (اضغط للتبديل)`}
      aria-label={`تبديل المظهر — الحالي: ${label}`}
      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-muted)] text-[var(--text-primary)] transition hover:border-[var(--brand-accent)]/50 hover:text-[var(--brand-accent)] active:scale-95 ${
        compact ? 'w-9 px-0' : 'px-2.5 text-xs font-bold'
      }`}
    >
      {mode === 'system' && <Monitor className="h-4 w-4 shrink-0" />}
      {mode === 'light' && <Sun className="h-4 w-4 shrink-0 text-[var(--brand-accent)]" />}
      {mode === 'dark' && <Moon className="h-4 w-4 shrink-0 text-sky-400" />}
      {!compact && <span>{label}</span>}
    </button>
  );
}
