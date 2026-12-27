import { useCallback, useEffect, useState } from 'react';

const DRAFT_PREFIX = 'awn_form_draft_v1_';
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24 ساعة
const FORBIDDEN_KEY_RE =
  /(password|pass|id_?front|id_?back|receipt|avatar|photo|file|cv_?file|cert|pdf|token)/i;

function sanitizeDraftObject<T extends object>(
  raw: Record<string, unknown>
): Partial<T> {
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (FORBIDDEN_KEY_RE.test(key)) continue;
    if (val === undefined || val === null) continue;
    if (typeof File !== 'undefined' && val instanceof File) continue;
    if (typeof Blob !== 'undefined' && val instanceof Blob) continue;
    if (typeof val === 'string') {
      if (val.startsWith('data:') || val.length > 4000) continue;
      clean[key] = val;
      continue;
    }
    if (typeof val === 'number' || typeof val === 'boolean') {
      clean[key] = val;
      continue;
    }
    if (Array.isArray(val)) {
      const safeItems = val.filter(
        (item) =>
          typeof item === 'string' && !item.startsWith('data:') && item.length <= 250
      );
      clean[key] = safeItems;
      continue;
    }
    if (typeof val === 'object') {
      const nested: Record<string, string> = {};
      for (const [nk, nv] of Object.entries(val as Record<string, unknown>)) {
        if (typeof nv === 'string' && !nv.startsWith('data:') && nv.length <= 500) {
          nested[nk] = nv;
        }
      }
      clean[key] = nested;
    }
  }
  return clean as Partial<T>;
}

function hasMeaningfulContent(data: Record<string, unknown>): boolean {
  for (const val of Object.values(data)) {
    if (typeof val === 'string' && val.trim().length > 0) return true;
    if (Array.isArray(val) && val.some((x) => String(x).trim().length > 0)) return true;
  }
  return false;
}

export function readFormDraft<T extends object>(
  draftKey: string
): Partial<T> | null {
  if (typeof window === 'undefined') return null;
  const fullKey = `${DRAFT_PREFIX}${draftKey}`;
  try {
    const raw = window.localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: Record<string, unknown> } | null;
    if (!parsed || typeof parsed.savedAt !== 'number' || !parsed.data) {
      window.localStorage.removeItem(fullKey);
      return null;
    }
    if (Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
      window.localStorage.removeItem(fullKey);
      return null;
    }
    const clean = sanitizeDraftObject<T>(parsed.data);
    return hasMeaningfulContent(clean as Record<string, unknown>) ? clean : null;
  } catch {
    return null;
  }
}

export function clearFormDraft(draftKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${DRAFT_PREFIX}${draftKey}`);
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * خطاف الحفظ التلقائي للمسودات النصية فقط في localStorage (دون أي صور أو ملفات Base64 أو كلمات سر).
 * تنتهي صلاحية المسودة تلقائياً بعد 24 ساعة أو فور استدعاء clearDraft عند نجاح الإرسال.
 */
export function useFormDraft<T extends object>(
  draftKey: string,
  values: T,
  enabled = true
) {
  const [hasDraft, setHasDraft] = useState<boolean>(() => Boolean(readFormDraft<T>(draftKey)));

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const fullKey = `${DRAFT_PREFIX}${draftKey}`;
    const timer = window.setTimeout(() => {
      const sanitized = sanitizeDraftObject<T>(values as Record<string, unknown>);
      if (!hasMeaningfulContent(sanitized as Record<string, unknown>)) {
        try {
          window.localStorage.removeItem(fullKey);
        } catch {
          // ignore
        }
        setHasDraft(false);
        return;
      }
      try {
        window.localStorage.setItem(
          fullKey,
          JSON.stringify({ savedAt: Date.now(), data: sanitized })
        );
        setHasDraft(true);
      } catch {
        // Ignore storage quota errors
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [draftKey, values, enabled]);

  const clearDraft = useCallback(() => {
    clearFormDraft(draftKey);
    setHasDraft(false);
  }, [draftKey]);

  return { hasDraft, clearDraft };
}
